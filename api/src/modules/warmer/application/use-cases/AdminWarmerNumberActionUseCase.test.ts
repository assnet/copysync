import { describe, expect, it, vi } from 'vitest';
import type { WarmerBreakerTransition } from '../../domain/contracts/IWarmerNumberRepository';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerBreakerState, WarmerNumberStatus, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { AdminWarmerNumberActionUseCase, WARMER_ADMIN_ACTIONS } from './AdminWarmerNumberActionUseCase';
import { NOW, fakeAudit, platformActor, settingsRepo, slotSources, warmerNumber } from './warmerPanelFakes';

const { PAUSED, REMOVED } = WarmerNumberStatus;
const paused = (pauseReason: WarmerPauseReason) => warmerNumber({ status: PAUSED, pauseReason });

function setup(number: WarmerNumber | null) {
  const audit = fakeAudit();
  const numbers = {
    findByIdForPlatform: vi.fn(async () => number),
    pause: vi.fn(async (): Promise<WarmerNumber | null> => number),
    resume: vi.fn(async () => number),
    remove: vi.fn(async () => number),
    updateBreaker: vi.fn(async (_id: string, _now: Date, transition: WarmerBreakerTransition) => {
      const next = transition(number!);
      return { number: { ...number!, ...next }, opened: false };
    }),
  };
  const resolveRestriction = { execute: vi.fn(async () => number!) };
  const uc = new AdminWarmerNumberActionUseCase({ ...slotSources(), numbers, settings: settingsRepo(), resolveRestriction, audit, now: () => NOW });
  return { uc, numbers, resolveRestriction, audit };
}

describe('AdminWarmerNumberActionUseCase', () => {
  it('pausar usa o motivo que o cliente não desfaz e audita na conta do número', async () => {
    const { uc, numbers, audit } = setup(warmerNumber());
    await uc.execute(platformActor(), 'n1', 'PAUSE');
    expect(numbers.pause).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', reason: 'ADMIN' }));
    expect(audit.entries).toEqual([{
      tenantId: 't1', userId: 'root', action: 'WARMER_ADMIN_ACTION',
      meta: { action: 'PAUSE', numberId: 'n1', sessionId: 's1', fromStatus: 'ACTIVE', fromPauseReason: null },
    }]);
  });

  it.each([WarmerPauseReason.USER, WarmerPauseReason.PROTECTION, WarmerPauseReason.PLAN_LIMIT])('trava número já pausado por %s', async (reason) => {
    const { uc, numbers, audit } = setup(paused(reason));
    await uc.execute(platformActor(), 'n1', 'PAUSE');
    expect(numbers.pause).toHaveBeenCalledWith(expect.objectContaining({ reason: 'ADMIN', overrideReasons: ['USER', 'PROTECTION', 'PLAN_LIMIT'] }));
    expect(audit.entries[0]).toMatchObject({ meta: { action: 'PAUSE', fromStatus: 'PAUSED', fromPauseReason: reason } });
  });

  it('já travado pelo super admin: pausar de novo não grava nem audita', async () => {
    const { uc, numbers, audit } = setup(paused(WarmerPauseReason.ADMIN));
    await uc.execute(platformActor(), 'n1', 'PAUSE');
    expect(numbers.pause).not.toHaveBeenCalled();
    expect(audit.entries).toEqual([]);
  });

  it('estado mudou no meio da pausa: recusa sem auditar', async () => {
    const { uc, numbers, audit } = setup(warmerNumber());
    numbers.pause.mockResolvedValueOnce(null);
    await expect(uc.execute(platformActor(), 'n1', 'PAUSE')).rejects.toMatchObject({ meta: { reason: 'NOT_ACTIVE' } });
    expect(audit.entries).toEqual([]);
  });

  it('retoma o que o suporte pausou', async () => {
    const { uc, numbers, audit } = setup(paused(WarmerPauseReason.ADMIN));
    await uc.execute(platformActor(), 'n1', 'RESUME');
    expect(numbers.resume).toHaveBeenCalledWith(expect.objectContaining({ allowedReasons: expect.arrayContaining(['ADMIN']) }), 5);
    expect(audit.entries[0]).toMatchObject({ meta: { action: 'RESUME', fromPauseReason: 'ADMIN' } });
  });

  it('rearmar fecha o disjuntor e zera as falhas', async () => {
    const { uc, numbers } = setup(warmerNumber({
      breakerState: WarmerBreakerState.OPEN, breakerUntil: new Date(NOW.getTime() + 1), breakerReason: 'RATE_LIMIT', consecutiveFailures: 3,
    }));
    await uc.execute(platformActor(), 'n1', 'REARM');
    await expect(numbers.updateBreaker.mock.results[0]!.value).resolves.toMatchObject({
      number: { breakerState: 'CLOSED', breakerUntil: null, breakerReason: null, consecutiveFailures: 0 },
    });
  });

  it('retomar após restrição passa pelo mesmo caminho do cliente, na conta do número', async () => {
    const { uc, resolveRestriction, audit } = setup(paused(WarmerPauseReason.RESTRICTION));
    await uc.execute(platformActor(), 'n1', 'RESUME_AFTER_RESTRICTION');
    expect(resolveRestriction.execute).toHaveBeenCalledWith({ actor: { tenantId: 't1', userId: 'root', role: 'SUPER_ADMIN' }, numberId: 'n1', now: NOW });
    expect(audit.entries).toHaveLength(1);
  });

  it.each([
    ['PAUSE', paused(WarmerPauseReason.RESTRICTION), 'RESTRICTION'],
    ['RESUME', warmerNumber(), 'NOT_PAUSED'],
    ['RESUME', paused(WarmerPauseReason.RESTRICTION), 'RESTRICTION'],
    ['RESUME_AFTER_RESTRICTION', paused(WarmerPauseReason.USER), 'NOT_RESTRICTED'],
  ] as const)('%s recusado sem auditar', async (action, number, reason) => {
    const { uc, audit } = setup(number);
    await expect(uc.execute(platformActor(), 'n1', action)).rejects.toMatchObject({ code: 'WARMER_ACTION_NOT_ALLOWED', meta: { reason } });
    expect(audit.entries).toEqual([]);
  });

  it.each(WARMER_ADMIN_ACTIONS)('%s: removido = 404 e sem super admin = 403', async (action) => {
    await expect(setup(warmerNumber({ status: REMOVED })).uc.execute(platformActor(), 'n1', action)).rejects.toMatchObject({ statusCode: 404 });
    const { uc, numbers } = setup(warmerNumber());
    await expect(uc.execute(platformActor(false), 'n1', action)).rejects.toMatchObject({ statusCode: 403 });
    expect(numbers.findByIdForPlatform).not.toHaveBeenCalled();
  });
});
