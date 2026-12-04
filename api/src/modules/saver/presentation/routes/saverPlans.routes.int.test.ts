import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { withProduct } from '../../../../app/productRoutes';
import { prisma } from '../../../../shared/database/prisma.client';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { FEATURE_AUDIENCE_SETTINGS_KEY } from '../../../tenants/infrastructure/repositories/PrismaFeatureAudienceRepository';
import { planEntitlementAdminRoutes } from '../../../tenants/presentation/routes/planEntitlementAdmin.routes';
import { saverRoutes } from './saver.routes';

/*
 * Vitrine do Saver no Postgres descartável: `GET /saver/plans` acompanha o preset que o super admin grava em
 * `/admin/plan-entitlements` (rota real). Só o JWT é falso; o gate de produto roda em `enforce`.
 */
const auth = vi.hoisted(() => ({ userId: '', isSuperAdmin: false }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => { request.user = { ...auth }; },
}));

const run = `svplans${Date.now()}`;
const PLANS = ['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX'];
const KEYS = ['saver_groups', 'saver_contacts', 'saver_group_scans_per_day', 'saver_auto_refresh_enabled', 'whatsapp_sessions'];
const presetWhere = { planSlug: { in: PLANS }, key: { in: KEYS } };
const users = { member: '', outsider: '', root: '' };
let app: FastifyInstance;
/** `bare`: sem o Saver. `owner`: Saver PRO ativo. */
let bare = '';
let owner = '';
let saved: { planSlug: string; key: string; value: Prisma.JsonValue | null }[] = [];

type Plan = { planSlug: string; groups: number | null; contacts: number | null; groupScansPerDay: number | null; autoRefreshEnabled: boolean; whatsappSessions: number | null };
const as = (who: keyof typeof users) => Object.assign(auth, { userId: users[who], isSuperAdmin: who === 'root' });
const call = async (method: 'GET' | 'PUT', url: string, payload?: object, tenantId?: string) => {
  const res = await app.inject({ method, url, payload, headers: tenantId ? { 'x-tenant-id': tenantId } : {} });
  const body = res.body ? res.json() : {};
  return { status: res.statusCode, data: body.data, error: body.error };
};
const plans = async (tenantId = bare) => (await call('GET', '/api/saver/plans', undefined, tenantId)).data.plans as Plan[];
const setPreset = async (path: string, value: unknown) => {
  as('root');
  const res = await call('PUT', `/api/admin/plan-entitlements/${path}`, { value });
  as('member');
  return res.status;
};
const setAudience = (superAdminOnly: boolean) => prisma.platformSetting.upsert({
  where: { key: FEATURE_AUDIENCE_SETTINGS_KEY }, create: { key: FEATURE_AUDIENCE_SETTINGS_KEY, value: { saver: superAdminOnly } }, update: { value: { saver: superAdminOnly } },
});
/** Por SQL para o JSON null explícito (ilimitado) voltar como estava. */
const restore = async () => {
  await prisma.planEntitlementPreset.deleteMany({ where: presetWhere });
  for (const p of saved) {
    await prisma.$executeRaw`INSERT INTO "plan_entitlement_presets" ("id", "planSlug", "key", "value") VALUES (${`${run}-${p.planSlug}-${p.key}`}, ${p.planSlug}, ${p.key}, ${JSON.stringify(p.value)}::jsonb)`;
  }
};

