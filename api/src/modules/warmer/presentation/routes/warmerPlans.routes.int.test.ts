import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { withProduct } from '../../../../app/productRoutes';
import { prisma } from '../../../../shared/database/prisma.client';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { FEATURE_AUDIENCE_SETTINGS_KEY } from '../../../tenants/infrastructure/repositories/PrismaFeatureAudienceRepository';
import { planEntitlementAdminRoutes } from '../../../tenants/presentation/routes/planEntitlementAdmin.routes';
import { warmerFixtures } from '../../infrastructure/repositories/warmerIntFixtures';
import { warmerRoutes } from './warmer.routes';

/*
 * Vitrine do Aquecedor no Postgres descartável: `GET /warmer/plans` acompanha o preset que o super admin grava em
 * `/admin/plan-entitlements` (rota real). Só o JWT é falso; o gate de produto roda em `enforce`.
 */
const auth = vi.hoisted(() => ({ userId: '', isSuperAdmin: false }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => { request.user = { ...auth }; },
}));

const fx = warmerFixtures('plans');
const PLANS = ['WARMER_LITE', 'WARMER_PRO', 'WARMER_MAX'];
const presetWhere = { planSlug: { in: PLANS }, key: 'warmer_numbers' };
const users = { member: '', outsider: '', root: '' };
let app: FastifyInstance;
/** `bare`: sem o Aquecedor. `owner`: plano PRO ativo e 2 números extras da conta. */
let bare = '';
let owner = '';
let saved: { planSlug: string; value: Prisma.JsonValue | null }[] = [];

const as = (who: keyof typeof users) => Object.assign(auth, { userId: users[who], isSuperAdmin: who === 'root' });
const call = async (method: 'GET' | 'PUT', url: string, payload?: object, tenantId?: string) => {
  const res = await app.inject({ method, url, payload, headers: tenantId ? { 'x-tenant-id': tenantId } : {} });
  const body = res.body ? res.json() : {};
  return { status: res.statusCode, data: body.data, error: body.error };
};
const numbers = async (tenantId = bare) =>
  ((await call('GET', '/warmer/plans', undefined, tenantId)).data.plans as { planSlug: string; numbers: number }[]).map((p) => p.numbers);
const setPreset = async (planSlug: string, value: unknown) => {
  as('root');
  const res = await call('PUT', `/admin/plan-entitlements/${planSlug}/warmer_numbers`, { value });
  as('member');
  return res.status;
};
const setAudience = (superAdminOnly: boolean) => prisma.platformSetting.upsert({
  where: { key: FEATURE_AUDIENCE_SETTINGS_KEY }, create: { key: FEATURE_AUDIENCE_SETTINGS_KEY, value: { warmer: superAdminOnly } }, update: { value: { warmer: superAdminOnly } },
});
const writePresets = async (rows: { planSlug: string; value: Prisma.JsonValue | null }[]) => {
  await prisma.planEntitlementPreset.deleteMany({ where: presetWhere });
  for (const p of rows) {
    await prisma.$executeRaw`INSERT INTO "plan_entitlement_presets" ("id", "planSlug", "key", "value") VALUES (${`${fx.run}-${p.planSlug}`}, ${p.planSlug}, 'warmer_numbers', ${JSON.stringify(p.value)}::jsonb)`;
  }
};

