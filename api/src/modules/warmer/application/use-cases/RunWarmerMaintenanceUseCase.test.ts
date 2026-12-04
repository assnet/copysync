import { describe, expect, it, vi } from 'vitest';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerDialogueStatus,
  WarmerMessageStatus,
  WarmerNotificationKind,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionSignal,
} from '../../domain/enums/WarmerEnums';
import { ResolveWarmerRestrictionUseCase } from './ResolveWarmerRestrictionUseCase';
import { RunWarmerMaintenanceUseCase } from './RunWarmerMaintenanceUseCase';
import { addSeconds, DAY, engineDeps, NOON, silentLog, WarmerWorld } from './warmerEngineFakes';

function setup(count = 3) {
  const world = new WarmerWorld();
  for (let i = 1; i <= count; i += 1) world.addNumber(String(i));
  const deps = { ...engineDeps(world), log: { ...silentLog, error: vi.fn() } };
  const maintenance = new RunWarmerMaintenanceUseCase(deps);
  return { world, deps, run: (now = world.now) => maintenance.execute({ now }) };
}

/** Mensagens já encerradas, enviadas há 30 min (prazo de entrega vencido). */
function sent(world: WarmerWorld, from: string, to: string, count: number, arrived: boolean) {
  const sentAt = addSeconds(world.now, -1_800);
  for (let i = 0; i < count; i += 1) {
    const [m] = world.openDialogue(from, to, 1);
    Object.assign(m!, { status: WarmerMessageStatus.SENT, sentAt, deliveredAt: arrived ? sentAt : null });
    world.dialogues.at(-1)!.status = WarmerDialogueStatus.DONE;
  }
}

describe('RunWarmerMaintenanceUseCase: prazos', () => {
  it('turno preso em envio é fechado sem culpar o número; rodar de novo não muda nada', async () => {
    const { world, run } = setup();
    const [m] = world.openDialogue('1', '2');
    Object.assign(m!, { status: WarmerMessageStatus.SENDING, claimToken: 'x', claimedAt: addSeconds(NOON, -181) });
    await run();
    await run();
    expect(m!.status).toBe(WarmerMessageStatus.FAILED);
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.STUCK);
    expect(world.day('1').failed).toBe(1);
    expect(world.number('1').consecutiveFailures).toBe(0);
  });

  it('sem entrega no prazo aborta e reabre o disjuntor de quem estava em teste', async () => {
    const { world, run } = setup();
    const [m] = world.openDialogue('1', '2');
    Object.assign(m!, { status: WarmerMessageStatus.SENT, sentAt: addSeconds(NOON, -601) });
    world.number('1').breakerState = WarmerBreakerState.HALF_OPEN;
    await run();
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.DELIVERY_TIMEOUT);
    expect(world.number('1').breakerState).toBe(WarmerBreakerState.OPEN);
    expect(world.number('2').breakerState).toBe(WarmerBreakerState.CLOSED);
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.PAUSED]);
  });

  it('teste que não andou porque o parceiro caiu não reabre o disjuntor', async () => {
    const { world, run } = setup();
    const [m] = world.openDialogue('1', '2');
    Object.assign(m!, { status: WarmerMessageStatus.SENT, sentAt: addSeconds(NOON, -601) });
    world.number('1').breakerState = WarmerBreakerState.HALF_OPEN;
    world.sessionOf('2').status = 'DISCONNECTED';
    await run();
    expect(world.dialogues[0]!.status).toBe(WarmerDialogueStatus.ABORTED);
    expect(world.number('1').breakerState).toBe(WarmerBreakerState.HALF_OPEN);
  });

  it('turno que venceu à noite ganha o prazo inteiro depois da abertura', async () => {
    const { world, run } = setup();
    world.openDialogue('1', '2', 2, { dueAt: new Date('2026-12-08T00:59:00.000Z') });
    await run(new Date('2026-12-08T11:10:00.000Z')); // 08:10 em Brasília
    expect(world.dialogues[0]!.status).toBe(WarmerDialogueStatus.RUNNING);
    await run(new Date('2026-12-08T11:31:00.000Z'));
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.REPLY_TIMEOUT);
  });
});

