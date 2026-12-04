import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { withProduct } from '../../../../app/productRoutes';
import { prisma } from '../../../../shared/database/prisma.client';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { FEATURE_AUDIENCE_SETTINGS_KEY } from '../../../tenants/infrastructure/repositories/PrismaFeatureAudienceRepository';
import { tenantProductAdminRoutes } from '../../../tenants/presentation/routes/tenantProductAdmin.routes';
import { DEFAULT_SAVER_ENGINE_SETTINGS } from '../../domain/services/saverEngineSettings';
import { SAVER_ENGINE_SETTINGS_KEY } from '../../infrastructure/repositories/PrismaSaverEngineSettingsRepository';
import { saverRoutes } from './saver.routes';
import { saverAdminRoutes } from './saverAdmin.routes';

/*
 * Painel do super admin do Saver e audiência por produto no Postgres descartável: rotas, hooks, use cases e SQL reais.
 * Só o JWT é falso. As contagens da visão geral são da plataforma inteira, por isso comparadas com a leitura de antes.
 */
const auth = vi.hoisted(() => ({ userId: '', isSuperAdmin: false }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => { request.user = { ...auth }; },
}));

const run = `svadm${Date.now()}`;
const SETTINGS_KEYS = [FEATURE_AUDIENCE_SETTINGS_KEY, SAVER_ENGINE_SETTINGS_KEY];
const users = { root: '', admin: '', outsider: '' };
const tenantIds: string[] = [];
const contactIds: string[] = [];
let app: FastifyInstance;
/**
 * `a`: Saver PRO ativo liberado à mão. `b`: LITE inativo por cobrança. `bare`: sem Saver e suspensa. `plain`: ativa e
 * sem Saver. `grant`: recebe o produto no teste.
 */
let a = '';
let b = '';
let bare = '';
let grant = '';
let plain = '';
let before: Overview;

interface Overview {
  engine: { workerEnabled: boolean; extractionPaused: boolean; queueRunning: boolean };
  accounts: { total: number; active: number; inactive: number; byPlan: { planSlug: string | null; active: number; inactive: number }[]; bySource: { source: string; active: number; inactive: number }[] };
  groups: { active: number; removed: number };
  contacts: { total: number };
  queue: { ready: number; waiting: number; running: number; failedLast24h: number };
  pausedSessions: { total: number; byReason: { reason: string; count: number }[]; nextResumeAt: string | null };
  extractionsByDay: { day: string; total: number; byStatus: Record<string, number> }[];
  exportsByDay: { day: string; tenant: number; platform: number }[];
}

const as = (who: keyof typeof users) => Object.assign(auth, { userId: users[who], isSuperAdmin: who === 'root' });
const call = async (method: 'GET' | 'PUT', url: string, payload?: object, tenantId?: string) => {
  const res = await app.inject({ method, url, payload, headers: tenantId ? { 'x-tenant-id': tenantId } : {} });
  const body = res.body ? res.json() : {};
  return { status: res.statusCode, data: body.data, error: body.error, raw: res.body };
};
const admin = (method: 'GET' | 'PUT', path: string, payload?: object) => call(method, `/api/admin/saver${path}`, payload);
const setAudience = (superAdminOnly: boolean) => prisma.platformSetting.upsert({
  where: { key: FEATURE_AUDIENCE_SETTINGS_KEY }, create: { key: FEATURE_AUDIENCE_SETTINGS_KEY, value: { saver: superAdminOnly } }, update: { value: { saver: superAdminOnly } },
});

