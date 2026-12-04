import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { planEntitlementAdminRoutes } from './planEntitlementAdmin.routes';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { ListAdminPlanEntitlementsUseCase } from '../../application/use-cases/ListAdminPlanEntitlementsUseCase';
import { SetPlanEntitlementUseCase } from '../../application/use-cases/SetPlanEntitlementUseCase';
import { SetFeatureAudienceUseCase } from '../../application/use-cases/SetFeatureAudienceUseCase';

/* Contrato HTTP sem banco: Prisma vazio, auth falsa, use cases espionados no protótipo. */
const auth = vi.hoisted(() => ({ loggedIn: true, isSuperAdmin: false }));
vi.mock('../../../../shared/database/prisma.client', () => ({ prisma: {} }));
vi.mock('../../../../shared/http/hooks/authHook', async () => {
  const { UnauthorizedError } = await import('../../../../shared/errors/internal/AuthErrors');
  return {
    authHook: async (request: { user?: unknown }) => {
      if (!auth.loggedIn) throw new UnauthorizedError('Missing token');
      request.user = { userId: 'admin-1', isSuperAdmin: auth.isSuperAdmin };
    },
  };
});

const URL = '/api/admin/plan-entitlements';
const OTHER_PRODUCTS_NULL = {
  SAVER_LITE: null, SAVER_PRO: null, SAVER_MAX: null,
  WARMER_LITE: null, WARMER_PRO: null, WARMER_MAX: null,
};
const OWNED = { product: 'AFFILIATES' as const, editablePlans: ['COPYSYNC_LITE' as const, 'COPYSYNC_PRO' as const, 'COPYSYNC_MAX' as const] };
const COUNTS = { COPYSYNC_LITE: 3, COPYSYNC_PRO: 0, COPYSYNC_MAX: 12, SAVER_LITE: 0, SAVER_PRO: 7, SAVER_MAX: 1, WARMER_LITE: 0, WARMER_PRO: 0, WARMER_MAX: 2 };
const PUT_OK = `${URL}/COPYSYNC_PRO/marketplace_shein_enabled`;
let app: FastifyInstance;

beforeEach(async () => {
  auth.loggedIn = true;
  auth.isSuperAdmin = true;
  app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(planEntitlementAdminRoutes, { prefix: URL });
  await app.ready();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await app.close();
});

describe('GET /admin/plan-entitlements', () => {
  it('sem login → 401, sem consultar', async () => {
    auth.loggedIn = false;
    const spy = vi.spyOn(ListAdminPlanEntitlementsUseCase.prototype, 'execute');
    expect((await app.inject({ method: 'GET', url: URL })).statusCode).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });

  it('não super admin → 401 (superAdminHook lança UnauthorizedError)', async () => {
    auth.isSuperAdmin = false;
    const spy = vi.spyOn(ListAdminPlanEntitlementsUseCase.prototype, 'execute');
    const res = await app.inject({ method: 'GET', url: URL });
    expect(res.statusCode).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });

  it('super admin → 200 com planos e chaves', async () => {
    vi.spyOn(ListAdminPlanEntitlementsUseCase.prototype, 'tenantCounts').mockResolvedValue(COUNTS);
    vi.spyOn(ListAdminPlanEntitlementsUseCase.prototype, 'execute').mockResolvedValue([
      { key: 'marketplace_shein_enabled', type: { kind: 'boolean' }, plans: { COPYSYNC_LITE: null, COPYSYNC_PRO: false, COPYSYNC_MAX: true, ...OTHER_PRODUCTS_NULL }, ...OWNED, superAdminOnly: null },
      { key: 'offer_hunter_finds_per_day', type: { kind: 'integer', min: 0, max: 100 }, plans: { COPYSYNC_LITE: 0, COPYSYNC_PRO: 0, COPYSYNC_MAX: 10, ...OTHER_PRODUCTS_NULL }, ...OWNED, superAdminOnly: null },
      { key: 'offer_hunter_enabled', type: { kind: 'boolean' }, plans: { COPYSYNC_LITE: false, COPYSYNC_PRO: false, COPYSYNC_MAX: true, ...OTHER_PRODUCTS_NULL }, ...OWNED, superAdminOnly: true },
    ]);
    const res = await app.inject({ method: 'GET', url: URL });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      success: true,
      data: {
        plans: ['COPYSYNC_LITE', 'COPYSYNC_PRO', 'COPYSYNC_MAX', 'SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX', 'WARMER_LITE', 'WARMER_PRO', 'WARMER_MAX'],
        tenantCounts: COUNTS,
        entitlements: [
          { key: 'marketplace_shein_enabled', type: { kind: 'boolean' }, plans: { COPYSYNC_LITE: null, COPYSYNC_PRO: false, COPYSYNC_MAX: true, ...OTHER_PRODUCTS_NULL }, ...OWNED, superAdminOnly: null },
          { key: 'offer_hunter_finds_per_day', type: { kind: 'integer', min: 0, max: 100 }, plans: { COPYSYNC_LITE: 0, COPYSYNC_PRO: 0, COPYSYNC_MAX: 10, ...OTHER_PRODUCTS_NULL }, ...OWNED, superAdminOnly: null },
          { key: 'offer_hunter_enabled', type: { kind: 'boolean' }, plans: { COPYSYNC_LITE: false, COPYSYNC_PRO: false, COPYSYNC_MAX: true, ...OTHER_PRODUCTS_NULL }, ...OWNED, superAdminOnly: true },
        ],
      },
    });
  });

  it('limite com ilimitado: allowUnlimited no tipo e unlimitedPlans saem na resposta', async () => {
    vi.spyOn(ListAdminPlanEntitlementsUseCase.prototype, 'tenantCounts').mockResolvedValue(COUNTS);
    const row = {
      key: 'saver_groups', type: { kind: 'integer' as const, min: 0, max: 10_000, allowUnlimited: true as const },
      plans: { COPYSYNC_LITE: null, COPYSYNC_PRO: null, COPYSYNC_MAX: null, ...OTHER_PRODUCTS_NULL, SAVER_LITE: 10 },
      unlimitedPlans: ['SAVER_MAX' as const], product: 'SAVER' as const,
      editablePlans: ['SAVER_LITE' as const, 'SAVER_PRO' as const, 'SAVER_MAX' as const], superAdminOnly: null,
    };
    vi.spyOn(ListAdminPlanEntitlementsUseCase.prototype, 'execute').mockResolvedValue([row]);
    const res = await app.inject({ method: 'GET', url: URL });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.entitlements).toEqual([row]);
  });
});

