import { describe, expect, it, vi } from 'vitest';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerNumberAlreadyEnrolledError } from '../../../../shared/errors/internal/WarmerErrors';
import { makeSession } from '../../../sessions/application/use-cases/sessionTestFakes';
import { ConnectDedicatedSessionUseCase } from './ConnectDedicatedSessionUseCase';
import { EnrollConnectedDedicatedSessionsUseCase } from './EnrollConnectedDedicatedSessionsUseCase';
import { NOW, actorOf, fakeAudit, fakeTerms, slotSources, warmerNumber } from './warmerPanelFakes';

function connectSetup(over: { accepted?: boolean; limit?: number } = {}) {
  const audit = fakeAudit();
  const suppression = { invalidate: vi.fn() };
  const numbers = {
    createDedicatedSession: vi.fn(async (data: { tenantId: string; name: string; declaredPhone?: string | null }, limit: number) => {
      if (limit < 1) throw new PlanLimitReachedError('warmer_numbers', limit);
      return makeSession({ id: 's9', ...data });
    }),
  };
  // `whatsapp_sessions: 0` do preset não pode impedir a criação.
  const deps = {
    ...slotSources({ whatsapp_sessions: 0, warmer_numbers: over.limit ?? 1 }), numbers, terms: fakeTerms(over.accepted ?? true), audit, suppression,
  };
  return { uc: new ConnectDedicatedSessionUseCase(deps), numbers, audit, suppression };
}

describe('ConnectDedicatedSessionUseCase', () => {
  it('cria pela vaga do Aquecedor, com o telefone normalizado, sem conectar', async () => {
    const { uc, numbers, audit, suppression } = connectSetup();
    const out = await uc.execute(actorOf(), { name: ' Chip novo ', declaredPhone: '(11) 99999-0000' });
    expect(out).toEqual({ sessionId: 's9', name: 'Chip novo', declaredPhone: '5511999990000', status: 'PENDING' });
    expect(numbers.createDedicatedSession).toHaveBeenCalledWith({ tenantId: 't1', name: 'Chip novo', declaredPhone: '5511999990000' }, 1);
    expect(suppression.invalidate).toHaveBeenCalled();
    expect(audit.entries[0]).toMatchObject({ action: 'SESSION_CREATED', meta: { sessionId: 's9', dedicated: true } });
    expect(JSON.stringify(audit.entries)).not.toContain('99999');
  });

  it.each([
    ['sem vaga', { limit: 0 }, { name: 'x' }, 'PLAN_LIMIT_REACHED'],
    ['sem termo', { accepted: false }, { name: 'x' }, 'WARMER_TERM_REQUIRED'],
    ['telefone inválido', {}, { name: 'x', declaredPhone: '123' }, 'SESSION_PHONE_INVALID'],
    ['nome em branco', {}, { name: '  ' }, 'VALIDATION_ERROR'],
  ])('%s', async (_name, over, input, code) => {
    const { uc, audit } = connectSetup(over);
    await expect(uc.execute(actorOf(), input)).rejects.toMatchObject({ code });
    expect(audit.entries).toEqual([]);
  });

  it('operador não cria', async () => {
    const { uc, numbers } = connectSetup();
    await expect(uc.execute(actorOf('OPERATOR'), { name: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(numbers.createDedicatedSession).not.toHaveBeenCalled();
  });
});

describe('EnrollConnectedDedicatedSessionsUseCase', () => {
  const pending = (sessionId: string, tenantId = 't1') => ({ tenantId, sessionId, phone: '5511999990001' });

  function setup(list: ReturnType<typeof pending>[], enable = async ({ sessionId }: { sessionId: string }) => warmerNumber({ sessionId })) {
    const audit = fakeAudit();
    const numbers = { listDedicatedAwaitingEnrollment: vi.fn(async (_tenantId?: string) => list), enableWithinLimit: vi.fn(enable) };
    const suppression = { invalidate: vi.fn() };
    return { numbers, audit, suppression, uc: new EnrollConnectedDedicatedSessionsUseCase({ ...slotSources(), numbers, audit, suppression, now: () => NOW }) };
  }

  it('habilita as conectadas e audita como automático, sem usuário', async () => {
    const { uc, numbers, audit, suppression } = setup([pending('s1')]);
    expect(await uc.execute({ tenantId: 't1' })).toBe(1);
    expect(numbers.listDedicatedAwaitingEnrollment).toHaveBeenCalledWith('t1');
    expect(suppression.invalidate).toHaveBeenCalledTimes(1);
    expect(audit.entries).toEqual([
      { tenantId: 't1', action: 'WARMER_NUMBER_ENABLED', meta: { numberId: 'n1', sessionId: 's1', dedicated: true, automatic: true } },
    ]);
  });

  it('recusa de uma não trava as outras', async () => {
    const { uc, audit } = setup([pending('s1'), pending('s2', 't2')], async ({ sessionId }) => {
      if (sessionId === 's1') throw new WarmerNumberAlreadyEnrolledError();
      return warmerNumber({ sessionId });
    });
    expect(await uc.execute()).toBe(1);
    expect(audit.entries).toHaveLength(1);
  });

  it('falha ao listar não derruba quem chamou', async () => {
    const { uc, numbers } = setup([]);
    numbers.listDedicatedAwaitingEnrollment.mockRejectedValueOnce(new Error('db'));
    expect(await uc.execute()).toBe(0);
  });
});
