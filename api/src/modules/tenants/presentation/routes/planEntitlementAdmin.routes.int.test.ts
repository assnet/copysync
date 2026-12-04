import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../../../shared/database/prisma.client';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { readSaverLimits } from '../../../saver/domain/services/saverLimits';
import { PrismaEntitlementReader } from '../../infrastructure/repositories/PrismaEntitlementReader';
import { planEntitlementAdminRoutes } from './planEntitlementAdmin.routes';

/* Rotas reais no Postgres descartável: preset, propagação por `tenant_products`, auditoria e leitura do Saver. Só o JWT é falso. */
const auth = vi.hoisted(() => ({ userId: '', isSuperAdmin: true }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => { request.user = { ...auth }; },
}));

const URL = '/admin/plan-entitlements';
const tag = `int-pe-${Date.now()}`;
const SAVER_KEYS = ['saver_groups', 'saver_contacts', 'saver_group_scans_per_day', 'saver_auto_refresh_enabled'];
const PLANS = ['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX', 'WARMER_LITE'];
const ids = { pro1: '', pro2: '', both: '', inactive: '', max: '', warmer: '' };
let app: FastifyInstance;
let saved: { planSlug: string; key: string; value: Prisma.JsonValue | null }[] = [];

const put = async (path: string, value: unknown) => {
  const res = await app.inject({ method: 'PUT', url: `${URL}/${path}`, payload: { value } });
  return { status: res.statusCode, body: res.json() };
};
const row = (tenantId: string, key: string) => prisma.tenantEntitlement.findUnique({ where: { tenantId_key: { tenantId, key } } });
const limits = async (tenantId: string) => readSaverLimits(await new PrismaEntitlementReader(prisma).readAll(tenantId));
const lastAudit = async () => (await prisma.auditLog.findFirst({ where: { userId: auth.userId }, orderBy: { createdAt: 'desc' } }))?.meta;

beforeAll(async () => {
  auth.userId = (await prisma.user.create({ data: { email: `${tag}@int.test`, name: 'Root', passwordHash: 'x', isSuperAdmin: true } })).id;
  const mk = async (n: string, planSlug: string | null = null) => (await prisma.tenant.create({ data: { name: n, slug: `${tag}-${n}`, planSlug } })).id;
  Object.assign(ids, {
    pro1: await mk('pro1'), pro2: await mk('pro2'), both: await mk('both', 'COPYSYNC_PRO'),
    inactive: await mk('inactive'), max: await mk('max'), warmer: await mk('warmer'),
  });
  const product = (tenantId: string, product: string, planSlug: string, status = 'ACTIVE') =>
    prisma.tenantProduct.create({ data: { tenantId, product, status, planSlug, source: 'ADMIN' } });
  await product(ids.pro1, 'SAVER', 'SAVER_PRO');
  await product(ids.pro2, 'SAVER', 'SAVER_PRO');
  await product(ids.both, 'SAVER', 'SAVER_PRO');
  await product(ids.inactive, 'SAVER', 'SAVER_PRO', 'INACTIVE');
  await product(ids.max, 'SAVER', 'SAVER_MAX');
  await product(ids.warmer, 'WARMER', 'WARMER_LITE');
  // pro1 e inactive já têm a chave; pro2 não (a propagação cria); both tem sessões pelo merge
  await prisma.tenantEntitlement.createMany({
    data: [
      { tenantId: ids.pro1, key: 'saver_groups', value: 50 },
      { tenantId: ids.inactive, key: 'saver_groups', value: 50 },
      { tenantId: ids.both, key: 'whatsapp_sessions', value: 3 },
      { tenantId: ids.warmer, key: 'warmer_numbers', value: 1 },
    ],
  });
  // Uso atual de pro1: 3 grupos salvos (reduzir o limite abaixo disso não pode apagar nenhum)
  await prisma.saverGroup.createMany({ data: [1, 2, 3].map((n) => ({ tenantId: ids.pro1, groupJid: `${tag}-${n}@g.us`, name: `G${n}` })) });
  const where = { planSlug: { in: PLANS }, key: { in: [...SAVER_KEYS, 'warmer_numbers'] } };
  saved = (await prisma.planEntitlementPreset.findMany({ where })).map(({ planSlug, key, value }) => ({ planSlug, key, value }));
  await prisma.planEntitlementPreset.deleteMany({ where });
  await prisma.planEntitlementPreset.create({ data: { planSlug: 'SAVER_PRO', key: 'saver_groups', value: 50 } });
  app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(planEntitlementAdminRoutes, { prefix: URL });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await prisma.planEntitlementPreset.deleteMany({ where: { planSlug: { in: PLANS }, key: { in: [...SAVER_KEYS, 'warmer_numbers'] } } });
  for (const p of saved) await prisma.planEntitlementPreset.create({ data: { planSlug: p.planSlug, key: p.key, value: p.value ?? (null as never) } }).catch(() => undefined);
  await prisma.auditLog.deleteMany({ where: { userId: auth.userId } });
  await prisma.tenant.deleteMany({ where: { id: { in: Object.values(ids) } } });
  await prisma.user.deleteMany({ where: { id: auth.userId } });
  await prisma.$disconnect();
});