describe('RunWarmerMaintenanceUseCase: limite da conta', () => {
  function oneTenant() {
    const ctx = setup(3);
    for (const id of ['1', '2', '3']) {
      ctx.world.number(id).tenantId = 't';
      ctx.world.number(id).enrolledAt = addSeconds(NOON, -10_000 + Number(id));
    }
    return ctx;
  }
  const statuses = (world: WarmerWorld) => ['1', '2', '3'].map((id) => world.number(id).pauseReason);

  it('acima do limite pausa os mais novos e retoma sozinho quando volta a caber', async () => {
    const { world, run } = oneTenant();
    world.limits.set('t', 1);
    await run();
    expect(statuses(world)).toEqual([null, 'PLAN_LIMIT', 'PLAN_LIMIT']);
    expect(world.audits.map((a) => a.action)).toEqual(['WARMER_NUMBER_PAUSED', 'WARMER_NUMBER_PAUSED']);

    world.limits.set('t', 2);
    await run();
    expect(statuses(world)).toEqual([null, null, 'PLAN_LIMIT']);
  });

  it('produto inativo pausa todos e a volta só retoma quem parou por isso', async () => {
    const { world, run } = oneTenant();
    Object.assign(world.number('1'), { status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.USER });
    Object.assign(world.number('2'), { status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION });
    world.withoutProduct.add('t');
    await run();
    expect(statuses(world)).toEqual(['USER', 'RESTRICTION', 'PLAN_LIMIT']);
    world.withoutProduct.clear();
    await run();
    expect(statuses(world)).toEqual(['USER', 'RESTRICTION', null]);
  });

  it('falha ao ler o plano não pausa ninguém', async () => {
    const { world, deps } = oneTenant();
    deps.products.has = async () => {
      throw new Error('banco');
    };
    world.limits.set('t', 0);
    expect((await new RunWarmerMaintenanceUseCase(deps).execute({ now: NOON })).failedSteps).toEqual([]);
    expect(statuses(world)).toEqual([null, null, null]);
  });
});

describe('RunWarmerMaintenanceUseCase: entrega', () => {
  it('número que falha com vários parceiros saudáveis é pausado; os parceiros não', async () => {
    const { world, run } = setup(4);
    sent(world, '1', '2', 2, false);
    sent(world, '1', '3', 4, false);
    sent(world, '4', '2', 1, true);
    sent(world, '4', '3', 1, true);
    await run();
    expect(world.events.map((e) => [e.numberId, e.signal])).toEqual([['1', WarmerRestrictionSignal.UNDELIVERED_OUTBOUND]]);
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.RESTRICTION]);
    await run();
    expect(world.events).toHaveLength(1);
  });

  it('número que ninguém alcança é pausado e quem enviou não perde o disjuntor', async () => {
    const { world, run } = setup(4);
    sent(world, '2', '1', 6, false);
    sent(world, '3', '1', 6, false);
    sent(world, '2', '4', 1, true);
    sent(world, '3', '4', 1, true);
    await run();
    expect(world.events.map((e) => [e.numberId, e.signal])).toEqual([['1', WarmerRestrictionSignal.UNREACHABLE_INBOUND]]);
    expect(world.number('2').breakerState).toBe(WarmerBreakerState.CLOSED);
    expect(world.number('3').breakerState).toBe(WarmerBreakerState.CLOSED);
  });

  it('par isolado não acusa ninguém; a taxa baixa abre só o disjuntor de quem enviou', async () => {
    const { world, run } = setup(3);
    sent(world, '1', '2', 5, false);
    await run();
    expect(world.events).toEqual([]);
    expect(world.number('1')).toMatchObject({ breakerState: WarmerBreakerState.OPEN, breakerReason: 'LOW_DELIVERY' });
    expect(world.number('2').breakerState).toBe(WarmerBreakerState.CLOSED);
  });

  it('parceiro com a sessão caída, ou que só voltou depois do envio, não conta contra ninguém', async () => {
    const { world, run } = setup(3);
    sent(world, '1', '2', 6, false);
    sent(world, '1', '3', 6, false);
    world.sessionOf('2').status = 'DISCONNECTED';
    world.sessionOf('3').connectedAt = addSeconds(NOON, -60);
    await run();
    expect(world.events).toEqual([]);
    expect(world.number('1').breakerState).toBe(WarmerBreakerState.CLOSED);
  });

  it('retomado por decisão humana não é pausado de novo pelas falhas antigas', async () => {
    const { world, deps, run } = setup(4);
    sent(world, '1', '2', 2, false);
    sent(world, '1', '3', 2, false);
    sent(world, '4', '2', 1, true);
    sent(world, '4', '3', 1, true);
    await run();
    const actor = { tenantId: 't-1', userId: 'u', role: 'ADMIN' } as const;
    await new ResolveWarmerRestrictionUseCase(deps).execute({ actor, numberId: '1', now: NOON });
    await run(addSeconds(NOON, 60));
    expect(world.number('1')).toMatchObject({ status: WarmerNumberStatus.ACTIVE, breakerState: WarmerBreakerState.HALF_OPEN });
  });
});

describe('RunWarmerMaintenanceUseCase: nota', () => {
  const awful = { sent: 2, failed: 40, rateLimited: 3, disconnects: 5 };

  it('nota crítica pausa por proteção e avisa; retomado, não é pausado de novo pela mesma nota', async () => {
    const { world, run } = setup();
    world.bump('1', DAY, awful);
    await run();
    expect(world.number('1')).toMatchObject({ status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.PROTECTION });
    expect(world.number('1').healthScore).toBeLessThan(world.settings.health.pauseBelow);
    expect(world.notices).toHaveLength(1);

    Object.assign(world.number('1'), { status: WarmerNumberStatus.ACTIVE, pauseReason: null });
    await run(addSeconds(NOON, 3_700));
    expect(world.number('1').status).toBe(WarmerNumberStatus.ACTIVE);
  });

  it('recalcula por hora, não a cada ciclo', async () => {
    const { world, run } = setup();
    await run();
    await run(addSeconds(NOON, 60));
    expect(world.number('1').healthAt).toEqual(NOON);
    await run(addSeconds(NOON, 3_600));
    expect(world.number('1').healthAt).toEqual(addSeconds(NOON, 3_600));
  });
});

