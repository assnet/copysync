import { describe, expect, it, vi } from 'vitest';
import type { WarmerAdminNumberRow } from '../../domain/contracts/IWarmerAdminReader';
import { WARMER_PAGE_SIZE } from '../warmerCursor';
import {
  GetWarmerAdminNumberUseCase,
  GetWarmerAdminOverviewUseCase,
  GetWarmerExchangeUseCase,
  ListWarmerExchangesUseCase,
  ListWarmerNumbersUseCase,
  ListWarmerRestrictionsUseCase,
} from './WarmerAdminReadUseCases';
import { NOW, adminRow, counters, platformActor, settingsRepo, warmerNumber } from './warmerPanelFakes';

function setup(rows: WarmerAdminNumberRow[] = []) {
  return {
    reader: {
      overview: vi.fn(async () => ({
        numbers: { active: 2, paused: 1, connected: 2, breakersOpen: 0, restrictionsOpen: 1 },
        dialoguesToday: { running: 1, done: 3, aborted: 1 },
        messagesToday: counters({ sent: 8, delivered: 7 }),
      })),
      listNumbers: vi.fn(async () => rows),
      findNumbers: vi.fn(async () => rows),
      listEnrolledIds: vi.fn(async () => ['a', 'b', 'c']),
      listExchanges: vi.fn(async () => []),
      findExchange: vi.fn(async () => null),
    },
    settings: settingsRepo(),
    daily: {
      totalsByDay: vi.fn(async () => [{ dayKey: '2026-12-02', ...counters({ sent: 4 }) }]),
      sumByNumber: vi.fn(async () => new Map([['n1', counters({ sent: 30 })]])),
    },
    pairs: {
      directionTotals: vi.fn(async () => [
        { senderId: 'a', recipientId: 'b', sent: 2, delivered: 2 }, { senderId: 'b', recipientId: 'a', sent: 1, delivered: 1 },
      ]),
    },
    restrictions: { listForPlatform: vi.fn(async () => []) },
    jobsEnabled: () => true,
    now: () => NOW,
  };
}

describe('leituras do super admin', () => {
  it('visão geral: entrega, cobertura e 14 dias contínuos', async () => {
    const deps = setup();
    const out = await new GetWarmerAdminOverviewUseCase(deps).execute(platformActor());
    expect(out.today.deliveryPercent).toBe(87.5);
    expect(out.coverage).toEqual({ percent: 33.3, talkedPairs: 1, possiblePairs: 3 });
    expect(out.trend).toHaveLength(14);
    expect(out.trend[0]!.day).toBe('2026-11-20');
    expect(out.trend.slice(-2)).toMatchObject([{ day: '2026-12-02', sent: 4 }, { day: '2026-12-03', sent: 0 }]);
    expect(out.engine).toEqual({ enabled: true, jobsEnabled: true, withinActiveHours: true });
  });

  it('sem envio hoje a taxa de entrega é nula', async () => {
    const deps = setup();
    deps.reader.overview.mockResolvedValueOnce({
      numbers: { active: 0, paused: 0, connected: 0, breakersOpen: 0, restrictionsOpen: 0 },
      dialoguesToday: { running: 0, done: 0, aborted: 0 },
      messagesToday: counters({ delivered: 3 }),
    });
    expect((await new GetWarmerAdminOverviewUseCase(deps).execute(platformActor())).today.deliveryPercent).toBeNull();
  });

  it('números: estado e fase resolvidos, filtro limpo e segunda página a partir do cursor', async () => {
    const rows = Array.from({ length: WARMER_PAGE_SIZE + 1 }, (_, i) => adminRow(warmerNumber({ id: `n${i}`, activeDays: 5, lastActiveDayKey: '2026-12-03' })));
    const deps = setup(rows);
    const uc = new ListWarmerNumbersUseCase(deps);
    const page = await uc.execute(platformActor(), { search: '  loja ' });
    expect(page.items).toHaveLength(WARMER_PAGE_SIZE);
    expect(page.items[0]).toMatchObject({ state: 'WARMING', day: 5, phase: 2 });
    await uc.execute(platformActor(), { search: 'loja' }, page.nextCursor!);
    expect(deps.reader.listNumbers).toHaveBeenLastCalledWith(
      { search: 'loja' }, { enrolledAt: rows[0]!.number.enrolledAt, id: 'n49' }, WARMER_PAGE_SIZE + 1, '2026-12-03',
    );
    await expect(uc.execute(platformActor(), { search: 'outra' }, page.nextCursor!)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('cursor inválido = 400 em todas as listas, sem consultar', async () => {
    const deps = setup();
    for (const attempt of [
      new ListWarmerNumbersUseCase(deps).execute(platformActor(), {}, 'x'),
      new ListWarmerExchangesUseCase(deps).execute(platformActor(), {}, 'x'),
      new ListWarmerRestrictionsUseCase(deps).execute(platformActor(), {}, 'x'),
    ]) await expect(attempt).rejects.toMatchObject({ code: 'WARMER_CURSOR_INVALID', statusCode: 400 });
    expect(deps.reader.listNumbers).not.toHaveBeenCalled();
  });

  it('detalhe do número traz os últimos 7 dias; inexistente = 404', async () => {
    const deps = setup([adminRow()]);
    const out = await new GetWarmerAdminNumberUseCase(deps).execute(platformActor(), 'n1');
    expect(out.last7Days.sent).toBe(30);
    expect(deps.daily.sumByNumber).toHaveBeenCalledWith({ from: '2026-11-27', to: '2026-12-03' }, ['n1']);
    await expect(new GetWarmerAdminNumberUseCase(setup()).execute(platformActor(), 'n1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('conversa já apagada = 404', async () => {
    await expect(new GetWarmerExchangeUseCase(setup()).execute(platformActor(), 'd1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('quem não é super admin não lê nada', async () => {
    const deps = setup();
    await expect(new GetWarmerAdminOverviewUseCase(deps).execute(platformActor(false))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(new GetWarmerExchangeUseCase(deps).execute(platformActor(false), 'd1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(deps.reader.findExchange).not.toHaveBeenCalled();
  });
});