beforeAll(async () => {
  await prisma.platformSetting.deleteMany({ where: { key: FEATURE_AUDIENCE_SETTINGS_KEY } });
  saved = (await prisma.planEntitlementPreset.findMany({ where: presetWhere })).map(({ planSlug, key, value }) => ({ planSlug, key, value }));
  const mkUser = async (name: string, isSuperAdmin = false) =>
    (await prisma.user.create({ data: { email: `${run}-${name}@int.test`, name, passwordHash: 'x', isSuperAdmin } })).id;
  Object.assign(users, { member: await mkUser('member'), outsider: await mkUser('outsider'), root: await mkUser('root', true) });
  const mkTenant = async (name: string) => (await prisma.tenant.create({ data: { name: `${run} ${name}`, slug: `${run}-${name}` } })).id;
  [bare, owner] = [await mkTenant('bare'), await mkTenant('owner')];
  await prisma.userTenant.createMany({
    data: [{ userId: users.member, tenantId: bare, role: 'OPERATOR' }, { userId: users.member, tenantId: owner, role: 'ADMIN' }],
  });
  await prisma.tenantProduct.create({ data: { tenantId: owner, product: 'SAVER', status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN' } });
  app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(withProduct('SAVER', saverRoutes, { mode: 'enforce' }), { prefix: '/api/saver' });
  await app.register(planEntitlementAdminRoutes, { prefix: '/api/admin/plan-entitlements' });
  await app.ready();
});

beforeEach(async () => {
  as('member');
  await setAudience(false);
  // Presets do catálogo do código, para cada teste partir do mesmo ponto.
  await prisma.planEntitlementPreset.deleteMany({ where: presetWhere });
  await prisma.planEntitlementPreset.createMany({
    data: [
      { planSlug: 'SAVER_LITE', key: 'saver_groups', value: 10 }, { planSlug: 'SAVER_LITE', key: 'saver_contacts', value: 10_000 },
      { planSlug: 'SAVER_LITE', key: 'saver_group_scans_per_day', value: 20 }, { planSlug: 'SAVER_LITE', key: 'saver_auto_refresh_enabled', value: false },
      { planSlug: 'SAVER_LITE', key: 'whatsapp_sessions', value: 1 },
      { planSlug: 'SAVER_PRO', key: 'saver_groups', value: 50 }, { planSlug: 'SAVER_PRO', key: 'saver_contacts', value: 50_000 },
      { planSlug: 'SAVER_PRO', key: 'saver_group_scans_per_day', value: 100 }, { planSlug: 'SAVER_PRO', key: 'saver_auto_refresh_enabled', value: true },
      { planSlug: 'SAVER_PRO', key: 'whatsapp_sessions', value: 1 },
      { planSlug: 'SAVER_MAX', key: 'saver_group_scans_per_day', value: 500 }, { planSlug: 'SAVER_MAX', key: 'saver_auto_refresh_enabled', value: true },
      { planSlug: 'SAVER_MAX', key: 'whatsapp_sessions', value: 2 },
    ],
  });
  for (const key of ['saver_groups', 'saver_contacts']) {
    await prisma.$executeRaw`INSERT INTO "plan_entitlement_presets" ("id", "planSlug", "key", "value") VALUES (${`${run}-max-${key}`}, 'SAVER_MAX', ${key}, 'null'::jsonb)`;
  }
});

afterAll(async () => {
  await app.close();
  await restore();
  await prisma.platformSetting.deleteMany({ where: { key: FEATURE_AUDIENCE_SETTINGS_KEY } });
  await prisma.auditLog.deleteMany({ where: { userId: { in: Object.values(users) } } });
  await prisma.tenant.deleteMany({ where: { id: { in: [bare, owner] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
  await prisma.$disconnect();
});

describe('GET /saver/plans', () => {
  it('conta sem o Saver lê os limites gravados dos três planos, e as rotas do produto seguem fechadas', async () => {
    expect(await call('GET', '/api/saver/overview', undefined, bare)).toMatchObject({ status: 403, error: { code: 'PRODUCT_UNAVAILABLE' } });
    const res = await call('GET', '/api/saver/plans', undefined, bare);
    expect(res.status).toBe(200);
    expect(res.data).toEqual({
      plans: [
        { planSlug: 'SAVER_LITE', groups: 10, contacts: 10_000, groupScansPerDay: 20, autoRefreshEnabled: false, whatsappSessions: 1 },
        { planSlug: 'SAVER_PRO', groups: 50, contacts: 50_000, groupScansPerDay: 100, autoRefreshEnabled: true, whatsappSessions: 1 },
        { planSlug: 'SAVER_MAX', groups: null, contacts: null, groupScansPerDay: 500, autoRefreshEnabled: true, whatsappSessions: 2 },
      ],
    });
  });

  it('o super admin edita o preset e a vitrine acompanha: número novo, ilimitado e liga/desliga', async () => {
    expect(await setPreset('SAVER_LITE/saver_groups', 17)).toBe(200);
    expect(await setPreset('SAVER_PRO/saver_contacts', null)).toBe(200);
    expect(await setPreset('SAVER_MAX/saver_groups', 900)).toBe(200);
    expect(await setPreset('SAVER_LITE/saver_auto_refresh_enabled', true)).toBe(200);
    expect(await setPreset('SAVER_PRO/saver_group_scans_per_day', 0)).toBe(200);
    const [lite, pro, max] = await plans();
    expect(lite).toMatchObject({ groups: 17, contacts: 10_000, autoRefreshEnabled: true });
    expect(pro).toMatchObject({ groups: 50, contacts: null, groupScansPerDay: 0 });
    expect(max).toMatchObject({ groups: 900, contacts: null });
  });

  it('chave sem preset gravado = 0 e desligado; números de WhatsApp sem preset ficam sem valor', async () => {
    await prisma.planEntitlementPreset.deleteMany({ where: { planSlug: 'SAVER_PRO' } });
    expect((await plans())[1]).toEqual({ planSlug: 'SAVER_PRO', groups: 0, contacts: 0, groupScansPerDay: 0, autoRefreshEnabled: false, whatsappSessions: null });
  });

  it('o que a vitrine mostra é o que a conta recebe: o limite do preset chega à conta com o plano', async () => {
    expect(await setPreset('SAVER_PRO/saver_groups', 33)).toBe(200);
    expect((await plans(owner))[1]!.groups).toBe(33);
    expect((await call('GET', '/api/saver/overview', undefined, owner)).data.groups.limit).toBe(33);
  });

  it('audiência fechada: conta com o produto e super admin leem; conta sem o produto recebe 403 SAVER_UNAVAILABLE', async () => {
    await setAudience(true);
    expect(await call('GET', '/api/saver/plans', undefined, bare)).toMatchObject({ status: 403, error: { code: 'SAVER_UNAVAILABLE' } });
    expect((await plans(owner)).map((p) => p.planSlug)).toEqual(PLANS);
    as('root');
    expect((await call('GET', '/api/saver/plans', undefined, bare)).status).toBe(200);
  });

  it('quem não é membro da conta não lê, com a audiência aberta ou fechada', async () => {
    as('outsider');
    for (const closed of [false, true]) {
      await setAudience(closed);
      expect((await call('GET', '/api/saver/plans', undefined, owner)).status, `fechada=${closed}`).toBe(403);
      expect((await call('GET', '/api/saver/plans')).status, `fechada=${closed}`).toBe(403);
    }
  });
});