describe('RunWarmerMaintenanceUseCase: disjuntor geral, avisos e retenção', () => {
  function manyOpen() {
    const ctx = setup(8);
    for (const id of ['1', '2', '3']) {
      Object.assign(ctx.world.number(id), {
        breakerState: WarmerBreakerState.OPEN, breakerUntil: addSeconds(NOON, 999), breakerOpenedAt: addSeconds(NOON, -60),
      });
    }
    return ctx;
  }

  it('muitos disjuntores abertos desligam o motor, com log de erro e auditoria', async () => {
    const { world, deps, run } = manyOpen();
    await run();
    expect(world.settings.enabled).toBe(false);
    expect(world.audits.map((a) => a.action)).toEqual(['WARMER_GLOBAL_BREAKER_TRIPPED']);
    expect(deps.log.error).toHaveBeenCalledOnce();
    await run();
    expect(world.audits).toHaveLength(1);
  });

  it('religado à mão, não desliga de novo pelas aberturas que o super admin já viu', async () => {
    const { world, run } = manyOpen();
    await run();
    world.settings = { ...world.settings, enabled: true };
    world.settingsUpdatedAt = addSeconds(NOON, 30);
    await run(addSeconds(NOON, 60));
    expect(world.settings.enabled).toBe(true);
  });

  it('configuração gravada por outra pessoa no mesmo instante prevalece', async () => {
    const { world, deps } = manyOpen();
    const get = deps.settingsStore.get;
    deps.settingsStore.get = async () => {
      const record = await get();
      world.settingsUpdatedAt = NOON;
      return record;
    };
    const result = await new RunWarmerMaintenanceUseCase(deps).execute({ now: NOON });
    expect(result.failedSteps).toEqual([]);
    expect(world.settings.enabled).toBe(true);
    expect(world.audits).toEqual([]);
  });

  it('avisa desconexão só depois do prazo e com avisos ligados', async () => {
    const { world, run } = setup();
    Object.assign(world.sessionOf('1'), { status: 'DISCONNECTED', disconnectedAt: addSeconds(NOON, -29 * 60) });
    world.settings.notifications.enabled = true;
    await run();
    expect(world.notices).toEqual([]);
    await run(addSeconds(NOON, 60));
    expect(world.notices).toEqual([
      { kind: WarmerNotificationKind.DISCONNECTED, numberId: '1', tenantId: 't-1', sessionId: 's-1', at: addSeconds(NOON, -29 * 60) },
    ]);
  });

  it('retenção apaga as conversas antigas em lotes e mantém o diário', async () => {
    const { world, deps, run } = setup();
    const purge = vi.spyOn(deps.dialogues, 'purgeFinishedBefore');
    sent(world, '1', '2', 450, true);
    world.bump('1', DAY, { sent: 1 });
    for (const d of world.dialogues) d.startedAt = addSeconds(NOON, -31 * 86_400);
    sent(world, '1', '2', 1, true);
    await run();
    expect(purge).toHaveBeenCalledTimes(3);
    expect(world.dialogues).toHaveLength(1);
    expect(world.day('1').sent).toBe(1);
  });

  it('erro em um passo não impede os seguintes e fica no log', async () => {
    const { world, deps } = manyOpen();
    deps.queue.closeStuck = async () => {
      throw new Error('banco');
    };
    deps.evidence.deliveryStats = async () => {
      throw new Error('banco');
    };
    const result = await new RunWarmerMaintenanceUseCase(deps).execute({ now: NOON });
    expect(result.failedSteps).toEqual(['stuck', 'delivery']);
    expect(world.settings.enabled).toBe(false);
    expect(deps.log.error).toHaveBeenCalledTimes(3);
  });

  it('ciclo frequente não consulta por conta nem por número; o de limpeza não repete os prazos', async () => {
    const { deps } = manyOpen();
    const readPlan = vi.spyOn(deps.entitlements, 'readAll');
    const closeStuck = vi.spyOn(deps.queue, 'closeStuck');
    const maintenance = new RunWarmerMaintenanceUseCase(deps);
    await maintenance.execute({ now: NOON, scope: 'FREQUENT' });
    expect(readPlan).not.toHaveBeenCalled();
    await maintenance.execute({ now: NOON, scope: 'HOUSEKEEPING' });
    expect(readPlan).toHaveBeenCalled();
    expect(closeStuck).toHaveBeenCalledOnce();
  });

  it('sessão excluída remove o número e audita', async () => {
    const { world, run } = setup();
    world.sessions.delete('s-1');
    await run();
    expect(world.number('1').status).toBe(WarmerNumberStatus.REMOVED);
    expect(world.audits[0]).toMatchObject({ action: 'WARMER_NUMBER_REMOVED', tenantId: 't-1' });
  });
});