async function mkTenant(name: string, data: { status?: 'ACTIVE' | 'SUSPENDED'; planSlug?: string } = {}) {
  const t = await prisma.tenant.create({ data: { name: `${run} ${name}`, slug: `${run}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, ...data } });
  tenantIds.push(t.id);
  return t.id;
}

beforeAll(async () => {
  await prisma.platformSetting.deleteMany({ where: { key: { in: SETTINGS_KEYS } } });
  const mkUser = async (name: string, isSuperAdmin = false) =>
    (await prisma.user.create({ data: { email: `${run}-${name}@int.test`, name, passwordHash: 'x', isSuperAdmin } })).id;
  Object.assign(users, { root: await mkUser('root', true), admin: await mkUser('admin'), outsider: await mkUser('outsider') });

  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.addSchema({ $id: 'ErrorResponse', type: 'object', properties: { success: { type: 'boolean' }, error: { type: 'object', additionalProperties: true } } });
  await app.register(withProduct('SAVER', saverRoutes), { prefix: '/api/saver' });
  await app.register(saverAdminRoutes, { prefix: '/api/admin/saver' });
  await app.register(tenantProductAdminRoutes, { prefix: '/api/admin/tenants' });
  await app.ready();

  as('root');
  before = (await admin('GET', '/overview')).data;

  [a, b, bare, grant, plain] = [
    await mkTenant('Alfa'), await mkTenant('Beta'), await mkTenant('Gama 100%_x', { status: 'SUSPENDED', planSlug: 'COPYSYNC_PRO' }),
    await mkTenant('Delta'), await mkTenant('Epsilon'),
  ];
  await prisma.userTenant.createMany({
    data: [{ userId: users.admin, tenantId: a, role: 'ADMIN' }, { userId: users.admin, tenantId: plain, role: 'ADMIN' }],
  });
  await prisma.tenantProduct.createMany({
    data: [
      { tenantId: a, product: 'SAVER', status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN' },
      { tenantId: b, product: 'SAVER', status: 'INACTIVE', planSlug: 'SAVER_LITE', source: 'BILLING', inactiveSince: new Date() },
      // Produto de outro módulo nunca conta como Saver.
      { tenantId: bare, product: 'WARMER', status: 'ACTIVE', planSlug: 'WARMER_LITE', source: 'ADMIN' },
    ],
  });
  await prisma.tenantEntitlement.createMany({
    data: [
      { tenantId: a, key: 'saver_groups', value: 50 },
      { tenantId: a, key: 'saver_group_scans_per_day', value: 100 },
      { tenantId: a, key: 'saver_auto_refresh_enabled', value: true },
      { tenantId: a, key: 'whatsapp_sessions', value: 1 },
    ],
  });
  // `saver_contacts` ilimitado = JSON null explícito (linha presente).
  await prisma.$executeRaw`INSERT INTO "tenant_entitlements" ("id", "tenantId", "key", "value") VALUES (${`${run}-ent`}, ${a}, 'saver_contacts', 'null'::jsonb)`;

  const now = new Date();
  const mkSession = (data: object) => prisma.session.create({ data: { tenantId: a, name: 's', ...data } });
  const s1 = await mkSession({ status: 'CONNECTED' });
  const s2 = await mkSession({});
  await mkSession({ engine: 'telegram', status: 'CONNECTED' });
  await mkSession({ status: 'CONNECTED', deletedAt: now });
  await mkSession({ status: 'CONNECTED', ingestionMode: 'WARMER' });

  const mkGroup = (jid: string, removedAt: Date | null = null) =>
    prisma.saverGroup.create({ data: { tenantId: a, sessionId: s1.id, groupJid: `${run}-${jid}@g.us`, name: jid, removedAt } });
  const [g1, g2, gRemoved] = [await mkGroup('g1'), await mkGroup('g2'), await mkGroup('g3', now)];
  for (let i = 0; i < 3; i += 1) {
    const c = await prisma.saverContact.create({ data: { phone: `55119${run.slice(-8)}${i}`, name: 'Pessoa', firstSeenAt: now, lastSeenAt: now } });
    contactIds.push(c.id);
  }
  const link = (groupId: string, contactId: string) => ({ tenantId: a, groupId, contactId, firstExtractedAt: now, lastExtractedAt: now });
  await prisma.saverGroupMembership.createMany({
    // c0 em dois grupos ativos conta uma vez; c2 só em grupo removido não conta.
    data: [link(g1.id, contactIds[0]!), link(g2.id, contactIds[0]!), link(g1.id, contactIds[1]!), link(gRemoved.id, contactIds[2]!)],
  });

  const extraction = await prisma.saverExtraction.create({
    data: { tenantId: a, sessionId: s1.id, trigger: 'MANUAL', status: 'PARTIAL', totalGroups: 2, doneGroups: 1, failedGroups: 1, membersFound: 2, newContacts: 2, finishedAt: now },
  });
  await prisma.saverExtraction.create({ data: { tenantId: a, sessionId: s1.id, trigger: 'MANUAL', status: 'RUNNING', totalGroups: 3 } });
  // Fora da janela de 14 dias.
  await prisma.saverExtraction.create({ data: { tenantId: a, trigger: 'MANUAL', status: 'DONE', createdAt: new Date(now.getTime() - 20 * 86_400_000) } });
  const item = (groupId: string, status: string, extra: object = {}) =>
    ({ extractionId: extraction.id, tenantId: a, sessionId: s1.id, groupId, status, ...extra });
  await prisma.saverExtractionItem.createMany({
    data: [
      item(g1.id, 'DONE', { finishedAt: now }),
      item(g2.id, 'FAILED', { finishedAt: now, errorCode: 'NOT_FOUND' }),
      item(g1.id, 'QUEUED', { nextAttemptAt: new Date(now.getTime() - 1_000) }),
      item(g2.id, 'QUEUED', { nextAttemptAt: new Date(now.getTime() + 600_000) }),
      item(gRemoved.id, 'RUNNING', { lockedUntil: new Date(now.getTime() + 60_000) }),
      item(gRemoved.id, 'CANCELLED', { finishedAt: now }),
      item(gRemoved.id, 'FAILED', { finishedAt: new Date(now.getTime() - 2 * 86_400_000), createdAt: new Date(now.getTime() - 2 * 86_400_000) }),
    ],
  });
  await prisma.saverSessionState.createMany({
    data: [
      { sessionId: s1.id, tenantId: a, nextScanAt: now, pausedUntil: new Date(now.getTime() + 600_000), pauseReason: 'ENGINE_RATE_LIMITED' },
      { sessionId: s2.id, tenantId: a, nextScanAt: now, pausedUntil: new Date(now.getTime() - 1_000), pauseReason: 'ENGINE_RATE_LIMITED' },
    ],
  });
  await prisma.auditLog.createMany({
    data: [
      { tenantId: a, userId: users.admin, action: 'SAVER_EXPORTED', meta: { format: 'CSV' } },
      { tenantId: a, userId: users.admin, action: 'SAVER_EXPORTED', meta: { format: 'VCARD' } },
      { userId: users.root, action: 'SAVER_PLATFORM_EXPORTED', meta: {} },
      { userId: users.root, action: 'SAVER_PLATFORM_VIEWED', meta: {} },
    ],
  });
});

afterAll(async () => {
  await app.close();
  await prisma.auditLog.deleteMany({ where: { OR: [{ tenantId: { in: tenantIds } }, { userId: { in: Object.values(users) } }] } });
  await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  await prisma.saverContact.deleteMany({ where: { id: { in: contactIds } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
  await prisma.platformSetting.deleteMany({ where: { key: { in: SETTINGS_KEYS } } });
  await prisma.$disconnect();
});

describe('GET /admin/saver/overview', () => {
  it('conta o que entrou na plataforma: contas, grupos, contatos, fila, pausas, extrações e exportações', async () => {
    as('root');
    const { status, data } = await admin('GET', '/overview');
    const now: Overview = data;
    expect(status).toBe(200);
    expect(now.engine).toEqual({ workerEnabled: false, extractionPaused: false, queueRunning: false });
    expect(now.accounts.total - before.accounts.total).toBe(2);
    expect(now.accounts.active - before.accounts.active).toBe(1);
    expect(now.accounts.inactive - before.accounts.inactive).toBe(1);
    const plan = (o: Overview, slug: string) => o.accounts.byPlan.find((p) => p.planSlug === slug) ?? { active: 0, inactive: 0 };
    expect(plan(now, 'SAVER_PRO').active - plan(before, 'SAVER_PRO').active).toBe(1);
    expect(plan(now, 'SAVER_LITE').inactive - plan(before, 'SAVER_LITE').inactive).toBe(1);
    const source = (o: Overview, s: string) => o.accounts.bySource.find((p) => p.source === s) ?? { active: 0, inactive: 0 };
    expect(source(now, 'ADMIN').active - source(before, 'ADMIN').active).toBe(1);
    expect(source(now, 'BILLING').inactive - source(before, 'BILLING').inactive).toBe(1);

    expect(now.groups.active - before.groups.active).toBe(2);
    expect(now.groups.removed - before.groups.removed).toBe(1);
    expect(now.contacts.total - before.contacts.total).toBe(3);
    expect(now.queue.ready - before.queue.ready).toBe(1);
    expect(now.queue.waiting - before.queue.waiting).toBe(1);
    expect(now.queue.running - before.queue.running).toBe(1);
    // A falha de dois dias atrás fica fora das 24 h.
    expect(now.queue.failedLast24h - before.queue.failedLast24h).toBe(1);
    // Pausa vencida não conta.
    expect(now.pausedSessions.total - before.pausedSessions.total).toBe(1);
    expect(now.pausedSessions.byReason.find((r) => r.reason === 'ENGINE_RATE_LIMITED')!.count).toBeGreaterThanOrEqual(1);
    expect(now.pausedSessions.nextResumeAt).toEqual(expect.any(String));

    expect(now.extractionsByDay).toHaveLength(14);
    expect(now.exportsByDay).toHaveLength(14);
    const total = (o: Overview) => o.extractionsByDay.reduce((sum, d) => sum + d.total, 0);
    // A extração de 20 dias atrás não entra.
    expect(total(now) - total(before)).toBe(2);
    const today = now.extractionsByDay[13]!;
    const todayBefore = before.extractionsByDay[13]!;
    expect(today.byStatus.PARTIAL! - todayBefore.byStatus.PARTIAL!).toBe(1);
    expect(today.byStatus.RUNNING! - todayBefore.byStatus.RUNNING!).toBe(1);
    expect(now.exportsByDay[13]!.tenant - before.exportsByDay[13]!.tenant).toBe(2);
    expect(now.exportsByDay[13]!.platform - before.exportsByDay[13]!.platform).toBe(1);
  });

  it('não devolve contato e não é para ADMIN de conta', async () => {
    as('root');
    expect((await admin('GET', '/overview')).raw).not.toMatch(/"(phone|lid|name)"/);
    as('admin');
    for (const path of ['/overview', '/accounts', `/accounts/${a}`, '/tenants/search?search=alfa', '/settings']) {
      expect((await admin('GET', path)).status, path).toBe(403);
    }
    expect((await admin('PUT', '/settings', { settings: DEFAULT_SAVER_ENGINE_SETTINGS, expectedUpdatedAt: null })).status).toBe(403);
  });
});

describe('GET /admin/saver/accounts', () => {
  it('lista as contas com o produto: plano, situação, origem, uso × limite, sessões e última extração', async () => {
    as('root');
    const { status, data } = await admin('GET', `/accounts?search=${run}`);
    expect(status).toBe(200);
    expect(data.nextCursor).toBeNull();
    // `bare` (só Aquecedor) e `grant` (sem produto) ficam fora.
    expect(data.items.map((i: { name: string }) => i.name)).toEqual([`${run} Alfa`, `${run} Beta`]);
    expect(data.items[0]).toMatchObject({
      tenantId: a,
      slug: `${run}-alfa`,
      tenantStatus: 'ACTIVE',
      product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN', expiresAt: null, inactiveSince: null },
      usage: {
        groups: { used: 2, limit: 50 },
        // A lista nunca conta contatos (leitura que cresce com a conta): só o detalhe.
        contacts: { used: null, limit: null },
        // CANCELLED não conta; a falha de dois dias atrás está fora das 24 h.
        scansLast24h: { used: 5, limit: 100 },
      },
      autoRefreshEnabled: true,
      // Telegram, excluída e só de aquecimento ficam fora.
      sessions: { total: 2, connected: 1 },
    });
    expect(data.items[0].lastExtractionAt).toEqual(expect.any(String));
    expect(data.items[1]).toMatchObject({
      tenantId: b,
      product: { status: 'INACTIVE', planSlug: 'SAVER_LITE', source: 'BILLING' },
      usage: { groups: { used: 0, limit: 0 }, contacts: { used: null, limit: 0 }, scansLast24h: { used: 0, limit: 0 } },
      autoRefreshEnabled: false,
      sessions: { total: 0, connected: 0 },
      lastExtractionAt: null,
    });
    expect(data.items[1].product.inactiveSince).toEqual(expect.any(String));
  });

  it('filtra por plano, situação e busca (curingas da busca são texto)', async () => {
    as('root');
    const names = async (query: string) => (await admin('GET', `/accounts?${query}`)).data.items.map((i: { name: string }) => i.name);
    expect(await names(`search=${run}&plan=SAVER_LITE`)).toEqual([`${run} Beta`]);
    expect(await names(`search=${run}&status=ACTIVE`)).toEqual([`${run} Alfa`]);
    expect(await names(`search=${run}&status=INACTIVE&plan=SAVER_PRO`)).toEqual([]);
    expect(await names(`search=${run.toUpperCase()}-ALFA`)).toEqual([`${run} Alfa`]);
    expect(await names(`search=${encodeURIComponent(`${run} %`)}`)).toEqual([]);
  });

  it('pagina por cursor assinado, sem repetir nem pular; cursor de outro filtro ou adulterado = 400', async () => {
    const extra = await Promise.all(Array.from({ length: 27 }, (_, i) => mkTenant(`Pag ${String(i).padStart(2, '0')}`)));
    await prisma.tenantProduct.createMany({
      data: extra.map((tenantId) => ({ tenantId, product: 'SAVER', status: 'ACTIVE', planSlug: 'SAVER_MAX', source: 'BILLING' })),
    });
    as('root');
    const first = await admin('GET', `/accounts?search=${run}&plan=SAVER_MAX`);
    expect(first.data.items).toHaveLength(25);
    expect(first.data.nextCursor).toEqual(expect.any(String));
    const second = await admin('GET', `/accounts?search=${run}&plan=SAVER_MAX&cursor=${encodeURIComponent(first.data.nextCursor)}`);
    expect(second.data.items).toHaveLength(2);
    expect(second.data.nextCursor).toBeNull();
    const names = [...first.data.items, ...second.data.items].map((i: { name: string }) => i.name);
    expect(names).toEqual(Array.from({ length: 27 }, (_, i) => `${run} Pag ${String(i).padStart(2, '0')}`));

    const other = await admin('GET', `/accounts?search=${run}&cursor=${encodeURIComponent(first.data.nextCursor)}`);
    expect(other.status).toBe(400);
    expect(other.error).toMatchObject({ code: 'SAVER_CURSOR_INVALID' });
    expect((await admin('GET', `/accounts?search=${run}&plan=SAVER_MAX&cursor=${encodeURIComponent(`${first.data.nextCursor}x`)}`)).status).toBe(400);
    expect((await admin('GET', '/accounts?cursor=lixo')).status).toBe(400);
  });
});

describe('GET /admin/saver/accounts/:tenantId', () => {
  it('conta com o produto: uso, fila da conta, pausas e últimas extrações', async () => {
    as('root');
    const { status, data } = await admin('GET', `/accounts/${a}`);
    expect(status).toBe(200);
    expect(data).toMatchObject({
      tenantId: a,
      tenantStatus: 'ACTIVE',
      affiliatePlanSlug: null,
      product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN' },
      usage: { groups: { used: 2, limit: 50 }, contacts: { used: 2, limit: null } },
      contactsUnavailable: false,
      queue: { pending: 3, failedLast24h: 1 },
      pausedSessions: 1,
    });
    expect(data.recentExtractions).toHaveLength(3);
    expect(data.recentExtractions.map((e: { status: string }) => e.status).sort()).toEqual(['DONE', 'PARTIAL', 'RUNNING']);
    expect(data.recentExtractions.find((e: { status: string }) => e.status === 'PARTIAL')).toMatchObject({ trigger: 'MANUAL', totalGroups: 2, doneGroups: 1, failedGroups: 1, membersFound: 2, newContacts: 2 });
  });

  it('conta suspensa e sem o produto: situação, plano de Afiliados, produto nulo e limites zerados', async () => {
    as('root');
    const { status, data, raw } = await admin('GET', `/accounts/${bare}`);
    expect(status).toBe(200);
    expect(data).toMatchObject({
      tenantStatus: 'SUSPENDED',
      affiliatePlanSlug: 'COPYSYNC_PRO',
      product: null,
      usage: { groups: { used: 0, limit: 0 }, contacts: { used: 0, limit: 0 }, scansLast24h: { used: 0, limit: 0 } },
      recentExtractions: [],
    });
    expect(raw).not.toMatch(/"(phone|lid)"/);
  });

  it('conta inexistente = 404', async () => {
    as('root');
    expect((await admin('GET', '/accounts/nao-existe')).status).toBe(404);
  });
});

describe('liberar conta', () => {
  it('busca qualquer conta pelo nome ou slug, com a situação do Saver nela', async () => {
    as('root');
    const { data } = await admin('GET', `/tenants/search?search=${run}%20`);
    const byId = new Map<string, Record<string, unknown>>(data.items.map((i: { id: string }) => [i.id, i]));
    expect(byId.get(a)).toEqual({ id: a, name: `${run} Alfa`, slug: `${run}-alfa`, status: 'ACTIVE', productActive: true, planSlug: 'SAVER_PRO' });
    expect(byId.get(b)).toMatchObject({ productActive: false, planSlug: 'SAVER_LITE' });
    // O Aquecedor ativo da conta não vale como Saver.
    expect(byId.get(bare)).toMatchObject({ status: 'SUSPENDED', productActive: false, planSlug: null });
    expect(data.items.length).toBeLessThanOrEqual(20);
    expect((await admin('GET', `/tenants/search?search=${encodeURIComponent(`${run} gama 100%_`)}`)).data.items).toHaveLength(1);

    const short = await admin('GET', '/tenants/search?search=%20a%20');
    expect(short.status).toBe(400);
    expect(short.error.meta).toMatchObject({ field: 'search' });
  });

  it('a concessão pela rota genérica faz a conta aparecer com plano, origem ADMIN e limites do plano', async () => {
    as('root');
    expect((await admin('GET', `/accounts/${grant}`)).data.product).toBeNull();
    const put = await call('PUT', `/api/admin/tenants/${grant}/products/SAVER`, { status: 'ACTIVE', planSlug: 'SAVER_LITE' });
    expect(put.status).toBe(200);
    const { data } = await admin('GET', `/accounts/${grant}`);
    expect(data.product).toMatchObject({ status: 'ACTIVE', planSlug: 'SAVER_LITE', source: 'ADMIN' });
    expect(data.usage).toMatchObject({ groups: { used: 0, limit: 10 }, contacts: { used: 0, limit: 10_000 }, scansLast24h: { used: 0, limit: 20 } });
    const list = await admin('GET', `/accounts?search=${run}-delta`);
    expect(list.data.items.map((i: { tenantId: string }) => i.tenantId)).toEqual([grant]);
  });

  it('o detalhe traz os limites de cada plano pelo preset gravado, e acompanha a edição do preset', async () => {
    as('root');
    const where = { planSlug_key: { planSlug: 'SAVER_LITE', key: 'saver_groups' } };
    const original = await prisma.planEntitlementPreset.findUniqueOrThrow({ where });
    const limits = async () => (await admin('GET', `/accounts/${plain}`)).data.planLimits as { planSlug: string; groups: number | null; contacts: number | null }[];
    const first = await limits();
    expect(first.map((p) => p.planSlug)).toEqual(['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX']);
    expect(first[0]).toMatchObject({ groups: original.value, groupScansPerDay: expect.any(Number), autoRefreshEnabled: false });
    expect(first[2]).toMatchObject({ groups: null, contacts: null });
    await prisma.planEntitlementPreset.update({ where, data: { value: 17 } });
    try {
      expect((await limits())[0]!.groups).toBe(17);
    } finally {
      await prisma.planEntitlementPreset.update({ where, data: { value: original.value ?? 10 } });
    }
  });
});

describe('audiência do Saver com "Só super admin" ligado', () => {
  const access = async (tenantId?: string) => (await call('GET', '/api/saver/access', undefined, tenantId)).data;

  it('membro de conta com o produto ativo vê o item e usa o módulo', async () => {
    await setAudience(true);
    as('admin');
    expect(await access(a)).toEqual({ visible: true });
    const overview = await call('GET', '/api/saver/overview', undefined, a);
    expect(overview.status).toBe(200);
    expect(overview.data).toMatchObject({ pilot: false, groups: { used: 2, limit: 50 }, contacts: { used: 2, limit: null } });
    expect((await call('GET', '/api/saver/groups', undefined, a)).status).toBe(200);
  });

  it('conta sem o produto continua fora: item escondido e 403 PRODUCT_UNAVAILABLE', async () => {
    await setAudience(true);
    as('admin');
    expect(await access(plain)).toEqual({ visible: false });
    const res = await call('GET', '/api/saver/overview', undefined, plain);
    expect(res.status).toBe(403);
    expect(res.error).toMatchObject({ code: 'PRODUCT_UNAVAILABLE' });
  });

  it('quem não é membro da conta liberada não vê nem entra', async () => {
    await setAudience(true);
    as('outsider');
    expect(await access(a)).toEqual({ visible: false });
    expect(await access()).toEqual({ visible: false });
    expect((await call('GET', '/api/saver/overview', undefined, a)).status).toBe(403);
  });

  it('produto inativo ou conta suspensa não entram, mesmo sendo membro', async () => {
    await setAudience(true);
    await prisma.userTenant.create({ data: { userId: users.admin, tenantId: b, role: 'ADMIN' } });
    as('admin');
    expect(await access(b)).toEqual({ visible: false });
    expect((await call('GET', '/api/saver/overview', undefined, b)).error).toMatchObject({ code: 'PRODUCT_UNAVAILABLE' });
    await prisma.tenant.update({ where: { id: a }, data: { status: 'SUSPENDED' } });
    try {
      expect(await access(a)).toEqual({ visible: false });
      expect((await call('GET', '/api/saver/overview', undefined, a)).status).toBe(403);
    } finally {
      await prisma.tenant.update({ where: { id: a }, data: { status: 'ACTIVE' } });
    }
  });

  it('super admin segue pilotando em conta sem o produto', async () => {
    await setAudience(true);
    as('root');
    expect(await access(plain)).toEqual({ visible: true });
    const overview = await call('GET', '/api/saver/overview', undefined, plain);
    expect(overview.status).toBe(200);
    expect(overview.data.pilot).toBe(true);
  });

  it('com a audiência aberta nada muda: item para todo membro, cadeado pelo produto', async () => {
    await setAudience(false);
    as('admin');
    expect(await access(plain)).toEqual({ visible: true });
    expect((await call('GET', '/api/saver/overview', undefined, plain)).error).toMatchObject({ code: 'PRODUCT_UNAVAILABLE' });
    expect((await call('GET', '/api/saver/overview', undefined, a)).status).toBe(200);
  });
});

describe('configuração do motor', () => {
  const custom = { ...DEFAULT_SAVER_ENGINE_SETTINGS, scanGapSeconds: [4, 9], pauseMinutes: 30, extractionPaused: true };

  it('nunca gravada: padrões, faixas e updatedAt nulo', async () => {
    as('root');
    const { status, data } = await admin('GET', '/settings');
    expect(status).toBe(200);
    expect(data).toMatchObject({ settings: { ...DEFAULT_SAVER_ENGINE_SETTINGS }, defaults: { ...DEFAULT_SAVER_ENGINE_SETTINGS }, updatedAt: null, updatedById: null });
    expect(data.ranges.pauseMinutes).toEqual({ min: 5, max: 1440 });
  });

  it('valor fora da faixa = 400 com o campo; nada é gravado', async () => {
    as('root');
    const res = await admin('PUT', '/settings', { settings: { ...custom, maxAttempts: 0 }, expectedUpdatedAt: null });
    expect(res.status).toBe(400);
    expect(res.error).toMatchObject({ code: 'SAVER_SETTINGS_INVALID', meta: { field: 'maxAttempts' } });
    expect(await prisma.platformSetting.findUnique({ where: { key: SAVER_ENGINE_SETTINGS_KEY } })).toBeNull();
  });

  it('grava, audita a diferença, recusa gravação sobre leitura velha e reflete na visão geral e no resumo do tenant', async () => {
    as('root');
    const saved = await admin('PUT', '/settings', { settings: custom, expectedUpdatedAt: null });
    expect(saved.status).toBe(200);
    expect(saved.data).toMatchObject({ settings: custom, updatedById: users.root });
    expect(saved.data.updatedAt).toEqual(expect.any(String));

    const audit = await prisma.auditLog.findFirst({ where: { userId: users.root, action: 'SAVER_SETTINGS_UPDATED' } });
    expect(audit?.meta).toEqual({
      changes: { extractionPaused: { from: false, to: true }, scanGapSeconds: { from: [3, 5], to: [4, 9] }, pauseMinutes: { from: 15, to: 30 } },
    });

    const stale = await admin('PUT', '/settings', { settings: DEFAULT_SAVER_ENGINE_SETTINGS, expectedUpdatedAt: null });
    expect(stale.status).toBe(409);
    expect(stale.error).toMatchObject({ code: 'SAVER_SETTINGS_CONFLICT' });
    expect((await admin('GET', '/settings')).data.settings).toEqual(custom);
    expect((await admin('GET', '/overview')).data.engine).toMatchObject({ extractionPaused: true, queueRunning: false });

    const back = await admin('PUT', '/settings', { settings: DEFAULT_SAVER_ENGINE_SETTINGS, expectedUpdatedAt: saved.data.updatedAt });
    expect(back.status).toBe(200);
    expect(new Date(back.data.updatedAt).getTime()).toBeGreaterThan(new Date(saved.data.updatedAt).getTime());
    expect(await prisma.auditLog.count({ where: { userId: users.root, action: 'SAVER_SETTINGS_UPDATED' } })).toBe(2);
  });
});