describe('PUT/GET /admin/plan-entitlements com limites do Saver (Postgres)', () => {
  it('ilimitado: grava JSON null no preset, propaga só para contas ativas do plano e audita', async () => {
    const out = await put('SAVER_PRO/saver_groups', null);
    expect(out.status).toBe(200);
    expect(out.body.data).toEqual({ planSlug: 'SAVER_PRO', key: 'saver_groups', value: null, tenantsUpdated: 3 });
    const preset = await prisma.planEntitlementPreset.findUnique({ where: { planSlug_key: { planSlug: 'SAVER_PRO', key: 'saver_groups' } } });
    expect(preset).toMatchObject({ value: null });
    // linha existe com null (ilimitado), diferente de ausente (0)
    for (const id of [ids.pro1, ids.pro2, ids.both]) {
      expect(await row(id, 'saver_groups')).toMatchObject({ value: null });
      expect((await limits(id)).groups).toBeNull();
    }
    expect((await row(ids.inactive, 'saver_groups'))?.value).toBe(50);
    expect(await row(ids.max, 'saver_groups')).toBeNull();
    expect((await limits(ids.max)).groups).toBe(0);
    expect(await lastAudit()).toEqual({ planSlug: 'SAVER_PRO', key: 'saver_groups', value: null, tenantsUpdated: 3 });
  });

  it('GET separa ilimitado de sem preset e conta as contas de cada plano', async () => {
    const res = await app.inject({ method: 'GET', url: URL });
    expect(res.statusCode).toBe(200);
    const { entitlements, tenantCounts } = res.json().data;
    const groups = entitlements.find((r: { key: string }) => r.key === 'saver_groups');
    expect(groups.type).toEqual({ kind: 'integer', min: 0, max: 10_000, allowUnlimited: true });
    expect(groups.unlimitedPlans).toEqual(['SAVER_PRO']);
    expect(groups.plans).toMatchObject({ SAVER_LITE: null, SAVER_PRO: null, SAVER_MAX: null });
    expect(groups.editablePlans).toEqual(['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX']);
    expect(tenantCounts.SAVER_PRO).toBeGreaterThanOrEqual(3);
    expect(tenantCounts.SAVER_MAX).toBeGreaterThanOrEqual(1);
    expect(tenantCounts.COPYSYNC_PRO).toBeGreaterThanOrEqual(1);
    expect(tenantCounts.WARMER_LITE).toBeGreaterThanOrEqual(1);
  });

  it('voltar a número abaixo do uso atual: limite muda, nenhum grupo salvo é apagado', async () => {
    const out = await put('SAVER_PRO/saver_groups', 1);
    expect(out.status).toBe(200);
    expect((await limits(ids.pro1)).groups).toBe(1);
    expect((await limits(ids.pro2)).groups).toBe(1);
    expect(await prisma.saverGroup.count({ where: { tenantId: ids.pro1, removedAt: null } })).toBe(3);
    const res = await app.inject({ method: 'GET', url: URL });
    const groups = res.json().data.entitlements.find((r: { key: string }) => r.key === 'saver_groups');
    expect(groups.unlimitedPlans).toEqual([]);
    expect(groups.plans.SAVER_PRO).toBe(1);
  });

  it('contatos, leituras por dia e atualização diária propagam; chave compartilhada do merge fica intacta', async () => {
    expect((await put('SAVER_PRO/saver_contacts', 75_000)).status).toBe(200);
    expect((await put('SAVER_PRO/saver_group_scans_per_day', 120)).status).toBe(200);
    expect((await put('SAVER_PRO/saver_auto_refresh_enabled', true)).status).toBe(200);
    expect(await limits(ids.both)).toEqual({ groups: 1, groupScansPerDay: 120, contacts: 75_000, autoRefreshEnabled: true });
    expect((await row(ids.both, 'whatsapp_sessions'))?.value).toBe(3);
    expect(await limits(ids.inactive)).toMatchObject({ groups: 50, contacts: 0, groupScansPerDay: 0, autoRefreshEnabled: false });
  });

  it('recusas não gravam nada: null sem ilimitado, texto, fora da faixa, plano de outro produto', async () => {
    const before = await prisma.planEntitlementPreset.findMany({ where: { planSlug: { in: PLANS } }, orderBy: [{ planSlug: 'asc' }, { key: 'asc' }] });
    const audits = await prisma.auditLog.count({ where: { userId: auth.userId } });
    const cases: [string, unknown][] = [
      ['SAVER_PRO/saver_group_scans_per_day', null], ['SAVER_PRO/saver_group_scans_per_day', 501],
      ['SAVER_PRO/saver_auto_refresh_enabled', null], ['SAVER_PRO/saver_groups', ''], ['SAVER_PRO/saver_groups', '5'],
      ['SAVER_PRO/saver_contacts', 10_000_001], ['COPYSYNC_PRO/saver_groups', 5], ['WARMER_LITE/saver_groups', null],
      ['WARMER_LITE/warmer_numbers', 0], ['WARMER_LITE/warmer_numbers', null], ['SAVER_PRO/warmer_numbers', 3],
    ];
    for (const [path, value] of cases) {
      const out = await put(path, value);
      expect(out.status, `${path}=${JSON.stringify(value)}`).toBe(400);
      expect(out.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.planEntitlementPreset.findMany({ where: { planSlug: { in: PLANS } }, orderBy: [{ planSlug: 'asc' }, { key: 'asc' }] })).toEqual(before);
    expect(await prisma.auditLog.count({ where: { userId: auth.userId } })).toBe(audits);
  });

  it('vagas do Aquecedor: inteiro na faixa propaga para a conta ativa do plano', async () => {
    const out = await put('WARMER_LITE/warmer_numbers', 2);
    expect(out.status).toBe(200);
    expect(out.body.data.tenantsUpdated).toBeGreaterThanOrEqual(1);
    expect((await row(ids.warmer, 'warmer_numbers'))?.value).toBe(2);
    expect(await row(ids.pro1, 'warmer_numbers')).toBeNull();
  });
});