beforeAll(async () => {
  await prisma.platformSetting.deleteMany({ where: { key: FEATURE_AUDIENCE_SETTINGS_KEY } });
  saved = (await prisma.planEntitlementPreset.findMany({ where: presetWhere })).map(({ planSlug, value }) => ({ planSlug, value }));
  const mkUser = async (name: string, isSuperAdmin = false) =>
    (await prisma.user.create({ data: { email: `${fx.run}-${name}@int.test`, name, passwordHash: 'x', isSuperAdmin } })).id;
  Object.assign(users, { member: await mkUser('member'), outsider: await mkUser('outsider'), root: await mkUser('root', true) });
  [bare, owner] = [await fx.tenant(), await fx.tenant()];
  await prisma.userTenant.createMany({
    data: [{ userId: users.member, tenantId: bare, role: 'OPERATOR' }, { userId: users.member, tenantId: owner, role: 'ADMIN' }],
  });
  await prisma.tenantProduct.create({ data: { tenantId: owner, product: 'WARMER', status: 'ACTIVE', planSlug: 'WARMER_PRO', source: 'ADMIN' } });
  await prisma.tenantEntitlement.createMany({
    data: [{ tenantId: owner, key: 'warmer_numbers', value: 5 }, { tenantId: owner, key: 'warmer_extra_numbers', value: 2 }],
  });
  app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(withProduct('WARMER', warmerRoutes, { mode: 'enforce' }), { prefix: '/warmer' });
  await app.register(planEntitlementAdminRoutes, { prefix: '/admin/plan-entitlements' });
  await app.ready();
});

beforeEach(async () => {
  as('member');
  await setAudience(false);
  await writePresets([{ planSlug: 'WARMER_LITE', value: 1 }, { planSlug: 'WARMER_PRO', value: 5 }, { planSlug: 'WARMER_MAX', value: 15 }]);
});

afterAll(async () => {
  await app.close();
  await writePresets(saved);
  await prisma.platformSetting.deleteMany({ where: { key: FEATURE_AUDIENCE_SETTINGS_KEY } });
  await prisma.auditLog.deleteMany({ where: { userId: { in: Object.values(users) } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
  await fx.cleanup();
  await prisma.$disconnect();
});

describe('GET /warmer/plans', () => {
  it('conta sem o Aquecedor lê o limite gravado dos três planos, e as rotas do produto seguem fechadas', async () => {
    expect(await call('GET', '/warmer/overview', undefined, bare)).toMatchObject({ status: 403, error: { code: 'PRODUCT_UNAVAILABLE' } });
    const res = await call('GET', '/warmer/plans', undefined, bare);
    expect(res.status).toBe(200);
    expect(res.data).toEqual({
      plans: [{ planSlug: 'WARMER_LITE', numbers: 1 }, { planSlug: 'WARMER_PRO', numbers: 5 }, { planSlug: 'WARMER_MAX', numbers: 15 }],
    });
  });

  it('o super admin edita o preset e a vitrine acompanha; a conta com o plano recebe o mesmo número, mais os extras dela', async () => {
    expect(await setPreset('WARMER_PRO', 8)).toBe(200);
    expect(await setPreset('WARMER_MAX', 40)).toBe(200);
    expect(await numbers()).toEqual([1, 8, 40]);
    // O extra é da conta: entra nas vagas dela, nunca no limite do plano da vitrine.
    expect(await numbers(owner)).toEqual([1, 8, 40]);
    expect((await call('GET', '/warmer/overview', undefined, owner)).data.slots.limit).toBe(10);
  });

  it('plano sem preset gravado, ou com valor nulo, = 0 (nunca ilimitado)', async () => {
    await writePresets([{ planSlug: 'WARMER_LITE', value: 3 }, { planSlug: 'WARMER_MAX', value: null }]);
    expect(await numbers()).toEqual([3, 0, 0]);
  });

  it('audiência fechada: conta com o produto e super admin leem; conta sem o produto recebe 404', async () => {
    await setAudience(true);
    expect(await call('GET', '/warmer/plans', undefined, bare)).toMatchObject({ status: 404, error: { code: 'WARMER_UNAVAILABLE' } });
    expect(await numbers(owner)).toEqual([1, 5, 15]);
    as('root');
    expect((await call('GET', '/warmer/plans', undefined, bare)).status).toBe(200);
  });

  it('quem não é membro da conta não lê, com a audiência aberta', async () => {
    as('outsider');
    expect((await call('GET', '/warmer/plans', undefined, owner)).status).toBe(404);
    expect((await call('GET', '/warmer/plans')).status).toBe(404);
  });
});
