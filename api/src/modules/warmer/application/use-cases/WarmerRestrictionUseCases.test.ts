import { describe, expect, it, vi } from 'vitest';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerNumberNotFoundError } from '../../../../shared/errors/internal/WarmerErrors';
import {
  WarmerBreakerState,
  WarmerDialogueStatus,
  WarmerMessageStatus,
  WarmerNotificationKind,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionSignal,
} from '../../domain/enums/WarmerEnums';
import { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';
import { ResolveWarmerRestrictionUseCase } from './ResolveWarmerRestrictionUseCase';
import { DAY, engineDeps, NOON, WarmerWorld } from './warmerEngineFakes';

const forbidden = { numberId: '1', cause: { type: 'SESSION_FORBIDDEN' }, now: NOON } as const;

function setup() {
  const world = new WarmerWorld();
  world.addNumber('1');
  world.addNumber('2');
  const deps = engineDeps(world);
  return { world, deps, detect: deps.detectRestriction, resolve: new ResolveWarmerRestrictionUseCase(deps) };
}

/** Falhas gravadas do número 1, da mais antiga à mais nova. */
function failSends(world: WarmerWorld, codes: string[]) {
  for (const errorCode of codes) {
    const [m] = world.openDialogue('1', '2');
    Object.assign(m!, { status: WarmerMessageStatus.FAILED, errorCode });
    world.dialogues.at(-1)!.status = WarmerDialogueStatus.ABORTED;
  }
}

describe('DetectWarmerRestrictionUseCase', () => {
  it('pausa, encerra as conversas, audita e avisa uma vez só', async () => {
    const { world, detect } = setup();
    world.openDialogue('1', '2');

    expect(await detect.execute(forbidden)).toBe(true);
    expect(await detect.execute(forbidden)).toBe(false);

    expect(world.number('1')).toMatchObject({ status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION });
    expect(world.dialogues[0]!.status).toBe(WarmerDialogueStatus.ABORTED);
    expect(world.events).toHaveLength(1);
    expect(world.audits.map((a) => a.action)).toEqual(['WARMER_RESTRICTION_DETECTED']);
    expect(world.notices).toEqual([
      { kind: WarmerNotificationKind.RESTRICTION, numberId: '1', tenantId: 't-1', sessionId: 's-1', at: NOON, signal: WarmerRestrictionSignal.SESSION_FORBIDDEN },
    ]);
  });

  it('falha na auditoria não desfaz a pausa nem o aviso', async () => {
    const { world, deps } = setup();
    const detect = new DetectWarmerRestrictionUseCase({ ...deps, audit: { create: vi.fn().mockRejectedValue(new Error('banco')) } });
    expect(await detect.execute(forbidden)).toBe(true);
    expect(world.number('1').status).toBe(WarmerNumberStatus.PAUSED);
    expect(world.notices).toHaveLength(1);
  });

  it('detector desligado não faz nada', async () => {
    const { world, detect } = setup();
    world.settings.restriction.enabled = false;
    expect(await detect.execute(forbidden)).toBe(false);
    expect(world.number('1').status).toBe(WarmerNumberStatus.ACTIVE);
  });

  it('limite de taxa repetido no dia acusa; falha comum com limites antigos não', async () => {
    const { world, detect } = setup();
    world.bump('1', DAY, { rateLimited: 2 });
    const failed = (errorCode: string, rateLimited: boolean) =>
      detect.execute({ numberId: '1', cause: { type: 'SEND_FAILED', errorCode, rateLimited }, now: NOON });

    expect(await failed('SEND_TIMEOUT', false)).toBe(false);
    expect(await failed('ENGINE_RATE_LIMITED', true)).toBe(true);
    expect(world.events[0]!.signal).toBe(WarmerRestrictionSignal.RATE_LIMIT_REPEATED);
  });

  it('só recusas contam para a sequência: tempo esgotado no meio não soma', async () => {
    const { world, detect } = setup();
    const cause = { type: 'SEND_FAILED', errorCode: 'MESSAGE_SEND_FAILED', rateLimited: false } as const;

    failSends(world, ['MESSAGE_SEND_FAILED', 'SEND_TIMEOUT', 'MESSAGE_SEND_FAILED']);
    expect(await detect.execute({ numberId: '1', cause, now: NOON })).toBe(false);
    failSends(world, ['MESSAGE_SEND_FAILED']);
    expect(await detect.execute({ numberId: '1', cause, now: NOON })).toBe(true);
    expect(world.events[0]).toMatchObject({ signal: WarmerRestrictionSignal.SEND_REJECTED, evidence: { rejections: 3 } });
  });
});

describe('ResolveWarmerRestrictionUseCase', () => {
  const admin = { tenantId: 't-1', userId: 'u1', role: 'ADMIN' } as const;

  it('ADMIN retoma em meia-abertura, fecha o evento e audita', async () => {
    const { world, detect, resolve } = setup();
    await detect.execute(forbidden);

    const number = await resolve.execute({ actor: admin, numberId: '1', now: NOON });

    expect(number).toMatchObject({ status: WarmerNumberStatus.ACTIVE, breakerState: WarmerBreakerState.HALF_OPEN });
    expect(world.events[0]).toMatchObject({ resolvedAt: NOON, resolvedByUserId: 'u1' });
    expect(world.audits.at(-1)).toMatchObject({ action: 'WARMER_RESTRICTION_RESOLVED', userId: 'u1' });
  });

  it('OPERATOR é recusado e outra conta recebe 404', async () => {
    const { world, detect, resolve } = setup();
    await detect.execute(forbidden);

    await expect(resolve.execute({ actor: { ...admin, role: 'OPERATOR' }, numberId: '1', now: NOON })).rejects.toMatchObject({ statusCode: 403 });
    await expect(resolve.execute({ actor: { ...admin, tenantId: 't-2' }, numberId: '1', now: NOON })).rejects.toBeInstanceOf(WarmerNumberNotFoundError);
    expect(world.number('1').pauseReason).toBe(WarmerPauseReason.RESTRICTION);
  });

  it('sem vaga ou sem o produto não retoma', async () => {
    const { world, detect, resolve } = setup();
    await detect.execute(forbidden);
    world.withoutProduct.add('t-1');
    await expect(resolve.execute({ actor: admin, numberId: '1', now: NOON })).rejects.toBeInstanceOf(PlanLimitReachedError);
  });
});
