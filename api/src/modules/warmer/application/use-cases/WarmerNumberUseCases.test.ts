import { describe, expect, it, vi } from 'vitest';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import type { ResumeWarmerNumberInput } from '../../domain/contracts/IWarmerNumberRepository';
import type { WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerNumberStatus, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { WARMER_TERM_VERSION } from '../../domain/services/warmerTerm';
import { AcceptWarmerTermUseCase } from './AcceptWarmerTermUseCase';
import { EnableWarmerNumberUseCase, RemoveWarmerNumberUseCase, SetWarmerNumberActiveUseCase } from './WarmerNumberUseCases';
import { NOW, actorOf, fakeAudit, fakeTerms, sessionRef, settingsRepo, slotSources, warmerNumber } from './warmerPanelFakes';

const { PAUSED, REMOVED } = WarmerNumberStatus;

function setup(input: {
  session?: WarmerSessionRef | null;
  number?: WarmerNumber | null;
  accepted?: boolean;
  limit?: number;
  activeInTenant?: number;
} = {}) {
  let current = input.number ?? null;
  const audit = fakeAudit();
  const suppression = { invalidate: vi.fn() };
  const numbers = {
    findById: vi.fn(async (tenantId: string) => (current?.tenantId === tenantId ? current : null)),
    findBySession: vi.fn(async () => (current && current.status !== REMOVED ? current : null)),
    enableWithinLimit: vi.fn(async (_input: unknown, limit: number) => {
      if (limit < 1) throw new PlanLimitReachedError('warmer_numbers', limit);
      return (current = warmerNumber());
    }),
    pause: vi.fn(async () => (current = warmerNumber({ status: PAUSED, pauseReason: WarmerPauseReason.USER }))),
    resume: vi.fn(async (req: ResumeWarmerNumberInput, limit: number) => {
      if (!req.allowedReasons.includes(current!.pauseReason!)) return null;
      if ((input.activeInTenant ?? 0) >= limit) throw new PlanLimitReachedError('warmer_numbers', limit);
      return (current = warmerNumber());
    }),
    remove: vi.fn(async (req: { tenantId: string }) =>
      (current?.tenantId === req.tenantId ? { ...current, status: REMOVED } : null)),
  };
  const deps = {
    ...slotSources({ warmer_numbers: input.limit ?? 5 }),
    numbers,
    sessions: { findById: vi.fn(async () => (input.session === undefined ? sessionRef() : input.session)) },
    terms: fakeTerms(input.accepted ?? true),
    settings: settingsRepo(),
    audit,
    suppression,
    now: () => NOW,
  };
  return { deps, numbers, audit, suppression };
}

describe('EnableWarmerNumberUseCase', () => {
  it('habilita, invalida a supressão depois de gravar e audita', async () => {
    const { deps, numbers, audit, suppression } = setup();
    const out = await new EnableWarmerNumberUseCase(deps).execute(actorOf(), 's1');
    expect(out.number).toMatchObject({ id: 'n1', state: 'WARMING', day: 1, phase: 1 });
    expect(numbers.enableWithinLimit).toHaveBeenCalledWith({ tenantId: 't1', sessionId: 's1', now: NOW }, 5);
    expect(suppression.invalidate.mock.invocationCallOrder[0]!).toBeGreaterThan(numbers.enableWithinLimit.mock.invocationCallOrder[0]!);
    expect(audit.entries).toEqual([
      { tenantId: 't1', userId: 'u1', action: 'WARMER_NUMBER_ENABLED', meta: { numberId: 'n1', sessionId: 's1', dedicated: false } },
    ]);
  });

  it.each([
    ['inexistente ou de outra conta', null, 'NOT_FOUND'],
    ['Telegram', sessionRef({ engine: 'telegram' }), 'UNSUPPORTED_CHANNEL'],
    ['desconectada', sessionRef({ status: 'DISCONNECTED' }), 'NOT_CONNECTED'],
    ['sem telefone', sessionRef({ phone: null }), 'NOT_CONNECTED'],
  ] as const)('sessão %s não entra', async (_name, session, reason) => {
    const { deps, numbers } = setup({ session });
    await expect(new EnableWarmerNumberUseCase(deps).execute(actorOf(), 's1'))
      .rejects.toMatchObject({ code: 'WARMER_SESSION_NOT_ELIGIBLE', meta: { reason } });
    expect(numbers.enableWithinLimit).not.toHaveBeenCalled();
  });

  it('sem aceite da versão atual do termo', async () => {
    const { deps, numbers } = setup({ accepted: false });
    await expect(new EnableWarmerNumberUseCase(deps).execute(actorOf(), 's1'))
      .rejects.toMatchObject({ code: 'WARMER_TERM_REQUIRED', meta: { noticeVersion: WARMER_TERM_VERSION } });
    expect(numbers.enableWithinLimit).not.toHaveBeenCalled();
  });

  it('sem vaga não audita nem invalida', async () => {
    const { deps, audit, suppression } = setup({ limit: 0 });
    await expect(new EnableWarmerNumberUseCase(deps).execute(actorOf(), 's1')).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
    expect(audit.entries).toEqual([]);
    expect(suppression.invalidate).not.toHaveBeenCalled();
  });

  it('já habilitada volta como está, sem retomar a pausa', async () => {
    const { deps, numbers, audit } = setup({ number: warmerNumber({ status: PAUSED, pauseReason: WarmerPauseReason.ADMIN }) });
    const out = await new EnableWarmerNumberUseCase(deps).execute(actorOf(), 's1');
    expect(out.number).toMatchObject({ state: 'PAUSED', pauseReason: 'ADMIN' });
    expect(numbers.enableWithinLimit).not.toHaveBeenCalled();
    expect(audit.entries).toEqual([]);
  });
});

describe('SetWarmerNumberActiveUseCase', () => {
  it('pausa encerrando as conversas e audita', async () => {
    const { deps, numbers, audit } = setup({ number: warmerNumber() });
    const out = await new SetWarmerNumberActiveUseCase(deps).execute(actorOf(), 'n1', false);
    expect(out.number).toMatchObject({ state: 'PAUSED', pauseReason: 'USER' });
    expect(numbers.pause).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 't1', numberId: 'n1', reason: 'USER', abort: { reason: 'NUMBER_UNAVAILABLE', nextPlanAt: null },
    }));
    expect(audit.entries[0]!.action).toBe('WARMER_NUMBER_PAUSED');
  });

  it('pedir o estado em que já está não grava nada', async () => {
    const { deps, numbers, audit } = setup({ number: warmerNumber() });
    await new SetWarmerNumberActiveUseCase(deps).execute(actorOf(), 'n1', true);
    expect(numbers.resume).not.toHaveBeenCalled();
    expect(audit.entries).toEqual([]);
  });

  it.each([WarmerPauseReason.USER, WarmerPauseReason.PROTECTION, WarmerPauseReason.PLAN_LIMIT])('cliente retoma pausa %s com vaga', async (pauseReason) => {
    const { deps, audit, suppression } = setup({ number: warmerNumber({ status: PAUSED, pauseReason }) });
    const out = await new SetWarmerNumberActiveUseCase(deps).execute(actorOf(), 'n1', true);
    expect(out.number!.state).toBe('WARMING');
    expect(suppression.invalidate).toHaveBeenCalled();
    expect(audit.entries[0]).toMatchObject({ action: 'WARMER_NUMBER_ENABLED', meta: { resumedFrom: pauseReason } });
  });

  it('PLAN_LIMIT sem vaga é recusado', async () => {
    const { deps, audit } = setup({ number: warmerNumber({ status: PAUSED, pauseReason: WarmerPauseReason.PLAN_LIMIT }), limit: 1, activeInTenant: 1 });
    await expect(new SetWarmerNumberActiveUseCase(deps).execute(actorOf(), 'n1', true)).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
    expect(audit.entries).toEqual([]);
  });

  it.each([WarmerPauseReason.RESTRICTION, WarmerPauseReason.ADMIN])('%s não volta por aqui', async (pauseReason) => {
    const { deps, numbers } = setup({ number: warmerNumber({ status: PAUSED, pauseReason }) });
    await expect(new SetWarmerNumberActiveUseCase(deps).execute(actorOf(), 'n1', true))
      .rejects.toMatchObject({ code: 'WARMER_ACTION_NOT_ALLOWED', statusCode: 409, meta: { reason: pauseReason } });
    expect(numbers.resume).not.toHaveBeenCalled();
  });

  it('número de outra conta não existe', async () => {
    const { deps } = setup({ number: warmerNumber({ tenantId: 't2' }) });
    await expect(new SetWarmerNumberActiveUseCase(deps).execute(actorOf(), 'n1', false)).rejects.toMatchObject({ code: 'WARMER_NUMBER_NOT_FOUND' });
  });
});