describe('PUT /admin/plan-entitlements/:planSlug/:key', () => {
  it('ilimitado: null em chave que aceita → 200 com value null (não vira false nem 0)', async () => {
    const spy = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute').mockResolvedValue({
      planSlug: 'SAVER_PRO', key: 'saver_groups', value: null, tenantsUpdated: 7,
    });
    const res = await app.inject({ method: 'PUT', url: `${URL}/SAVER_PRO/saver_groups`, payload: { value: null } });
    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ planSlug: 'SAVER_PRO', key: 'saver_groups', value: null, actorUserId: 'admin-1' });
    expect(res.json().data).toEqual({ planSlug: 'SAVER_PRO', key: 'saver_groups', value: null, tenantsUpdated: 7 });
  });

  it('null onde não há ilimitado → 400 VALIDATION_ERROR (use case real, sem coerção para false/0)', async () => {
    for (const path of ['COPYSYNC_PRO/offer_hunter_finds_per_day', 'COPYSYNC_PRO/marketplace_shein_enabled', 'SAVER_MAX/saver_group_scans_per_day', 'SAVER_PRO/saver_auto_refresh_enabled', 'WARMER_PRO/warmer_numbers']) {
      const res = await app.inject({ method: 'PUT', url: `${URL}/${path}`, payload: { value: null } });
      expect(res.statusCode, path).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('texto nunca é convertido: "" não vira ilimitado, "5" não vira número, "true" não vira boolean', async () => {
    for (const [path, value] of [['SAVER_MAX/saver_groups', ''], ['SAVER_MAX/saver_groups', '5'], ['SAVER_PRO/saver_auto_refresh_enabled', 'true'], ['COPYSYNC_PRO/marketplace_shein_enabled', 'false']]) {
      const res = await app.inject({ method: 'PUT', url: `${URL}/${path}`, payload: { value } });
      expect(res.statusCode, `${path}=${JSON.stringify(value)}`).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('chave do Saver em plano de outro produto → 400 VALIDATION_ERROR', async () => {
    for (const path of ['COPYSYNC_MAX/saver_groups', 'WARMER_MAX/saver_contacts', 'SAVER_MAX/warmer_numbers']) {
      const res = await app.inject({ method: 'PUT', url: `${URL}/${path}`, payload: { value: 5 } });
      expect(res.statusCode, path).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('sem login → 401; não super admin → 401; sem gravar', async () => {
    const spy = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute');
    auth.loggedIn = false;
    expect((await app.inject({ method: 'PUT', url: PUT_OK, payload: { value: true } })).statusCode).toBe(401);
    auth.loggedIn = true;
    auth.isSuperAdmin = false;
    expect((await app.inject({ method: 'PUT', url: PUT_OK, payload: { value: true } })).statusCode).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });

  it('chave fora da allowlist → 400 VALIDATION_ERROR (use case real, sem transação)', async () => {
    const res = await app.inject({ method: 'PUT', url: `${URL}/COPYSYNC_PRO/storefront_enabled`, payload: { value: true } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('plano de outro produto (chave de Afiliados em plano Saver) → 400 VALIDATION_ERROR', async () => {
    const res = await app.inject({ method: 'PUT', url: `${URL}/SAVER_MAX/offer_hunter_enabled`, payload: { value: true } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('plano inválido → 400 VALIDATION_ERROR', async () => {
    const res = await app.inject({ method: 'PUT', url: `${URL}/COPYSYNC_GOLD/marketplace_shein_enabled`, payload: { value: true } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('corpo sem boolean → 400; sem `value` → 400 sem chamar o use case', async () => {
    expect((await app.inject({ method: 'PUT', url: PUT_OK, payload: { value: 'yes' } })).statusCode).toBe(400);
    const spy = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute');
    expect((await app.inject({ method: 'PUT', url: PUT_OK, payload: {} })).statusCode).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('chave numérica: fora da faixa ou boolean → 400 VALIDATION_ERROR (use case real)', async () => {
    const url = `${URL}/COPYSYNC_PRO/offer_hunter_finds_per_day`;
    for (const value of [101, -1, true]) {
      const res = await app.inject({ method: 'PUT', url, payload: { value } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('número em chave booleana → 400 VALIDATION_ERROR', async () => {
    const res = await app.inject({ method: 'PUT', url: PUT_OK, payload: { value: 1 } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('chave numérica ok → 200 com o inteiro', async () => {
    const spy = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute').mockResolvedValue({
      planSlug: 'COPYSYNC_MAX', key: 'offer_hunter_finds_per_day', value: 20, tenantsUpdated: 2,
    });
    const res = await app.inject({ method: 'PUT', url: `${URL}/COPYSYNC_MAX/offer_hunter_finds_per_day`, payload: { value: 20 } });
    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ planSlug: 'COPYSYNC_MAX', key: 'offer_hunter_finds_per_day', value: 20, actorUserId: 'admin-1' });
    expect(res.json().data).toEqual({ planSlug: 'COPYSYNC_MAX', key: 'offer_hunter_finds_per_day', value: 20, tenantsUpdated: 2 });
  });

  it('ok → 200 e chama o use case com o super admin como autor', async () => {
    const spy = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute').mockResolvedValue({
      planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true, tenantsUpdated: 4,
    });
    const res = await app.inject({ method: 'PUT', url: PUT_OK, payload: { value: true } });
    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true, actorUserId: 'admin-1' });
    expect(res.json()).toEqual({ success: true, data: { planSlug: 'COPYSYNC_PRO', key: 'marketplace_shein_enabled', value: true, tenantsUpdated: 4 } });
  });
});

describe('PUT /admin/plan-entitlements/:key/audience', () => {
  const AUD = `${URL}/offer_hunter_enabled/audience`;

  it('não super admin → 401, sem gravar; não cai no PUT de plano', async () => {
    const spy = vi.spyOn(SetFeatureAudienceUseCase.prototype, 'execute');
    const plan = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute');
    auth.isSuperAdmin = false;
    expect((await app.inject({ method: 'PUT', url: AUD, payload: { superAdminOnly: false } })).statusCode).toBe(401);
    expect(spy).not.toHaveBeenCalled();
    expect(plan).not.toHaveBeenCalled();
  });

  it('chave sem audiência → 400 VALIDATION_ERROR (use case real, sem transação)', async () => {
    const res = await app.inject({ method: 'PUT', url: `${URL}/marketplace_shein_enabled/audience`, payload: { superAdminOnly: true } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('corpo sem boolean → 400', async () => {
    const spy = vi.spyOn(SetFeatureAudienceUseCase.prototype, 'execute');
    expect((await app.inject({ method: 'PUT', url: AUD, payload: { superAdminOnly: 'no' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: AUD, payload: { value: true } })).statusCode).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('ok → 200 com a flag e o super admin como autor', async () => {
    const spy = vi.spyOn(SetFeatureAudienceUseCase.prototype, 'execute').mockResolvedValue({ key: 'offer_hunter_enabled', superAdminOnly: false });
    const plan = vi.spyOn(SetPlanEntitlementUseCase.prototype, 'execute');
    const res = await app.inject({ method: 'PUT', url: AUD, payload: { superAdminOnly: false } });
    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ key: 'offer_hunter_enabled', superAdminOnly: false, actorUserId: 'admin-1' });
    expect(plan).not.toHaveBeenCalled();
    expect(res.json()).toEqual({ success: true, data: { key: 'offer_hunter_enabled', superAdminOnly: false } });
  });
  it('loja com audiência (Kabum) → 200 e chama o use case', async () => {
    const spy = vi.spyOn(SetFeatureAudienceUseCase.prototype, 'execute').mockResolvedValue({ key: 'marketplace_kabum_enabled', superAdminOnly: false });
    const res = await app.inject({ method: 'PUT', url: `${URL}/marketplace_kabum_enabled/audience`, payload: { superAdminOnly: false } });
    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ key: 'marketplace_kabum_enabled', superAdminOnly: false, actorUserId: 'admin-1' });
  });
  it('foto oficial e marca d\'água têm audiência → 200 e chamam o use case', async () => {
    for (const key of ['offer_clean_image_enabled', 'offer_watermark_enabled']) {
      const spy = vi.spyOn(SetFeatureAudienceUseCase.prototype, 'execute').mockResolvedValue({ key, superAdminOnly: false });
      const res = await app.inject({ method: 'PUT', url: `${URL}/${key}/audience`, payload: { superAdminOnly: false } });
      expect(res.statusCode).toBe(200);
      expect(spy).toHaveBeenCalledWith({ key, superAdminOnly: false, actorUserId: 'admin-1' });
    }
  });
});
