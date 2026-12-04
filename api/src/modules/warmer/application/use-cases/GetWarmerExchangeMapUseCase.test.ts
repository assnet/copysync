import { describe, expect, it, vi } from 'vitest';
import type { WarmerAdminNumberRow } from '../../domain/contracts/IWarmerAdminReader';
import { WarmerNumberStatus, WarmerPauseReason, WarmerRestrictionSignal } from '../../domain/enums/WarmerEnums';
import type { ExchangeTotal } from '../../domain/services/exchangeMap';
import { GetWarmerExchangeMapUseCase } from './GetWarmerExchangeMapUseCase';
import { NOW, adminRow, counters, platformActor, settingsRepo, warmerNumber } from './warmerPanelFakes';

function setup(rows: WarmerAdminNumberRow[], totals: ExchangeTotal[]) {
  const deps = {
    reader: {
      listEnrolledIds: vi.fn(async () => rows.map((r) => r.number.id)),
      findNumbers: vi.fn(async (ids: readonly string[]) => rows.filter((r) => ids.includes(r.number.id))),
    },
    pairs: { directionTotals: vi.fn(async () => totals) },
    daily: { sumByNumber: vi.fn(async () => new Map([['a', counters({ failed: 2 })]])) },
    settings: settingsRepo(),
    now: () => NOW,
  };
  return { deps, uc: new GetWarmerExchangeMapUseCase(deps) };
}

const detectedAt = new Date('2026-12-03T10:00:00.000Z');
const ROWS = [
  adminRow(warmerNumber({ id: 'a', healthScore: 88 })),
  adminRow(warmerNumber({ id: 'b', status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION }), {
    ownerWorkerId: null, openRestriction: { signal: WarmerRestrictionSignal.UNDELIVERED_OUTBOUND, detectedAt },
  }),
  adminRow(warmerNumber({ id: 'c' })),
];
const TOTALS = [
  { senderId: 'a', recipientId: 'b', sent: 5, delivered: 4 },
  { senderId: 'b', recipientId: 'a', sent: 2, delivered: 2 },
];

describe('GetWarmerExchangeMapUseCase', () => {
  it('nó traz estado, fase, nota, worker, restrição, totais e falhas', async () => {
    const { uc, deps } = setup(ROWS, TOTALS);
    const map = await uc.execute(platformActor(), { window: '7d' });
    const byId = Object.fromEntries(map.nodes.map((n) => [n.number.id, n]));
    expect(byId.a).toMatchObject({
      state: 'WARMING', day: 1, phase: 1, ownerWorkerId: 'w1', failed: 2, number: { healthScore: 88 }, stats: { sent: 5, received: 2, partners: 1 },
    });
    expect(byId.b).toMatchObject({ state: 'RESTRICTED', ownerWorkerId: null, openRestriction: { signal: 'UNDELIVERED_OUTBOUND' }, failed: 0 });
    expect(map.links).toEqual([{ aId: 'a', bId: 'b', aToB: { sent: 5, delivered: 4 }, bToA: { sent: 2, delivered: 2 } }]);
    expect(map.coverage).toEqual({ percent: 33.3, talkedPairs: 1, possiblePairs: 3 });
    expect(deps.pairs.directionTotals).toHaveBeenCalledWith({ from: new Date('2026-11-26T15:00:00.000Z'), to: NOW });
    expect(deps.daily.sumByNumber).toHaveBeenCalledWith({ from: '2026-11-26', to: '2026-12-03' }, expect.arrayContaining(['a', 'b', 'c']));
  });

  it('foco detalha só o número e os parceiros, com a cobertura do conjunto inteiro', async () => {
    const { uc, deps } = setup(ROWS, TOTALS);
    const map = await uc.execute(platformActor(), { window: '24h', focus: 'b' });
    expect(map.nodes.map((n) => n.number.id)).toEqual(['b', 'a']);
    expect(deps.reader.findNumbers.mock.calls[0]![0]).toEqual(['b', 'a']);
    expect(map.coverage.possiblePairs).toBe(3);
  });

  it('sem dados devolve mapa vazio', async () => {
    const { uc, deps } = setup([], []);
    expect(await uc.execute(platformActor(), { window: '30d' })).toMatchObject({
      nodes: [], links: [], hiddenNodes: 0, totals: { sent: 0 }, coverage: { percent: 0 }, focus: null,
    });
    expect(deps.reader.findNumbers).not.toHaveBeenCalled();
  });

  it.each(['1h', '', 'toString'])('janela "%s" = 400', async (window) => {
    await expect(setup([], []).uc.execute(platformActor(), { window })).rejects.toMatchObject({ statusCode: 400, meta: { field: 'window' } });
  });

  it('só super admin', async () => {
    await expect(setup([], []).uc.execute(platformActor(false), { window: '24h' })).rejects.toMatchObject({ statusCode: 403 });
  });
});
