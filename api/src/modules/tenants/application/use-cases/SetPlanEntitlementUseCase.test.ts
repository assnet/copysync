import { describe, expect, it, vi } from 'vitest';
import { SetPlanEntitlementUseCase, type PlanEntitlementTransaction } from './SetPlanEntitlementUseCase';
import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';

function setup(opts: { auditFails?: boolean } = {}) {
  const calls: string[] = [];
  const presets = { listByKeys: vi.fn(), setForPlan: vi.fn(async () => { calls.push('preset'); return { tenantsUpdated: 3 }; }) };
  const audit = {
    create: vi.fn(async () => {
      calls.push('audit');
      if (opts.auditFails) throw new Error('db down');
    }),
  };
  const transaction = vi.fn(async (fn) => {
    calls.push('begin');
    const r = await fn({ presets, audit });
    calls.push('commit');
    return r;
  }) as unknown as PlanEntitlementTransaction & ReturnType<typeof vi.fn>;
  return { uc: new SetPlanEntitlementUseCase(transaction), presets, audit, transaction, calls };
}

const ok = { planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true, actorUserId: 'admin-1' };

describe('SetPlanEntitlementUseCase', () => {
  it('grava preset e auditoria dentro da mesma transação', async () => {
    const { uc, presets, audit, calls } = setup();
    const out = await uc.execute(ok);
    expect(out).toEqual({ planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true, tenantsUpdated: 3 });
    expect(presets.setForPlan).toHaveBeenCalledWith({ planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true });
    expect(audit.create).toHaveBeenCalledWith({
      userId: 'admin-1',
      action: 'PLAN_ENTITLEMENT_CHANGED',
      meta: { planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true, tenantsUpdated: 3 },
    });
    expect(calls).toEqual(['begin', 'preset', 'audit', 'commit']);
  });

  it('desligar grava false', async () => {
    const { uc, presets } = setup();
    await uc.execute({ ...ok, value: false });
    expect(presets.setForPlan).toHaveBeenCalledWith(expect.objectContaining({ value: false }));
  });

  it('chave fora da allowlist → ValidationError 400, sem abrir transação', async () => {
    const { uc, transaction } = setup();
    const err = await uc.execute({ ...ok, key: 'storefront_enabled' }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.statusCode).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('plano de outro produto (chave de Afiliados em plano Saver) → ValidationError 400, sem abrir transação', async () => {
    const { uc, transaction } = setup();
    for (const key of ['marketplace_shein_enabled', 'offer_hunter_enabled']) {
      const err = await uc.execute({ ...ok, key, planSlug: 'SAVER_PRO' }).catch((e) => e);
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
    const num = await uc.execute({ ...ok, key: 'offer_hunter_finds_per_day', value: 5, planSlug: 'SAVER_MAX' }).catch((e) => e);
    expect(num).toBeInstanceOf(ValidationError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('plano desconhecido → ValidationError 400, sem abrir transação', async () => {
    const { uc, transaction } = setup();
    const err = await uc.execute({ ...ok, planSlug: 'pro' }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('chave numérica: inteiro na faixa grava, propaga e audita na mesma transação', async () => {
    const { uc, presets, audit, calls } = setup();
    const out = await uc.execute({ ...ok, key: 'offer_hunter_finds_per_day', value: 25 });
    expect(out).toEqual({ planSlug: 'COPYSYNC_PRO', key: 'offer_hunter_finds_per_day', value: 25, tenantsUpdated: 3 });
    expect(presets.setForPlan).toHaveBeenCalledWith({ planSlug: 'COPYSYNC_PRO', key: 'offer_hunter_finds_per_day', value: 25 });
    expect(audit.create).toHaveBeenCalledWith({
      userId: 'admin-1',
      action: 'PLAN_ENTITLEMENT_CHANGED',
      meta: { planSlug: 'COPYSYNC_PRO', key: 'offer_hunter_finds_per_day', value: 25, tenantsUpdated: 3 },
    });
    expect(calls).toEqual(['begin', 'preset', 'audit', 'commit']);
  });

  it('chave numérica: limites da faixa (0 e 100) aceitos', async () => {
    const { uc, presets } = setup();
    await uc.execute({ ...ok, key: 'offer_hunter_finds_per_day', value: 0 });
    await uc.execute({ ...ok, key: 'offer_hunter_finds_per_day', value: 100 });
    expect(presets.setForPlan).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['fora da faixa (acima)', 'offer_hunter_finds_per_day', 101],
    ['fora da faixa (negativo)', 'offer_hunter_finds_per_day', -1],
    ['não inteiro', 'offer_hunter_finds_per_day', 2.5],
    ['boolean em chave numérica', 'offer_hunter_finds_per_day', true],
    ['número em chave booleana', 'marketplace_shein_enabled', 1],
    ['número em chave booleana (caçador)', 'offer_hunter_enabled', 0],
  ] as const)('%s → ValidationError 400, sem abrir transação', async (_label, key, value) => {
    const { uc, transaction } = setup();
    const err = await uc.execute({ ...ok, key, value }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.statusCode).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('ilimitado: null em chave allowUnlimited grava, propaga e audita o null', async () => {
    const { uc, presets, audit } = setup();
    for (const key of ['saver_groups', 'saver_contacts']) {
      const out = await uc.execute({ planSlug: 'SAVER_PRO', key, value: null, actorUserId: 'admin-1' });
      expect(out).toEqual({ planSlug: 'SAVER_PRO', key, value: null, tenantsUpdated: 3 });
      expect(presets.setForPlan).toHaveBeenCalledWith({ planSlug: 'SAVER_PRO', key, value: null });
      expect(audit.create).toHaveBeenCalledWith({
        userId: 'admin-1', action: 'PLAN_ENTITLEMENT_CHANGED', meta: { planSlug: 'SAVER_PRO', key, value: null, tenantsUpdated: 3 },
      });
    }
  });

  it('limites do Saver e vagas do Aquecedor: faixa de cada chave aceita nas bordas', async () => {
    const { uc, presets } = setup();
    const cases: [string, string, boolean | number][] = [
      ['SAVER_LITE', 'saver_groups', 0], ['SAVER_LITE', 'saver_groups', 10_000],
      ['SAVER_PRO', 'saver_contacts', 10_000_000],
      ['SAVER_MAX', 'saver_group_scans_per_day', 500], ['SAVER_MAX', 'saver_group_scans_per_day', 0],
      ['SAVER_LITE', 'saver_auto_refresh_enabled', true],
      ['WARMER_LITE', 'warmer_numbers', 1], ['WARMER_MAX', 'warmer_numbers', 500],
    ];
    for (const [planSlug, key, value] of cases) await uc.execute({ planSlug, key, value, actorUserId: 'admin-1' });
    expect(presets.setForPlan).toHaveBeenCalledTimes(cases.length);
  });

  it.each([
    ['null em chave inteira sem ilimitado (caçador)', 'COPYSYNC_PRO', 'offer_hunter_finds_per_day', null],
    ['null em leituras por dia (teto de proteção)', 'SAVER_MAX', 'saver_group_scans_per_day', null],
    ['null em vagas do Aquecedor', 'WARMER_PRO', 'warmer_numbers', null],
    ['null em chave booleana', 'COPYSYNC_PRO', 'marketplace_shein_enabled', null],
    ['null em booleano do Saver', 'SAVER_PRO', 'saver_auto_refresh_enabled', null],
    ['leituras por dia acima do teto', 'SAVER_MAX', 'saver_group_scans_per_day', 501],
    ['grupos acima da faixa', 'SAVER_MAX', 'saver_groups', 10_001],
    ['contatos negativos', 'SAVER_MAX', 'saver_contacts', -1],
    ['vagas do Aquecedor em 0', 'WARMER_LITE', 'warmer_numbers', 0],
    ['vagas do Aquecedor acima da faixa', 'WARMER_MAX', 'warmer_numbers', 501],
    ['texto vazio (não vira ilimitado)', 'SAVER_MAX', 'saver_groups', ''],
    ['texto numérico', 'SAVER_MAX', 'saver_groups', '10'],
    ['undefined', 'SAVER_MAX', 'saver_groups', undefined],
    ['chave do Saver em plano de Afiliados', 'COPYSYNC_MAX', 'saver_groups', 5],
    ['chave do Saver em plano do Aquecedor', 'WARMER_MAX', 'saver_groups', null],
    ['vagas do Aquecedor em plano Saver', 'SAVER_MAX', 'warmer_numbers', 5],
  ] as const)('%s → ValidationError 400, sem abrir transação', async (_label, planSlug, key, value) => {
    const { uc, transaction } = setup();
    const err = await uc.execute({ planSlug, key, value, actorUserId: 'admin-1' }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.statusCode).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('chave booleana nova do caçador grava como as demais', async () => {
    const { uc, presets } = setup();
    await uc.execute({ ...ok, key: 'offer_hunter_enabled', value: true });
    expect(presets.setForPlan).toHaveBeenCalledWith({ planSlug: 'COPYSYNC_PRO', key: 'offer_hunter_enabled', value: true });
  });

  it('falha na auditoria propaga (a transação desfaz o preset)', async () => {
    const { uc, calls } = setup({ auditFails: true });
    await expect(uc.execute(ok)).rejects.toThrow('db down');
    expect(calls).not.toContain('commit');
  });
});