describe('RemoveWarmerNumberUseCase', () => {
  it('remove pela operação que encerra as conversas e audita', async () => {
    const { deps, numbers, audit } = setup({ number: warmerNumber() });
    await new RemoveWarmerNumberUseCase(deps).execute(actorOf(), 'n1');
    expect(numbers.remove).toHaveBeenCalledWith({ tenantId: 't1', numberId: 'n1', actorUserId: 'u1', now: NOW });
    expect(audit.entries[0]).toMatchObject({ action: 'WARMER_NUMBER_REMOVED', meta: { numberId: 'n1', sessionId: 's1' } });
  });

  it('de outra conta ou já removido = 404, sem auditoria', async () => {
    const { deps, audit } = setup({ number: warmerNumber({ tenantId: 't2' }) });
    await expect(new RemoveWarmerNumberUseCase(deps).execute(actorOf(), 'n1')).rejects.toMatchObject({ statusCode: 404 });
    expect(audit.entries).toEqual([]);
  });
});

describe('AcceptWarmerTermUseCase', () => {
  it('grava versão, usuário e data uma vez só', async () => {
    const terms = fakeTerms(false);
    const audit = fakeAudit();
    const uc = new AcceptWarmerTermUseCase(terms, audit, () => NOW);
    await expect(uc.execute(actorOf(), WARMER_TERM_VERSION)).resolves.toEqual({ version: WARMER_TERM_VERSION, accepted: true });
    expect(terms.accept).toHaveBeenCalledWith({ tenantId: 't1', noticeVersion: WARMER_TERM_VERSION, acceptedByUserId: 'u1', acceptedAt: NOW });
    expect(audit.entries).toHaveLength(1);

    const again = fakeTerms(true);
    await new AcceptWarmerTermUseCase(again, audit).execute(actorOf(), WARMER_TERM_VERSION);
    expect(again.accept).not.toHaveBeenCalled();
    expect(audit.entries).toHaveLength(1);
  });

  it('versão antiga não vale como aceite da atual', async () => {
    const terms = fakeTerms(false);
    await expect(new AcceptWarmerTermUseCase(terms, fakeAudit()).execute(actorOf(), '2020-01-01'))
      .rejects.toMatchObject({ code: 'WARMER_TERM_REQUIRED', meta: { noticeVersion: WARMER_TERM_VERSION } });
    expect(terms.accept).not.toHaveBeenCalled();
  });
});

it('operador não faz nenhuma escrita', async () => {
  const { deps, numbers, audit } = setup({ number: warmerNumber() });
  const op = actorOf('OPERATOR');
  const terms = fakeTerms(false);
  for (const attempt of [
    new EnableWarmerNumberUseCase(deps).execute(op, 's1'),
    new SetWarmerNumberActiveUseCase(deps).execute(op, 'n1', false),
    new RemoveWarmerNumberUseCase(deps).execute(op, 'n1'),
    new AcceptWarmerTermUseCase(terms, audit).execute(op, WARMER_TERM_VERSION),
  ]) await expect(attempt).rejects.toMatchObject({ code: 'FORBIDDEN' });
  for (const fn of [numbers.enableWithinLimit, numbers.pause, numbers.remove, terms.accept]) expect(fn).not.toHaveBeenCalled();
  expect(audit.entries).toEqual([]);
});
