import { describe, expect, it, vi } from 'vitest';
import type { WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerNumberStatus, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { WARMER_TERM_VERSION } from '../../domain/services/warmerTerm';
import { GetWarmerOverviewUseCase } from './GetWarmerOverviewUseCase';
import { NOW, actorOf, fakeTerms, sessionRef, settingsRepo, slotSources, warmerNumber } from './warmerPanelFakes';

function setup(input: { sessions?: WarmerSessionRef[]; numbers?: WarmerNumber[]; accepted?: boolean; hasProduct?: boolean } = {}) {
  const order: string[] = [];
  const deps = {
    ...slotSources({ warmer_numbers: 5, warmer_extra_numbers: 2 }, input.hasProduct ?? true),
    numbers: {
      listByTenant: vi.fn(async () => { order.push('list'); return input.numbers ?? []; }),
      slotUsage: vi.fn(async () => ({ used: 2, active: 1 })),
    },
    sessions: { listWhatsapp: vi.fn(async () => input.sessions ?? []) },
    terms: fakeTerms(input.accepted ?? true),
    settings: settingsRepo(),
    enrollDedicated: { execute: vi.fn(async () => { order.push('enroll'); return 0; }) },
    now: () => NOW,
  };
  return { deps, order, uc: new GetWarmerOverviewUseCase(deps) };
}

/** Todos os caminhos do objeto; índice de lista vira `[]`. */
function paths(value: unknown, prefix = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((v) => paths(v, `${prefix}[]`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => paths(v, prefix ? `${prefix}.${k}` : k));
  return [prefix];
}

describe('GetWarmerOverviewUseCase', () => {
  it('só devolve estado, motivo, dia, fase, sessão, vagas e termo (WARM-16)', async () => {
    const { uc } = setup({
      sessions: [sessionRef(), sessionRef({ id: 's2', status: 'PENDING', phone: null, dedicated: true })],
      numbers: [warmerNumber({ healthScore: 42, consecutiveFailures: 2, dialoguesInitiated: 9, breakerReason: 'RATE_LIMIT' })],
    });
    const out = await uc.execute(actorOf());
    // Campo novo aqui = o cliente passa a ver mais do que a decisão D3 permite.
    expect([...new Set(paths(out))].sort()).toEqual([
      'canManage',
      'plan.phases[].fromDay',
      'plan.phases[].phase',
      'plan.phases[].untilDay',
      'sessions[].dedicated',
      'sessions[].name',
      'sessions[].number',
      'sessions[].number.day',
      'sessions[].number.id',
      'sessions[].number.pauseReason',
      'sessions[].number.phase',
      'sessions[].number.state',
      'sessions[].phone',
      'sessions[].sessionId',
      'sessions[].sessionStatus',
      'sessions[].unavailableReason',
      'slots.limit',
      'slots.used',
      'term.accepted',
      'term.version',
    ]);
  });

  it('o plano traz só a faixa de dias de cada fase; a última não tem fim', async () => {
    const { uc } = setup();
    expect((await uc.execute(actorOf())).plan).toEqual({
      phases: [
        { phase: 1, fromDay: 1, untilDay: 3 },
        { phase: 2, fromDay: 4, untilDay: 7 },
        { phase: 3, fromDay: 8, untilDay: 14 },
        { phase: 4, fromDay: 15, untilDay: null },
      ],
    });
  });

  it('casa número com sessão, calcula dia e fase e diz por que não dá para habilitar', async () => {
    const { uc } = setup({
      sessions: [sessionRef(), sessionRef({ id: 's2' }), sessionRef({ id: 's3', status: 'DISCONNECTED' })],
      numbers: [warmerNumber({ activeDays: 4, lastActiveDayKey: '2026-12-03' })],
    });
    const { sessions, slots } = await uc.execute(actorOf());
    expect(sessions[0]!.number).toEqual({ id: 'n1', state: 'WARMING', pauseReason: null, day: 4, phase: 2 });
    expect(sessions[1]).toMatchObject({ number: null, unavailableReason: null });
    expect(sessions[2]).toMatchObject({ number: null, unavailableReason: 'NOT_CONNECTED' });
    expect(slots).toEqual({ used: 2, limit: 7 });
  });

  it('número com restrição traz o estado próprio', async () => {
    const { uc } = setup({
      sessions: [sessionRef()],
      numbers: [warmerNumber({ status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION })],
    });
    expect((await uc.execute(actorOf())).sessions[0]!.number).toMatchObject({ state: 'RESTRICTED', pauseReason: 'RESTRICTION' });
  });

  it('habilita as dedicadas já conectadas da própria conta antes de ler os números', async () => {
    const { uc, deps, order } = setup();
    await uc.execute(actorOf());
    expect(order).toEqual(['enroll', 'list']);
    expect(deps.enrollDedicated.execute).toHaveBeenCalledWith({ tenantId: 't1' });
  });

  it('conta sem o produto tem 0 vagas, mesmo com extras gravados', async () => {
    const { uc } = setup({ hasProduct: false });
    expect((await uc.execute(actorOf('SUPER_ADMIN'))).slots.limit).toBe(0);
  });

  it('operador vê, sem poder mexer; termo pendente aparece com a versão atual', async () => {
    const { uc } = setup({ accepted: false });
    expect(await uc.execute(actorOf('OPERATOR'))).toMatchObject({
      canManage: false, term: { version: WARMER_TERM_VERSION, accepted: false },
    });
  });
});
