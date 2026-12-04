import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { withProduct } from '../../../../app/productRoutes';
import { prisma } from '../../../../shared/database/prisma.client';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { FEATURE_AUDIENCE_SETTINGS_KEY } from '../../../tenants/infrastructure/repositories/PrismaFeatureAudienceRepository';
import { WARMER_PAGE_SIZE } from '../../application/warmerCursor';
import { DEFAULT_ENGINE_SETTINGS } from '../../domain/services/engineSettings';
import { WARMER_TERM_VERSION } from '../../domain/services/warmerTerm';
import { warmerFixtures } from '../../infrastructure/repositories/warmerIntFixtures';
import { warmerRoutes } from './warmer.routes';
import { warmerAdminRoutes } from './warmerAdmin.routes';

/* Rotas reais no Postgres descartável: vínculo, audiência, gate de produto, use cases e repositórios. Só o JWT é falso. */
const auth = vi.hoisted(() => ({ userId: '', isSuperAdmin: false }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => { request.user = { ...auth }; },
}));

const SETTINGS_KEYS = [FEATURE_AUDIENCE_SETTINGS_KEY, 'warmer_engine'];
const fx = warmerFixtures('routes');
const users = { admin: '', operator: '', other: '', root: '' };
let app: FastifyInstance;
/** `t1` e `t2` têm o produto com 1 vaga; `bare` não tem o produto. */
let t1 = '';
let t2 = '';
let bare = '';
let s1 = '';
let s1b = '';
let s2 = '';

const as = (who: keyof typeof users) => Object.assign(auth, { userId: users[who], isSuperAdmin: who === 'root' });
const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object, tenantId = t1) => {
  const res = await app.inject({ method, url, payload, headers: { 'x-tenant-id': tenantId } });
  const body = res.body ? res.json() : {};
  return { status: res.statusCode, data: body.data, error: body.error };
};
const openAudience = (superAdminOnly: boolean) => prisma.platformSetting.upsert({
  where: { key: FEATURE_AUDIENCE_SETTINGS_KEY }, create: { key: FEATURE_AUDIENCE_SETTINGS_KEY, value: { warmer: superAdminOnly } }, update: { value: { warmer: superAdminOnly } },
});
const audits = async (tenantId: string) =>
  (await prisma.auditLog.findMany({ where: { tenantId }, orderBy: { createdAt: 'asc' } })).map((a) => a.action);

beforeAll(async () => {
  await prisma.platformSetting.deleteMany({ where: { key: { in: SETTINGS_KEYS } } });
  [t1, t2, bare] = [await fx.tenant(), await fx.tenant(), await fx.tenant()];
  for (const tenantId of [t1, t2]) {
    await prisma.tenantProduct.create({ data: { tenantId, product: 'WARMER', status: 'ACTIVE', planSlug: 'WARMER_LITE', source: 'ADMIN' } });
    await prisma.tenantEntitlement.create({ data: { tenantId, key: 'warmer_numbers', value: 1 } });
  }
  const mk = async (name: string, isSuperAdmin = false) =>
    (await prisma.user.create({ data: { email: `${fx.run}-${name}@int.test`, name, passwordHash: 'x', isSuperAdmin } })).id;
  Object.assign(users, { admin: await mk('admin'), operator: await mk('operator'), other: await mk('other'), root: await mk('root', true) });
  await prisma.userTenant.createMany({
    data: [
      { userId: users.admin, tenantId: t1, role: 'ADMIN' }, { userId: users.admin, tenantId: bare, role: 'ADMIN' },
      { userId: users.operator, tenantId: t1, role: 'OPERATOR' }, { userId: users.other, tenantId: t2, role: 'ADMIN' },
    ],
  });
  [s1, s1b, s2] = [await fx.session(t1), await fx.session(t1), await fx.session(t2)];
  app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(withProduct('WARMER', warmerRoutes), { prefix: '/warmer' });
  await app.register(warmerAdminRoutes, { prefix: '/admin/warmer' });
  await app.ready();
});

beforeEach(async () => {
  as('admin');
  await openAudience(false);
});

afterAll(async () => {
  await app.close();
  await prisma.platformSetting.deleteMany({ where: { key: { in: SETTINGS_KEYS } } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ tenantId: { in: [t1, t2, bare] } }, { userId: { in: Object.values(users) } }] } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
  await fx.cleanup();
});

describe('audiência e produto', () => {
  it('fechada: só a conta com o produto ativo vê e usa; as demais recebem 404; super admin lê', async () => {
    await openAudience(true);
    const first = await call('GET', '/warmer/overview');
    expect(first).toMatchObject({ status: 200, data: { slots: { limit: 1 } } });
    // Plano das fases: só a faixa de dias (WARM-16); sem configuração salva, valem os padrões.
    expect(first.data.plan.phases[0]).toEqual({ phase: 1, fromDay: 1, untilDay: DEFAULT_ENGINE_SETTINGS.phases[0]!.untilDay });
    expect(first.data.plan.phases.at(-1)).toMatchObject({ untilDay: null });
    expect((await call('GET', '/warmer/access')).data).toEqual({ visible: true });
    // Conta sem o produto, e conta liberada de que o usuário não é membro.
    for (const tenantId of [bare, t2]) {
      expect(await call('GET', '/warmer/overview', undefined, tenantId)).toMatchObject({ status: 404, error: { code: 'WARMER_UNAVAILABLE' } });
      expect((await call('GET', '/warmer/access', undefined, tenantId)).data).toEqual({ visible: false });
    }
    as('root');
    expect(await call('GET', '/warmer/overview')).toMatchObject({ status: 200, data: { slots: { used: 0, limit: 1 } } });
  });

  it('aberta, sem o produto: 403', async () => {
    expect(await call('GET', '/warmer/overview', undefined, bare)).toMatchObject({ status: 403, error: { code: 'PRODUCT_UNAVAILABLE' } });
    expect((await call('GET', '/warmer/access', undefined, bare)).data).toEqual({ visible: true });
  });
});

/* Em ordem: cada teste parte do estado deixado pelo anterior. */
describe('do termo à remoção', () => {
  let numberId = '';

  it('habilitar exige o termo; com ele entra no dia 1', async () => {
    expect(await call('POST', '/warmer/numbers', { sessionId: s1 })).toMatchObject({ status: 409, error: { code: 'WARMER_TERM_REQUIRED' } });
    expect((await call('POST', '/warmer/term-acceptances', { version: WARMER_TERM_VERSION })).status).toBe(201);
    const enabled = await call('POST', '/warmer/numbers', { sessionId: s1 });
    expect(enabled).toMatchObject({ status: 201, data: { sessionId: s1, number: { state: 'WAITING', day: 1, phase: 1 } } });
    numberId = enabled.data.number.id;
    expect(await audits(t1)).toEqual(['WARMER_TERM_ACCEPTED', 'WARMER_NUMBER_ENABLED']);
  });

  it('segunda sessão com uma vaga: PLAN_LIMIT_REACHED; pausar não libera', async () => {
    const refused = { status: 403, error: { code: 'PLAN_LIMIT_REACHED', meta: { key: 'warmer_numbers', limit: 1 } } };
    expect(await call('POST', '/warmer/numbers', { sessionId: s1b })).toMatchObject(refused);
    expect(await call('PATCH', `/warmer/numbers/${numberId}`, { active: false })).toMatchObject({ status: 200, data: { number: { state: 'PAUSED', pauseReason: 'USER' } } });
    expect(await call('POST', '/warmer/numbers', { sessionId: s1b })).toMatchObject(refused);
    expect(await call('POST', '/warmer/dedicated-sessions', { name: 'chip' })).toMatchObject(refused);
  });

  it('operador vê, mas não escreve', async () => {
    as('operator');
    expect(await call('GET', '/warmer/overview')).toMatchObject({ status: 200, data: { canManage: false, slots: { used: 1, limit: 1 } } });
    const before = await audits(t1);
    for (const res of [
      await call('POST', '/warmer/numbers', { sessionId: s1b }),
      await call('PATCH', `/warmer/numbers/${numberId}`, { active: true }),
      await call('DELETE', `/warmer/numbers/${numberId}`),
      await call('POST', `/warmer/numbers/${numberId}/resume-after-restriction`),
      await call('POST', '/warmer/dedicated-sessions', { name: 'chip' }),
      await call('POST', '/warmer/term-acceptances', { version: WARMER_TERM_VERSION }),
    ]) expect(res).toMatchObject({ status: 403, error: { code: 'FORBIDDEN' } });
    expect(await audits(t1)).toEqual(before);
  });

  it('outra conta não enxerga nem mexe no número, nem entra sem vínculo', async () => {
    as('other');
    expect((await call('GET', '/warmer/overview', undefined, t2)).data).toMatchObject({
      slots: { used: 0 }, term: { accepted: false }, sessions: [{ sessionId: s2, number: null }],
    });
    for (const res of [
      await call('PATCH', `/warmer/numbers/${numberId}`, { active: true }, t2),
      await call('DELETE', `/warmer/numbers/${numberId}`, undefined, t2),
      await call('POST', `/warmer/numbers/${numberId}/resume-after-restriction`, undefined, t2),
    ]) expect(res).toMatchObject({ status: 404, error: { code: 'WARMER_NUMBER_NOT_FOUND' } });
    await call('POST', '/warmer/term-acceptances', { version: WARMER_TERM_VERSION }, t2);
    expect(await call('POST', '/warmer/numbers', { sessionId: s1b }, t2)).toMatchObject({ status: 422, error: { meta: { reason: 'NOT_FOUND' } } });
    expect((await call('GET', '/warmer/overview', undefined, t1)).status).toBe(403);
  });

  it('super admin trava o número já pausado e só ele destrava', async () => {
    as('root');
    const action = `/admin/warmer/numbers/${numberId}/actions`;
    expect(await call('POST', action, { action: 'PAUSE' })).toMatchObject({ status: 200, data: { state: 'PAUSED', pauseReason: 'ADMIN' } });
    const recorded = await audits(t1);
    expect((await call('POST', action, { action: 'PAUSE' })).status).toBe(200);
    expect(await audits(t1)).toEqual(recorded);
    as('admin');
    expect(await call('PATCH', `/warmer/numbers/${numberId}`, { active: true })).toMatchObject({ status: 409, error: { meta: { reason: 'ADMIN' } } });
    expect((await call('POST', action, { action: 'RESUME' })).status).toBe(403);
    as('root');
    expect(await call('POST', action, { action: 'RESUME' })).toMatchObject({ status: 200, data: { status: 'ACTIVE', pauseReason: null } });
  });

  it('remover libera a vaga para a outra sessão', async () => {
    expect((await call('DELETE', `/warmer/numbers/${numberId}`)).status).toBe(204);
    expect((await call('POST', '/warmer/numbers', { sessionId: s1b })).status).toBe(201);
  });

  it('número extra abre vaga para a sessão dedicada, que entra sozinha ao conectar', async () => {
    as('root');
    expect((await call('PUT', `/admin/warmer/tenants/${t1}/extra-numbers`, { extraNumbers: 1 })).data).toMatchObject({ planSlug: 'WARMER_LITE', planNumbers: 1, extraNumbers: 1, slots: { used: 1, limit: 2 } });
    as('admin');
    const created = await call('POST', '/warmer/dedicated-sessions', { name: 'Chip novo' });
    expect(created).toMatchObject({ status: 201, data: { status: 'PENDING' } });
    const find = async () => (await call('GET', '/warmer/overview')).data.sessions.find((s: { sessionId: string }) => s.sessionId === created.data.sessionId);
    expect(await find()).toMatchObject({ dedicated: true, number: null, unavailableReason: 'NOT_CONNECTED' });
    await prisma.session.update({ where: { id: created.data.sessionId }, data: { status: 'CONNECTED', phone: `88${Date.now()}` } });
    expect(await find()).toMatchObject({ dedicated: true, number: { state: 'WAITING', day: 1 }, unavailableReason: null });
  });
});

describe('super admin', () => {
  beforeEach(() => { as('root'); });

  it('visão geral', async () => {
    const { status, data } = await call('GET', '/admin/warmer/overview');
    expect(status).toBe(200);
    expect(data.numbers.active).toBeGreaterThanOrEqual(2);
    expect(data.trend).toHaveLength(14);
    expect(data.today.messages).toMatchObject({ sent: expect.any(Number) });
  });

  it('contas: acha por nome ou slug, com produto e plano, até 20, e curinga é texto comum', async () => {
    const search = async (term: string) => call('GET', `/admin/warmer/tenants?search=${encodeURIComponent(term)}`);
    await prisma.tenant.update({ where: { id: t1 }, data: { name: `Loja 100%_${fx.run}` } });
    await prisma.tenant.update({ where: { id: bare }, data: { name: `Loja 100 a ${fx.run}` } });
    expect((await search(`LOJA 100%_${fx.run}`)).data.items).toEqual([
      { id: t1, name: `Loja 100%_${fx.run}`, slug: expect.any(String), status: 'ACTIVE', productActive: true, planSlug: 'WARMER_LITE' },
    ]);
    const { slug } = await prisma.tenant.findUniqueOrThrow({ where: { id: bare } });
    expect((await search(slug)).data.items).toMatchObject([{ id: bare, productActive: false, planSlug: null }]);

    await prisma.tenant.createMany({ data: Array.from({ length: 25 }, (_, i) => ({ name: 'Muitas', slug: `${fx.run}-muitas-${i}` })) });
    expect((await search(`${fx.run}-muitas`)).data.items).toHaveLength(20);
    expect(await search(' a ')).toMatchObject({ status: 400, error: { meta: { field: 'search' } } });
    as('admin');
    expect((await search('loja')).status).toBe(403);
  });

  it('números: o cursor percorre todos sem repetir e só vale para o mesmo filtro', async () => {
    const tenantId = await fx.tenant();
    const total = WARMER_PAGE_SIZE + 2;
    const rows = Array.from({ length: total }, (_, i) => ({ id: `${fx.run}-n${i}`, sessionId: `${fx.run}-s${i}`, phone: `99${Date.now()}${i}` }));
    await prisma.session.createMany({ data: rows.map((r) => ({ id: r.sessionId, tenantId, name: 'lote', engine: 'baileys', phone: r.phone, status: 'CONNECTED' as const })) });
    // Mesma data de habilitação: o desempate por id é o que está em jogo.
    await prisma.warmerNumber.createMany({ data: rows.map((r) => ({ ...r, tenantId, dedicated: false, status: 'ACTIVE', enrolledAt: new Date('2026-12-01T12:00:00Z') })) });

    const list = `/admin/warmer/numbers?tenantId=${tenantId}`;
    const first = (await call('GET', list)).data;
    expect(first.items).toHaveLength(WARMER_PAGE_SIZE);
    const second = (await call('GET', `${list}&cursor=${encodeURIComponent(first.nextCursor)}`)).data;
    expect(second.nextCursor).toBeNull();
    expect(new Set([...first.items, ...second.items].map((n: { id: string }) => n.id)).size).toBe(total);
    for (const url of [`/admin/warmer/numbers?cursor=${encodeURIComponent(first.nextCursor)}`, `${list}&cursor=lixo`]) {
      expect(await call('GET', url)).toMatchObject({ status: 400, error: { code: 'WARMER_CURSOR_INVALID' } });
    }
    expect((await call('GET', `/admin/warmer/numbers/${rows[0]!.id}`)).data).toMatchObject({ number: { id: rows[0]!.id, tenantId }, last7Days: { sent: 0 } });
  });

  it('mapa, trocas e restrições respondem sobre o banco; foco e janela são respeitados', async () => {
    const a = await fx.enrolled();
    const b = await fx.enrolled();
    const [low, high] = [a.id, b.id].sort();
    const pair = await prisma.warmerPair.create({ data: { lowNumberId: low!, highNumberId: high!, dialogues: 1, lastDialogueAt: new Date() } });
    const at = new Date(Date.now() - 60_000);
    const dialogue = await prisma.warmerDialogue.create({
      data: { pairId: pair.id, initiatorId: a.id, responderId: b.id, strategy: 'COVERAGE', source: 'SCRIPT', turns: 2, status: 'DONE', startedAt: at, finishedAt: at },
    });
    await prisma.warmerMessage.createMany({
      data: [[a, b], [b, a]].map(([from, to], turn) => ({
        dialogueId: dialogue.id, turn, senderId: from!.id, recipientId: to!.id, senderSessionId: from!.sessionId, recipientSessionId: to!.sessionId,
        kind: 'TEXT', body: 'oi', status: 'SENT', typingMs: 1000, sentAt: at, deliveredAt: at, receivedAt: at,
      })),
    });

    const map = (await call('GET', `/admin/warmer/map?window=24h&focus=${a.id}`)).data;
    expect(map.nodes.map((n: { id: string }) => n.id)).toEqual([a.id, b.id]);
    expect(map.nodes[0]).toMatchObject({ sent: 1, received: 1, partners: 1, ownerWorkerId: fx.worker1 });
    expect(map.links).toEqual([{ aId: low, bId: high, aToB: { sent: 1, delivered: 1 }, bToA: { sent: 1, delivered: 1 } }]);
    expect((await call('GET', '/admin/warmer/map?window=1h')).status).toBe(400);

    const exchanges = (await call('GET', `/admin/warmer/exchanges?numberId=${a.id}&status=DONE`)).data;
    expect(exchanges.items).toMatchObject([{ id: dialogue.id, sent: 2, received: 2, initiator: { numberId: a.id } }]);
    expect((await call('GET', `/admin/warmer/exchanges/${dialogue.id}`)).data.messages.map((m: { turn: number }) => m.turn)).toEqual([0, 1]);
    expect((await call('GET', `/admin/warmer/restrictions?open=true&numberId=${a.id}`)).data).toEqual({ items: [], nextCursor: null });
  });

  it('restrição resolvida traz o nome de quem resolveu; sistema e usuário apagado vêm sem nome', async () => {
    const n = await fx.enrolled();
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 12, minute));
    const gone = await prisma.user.create({ data: { email: `${fx.run}-gone@int.test`, name: 'gone', passwordHash: 'x' } });
    await prisma.warmerRestrictionEvent.createMany({
      data: [users.root, gone.id, null].map((resolvedByUserId, i) => ({
        numberId: n.id, tenantId: n.tenantId, signal: 'SEND_REJECTED', evidence: {}, detectedAt: at(10 - i), resolvedAt: at(20), resolvedByUserId, resolution: 'RESUMED',
      })),
    });
    await prisma.user.delete({ where: { id: gone.id } });
    const { items } = (await call('GET', `/admin/warmer/restrictions?open=false&numberId=${n.id}`)).data;
    expect(items.map((r: { resolvedByUserId: string; resolvedByName: string }) => [r.resolvedByUserId, r.resolvedByName]))
      .toEqual([[users.root, 'root'], [gone.id, null], [null, null]]);
  });

  it('vagas da conta trazem a situação dela, na leitura e na gravação', async () => {
    const tenantId = await fx.tenant();
    const url = `/admin/warmer/tenants/${tenantId}/extra-numbers`;
    expect((await call('GET', url)).data).toMatchObject({ tenantStatus: 'ACTIVE', productActive: false });
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } });
    expect((await call('GET', url)).data.tenantStatus).toBe('SUSPENDED');
    expect((await call('PUT', url, { extraNumbers: 2 })).data).toMatchObject({ tenantStatus: 'SUSPENDED', extraNumbers: 2 });
  });

  it('configuração: grava, recusa a versão velha com 409 e o campo errado com 400', async () => {
    const url = '/admin/warmer/settings';
    expect((await call('GET', url)).data).toMatchObject({ updatedAt: null, settings: { enabled: false } });
    const settings = { ...DEFAULT_ENGINE_SETTINGS, retentionDays: 20 };
    const saved = await call('PUT', url, { settings, expectedUpdatedAt: null });
    expect(saved).toMatchObject({ status: 200, data: { settings: { retentionDays: 20 }, updatedById: users.root } });
    expect(await call('PUT', url, { settings, expectedUpdatedAt: null })).toMatchObject({ status: 409, error: { code: 'WARMER_SETTINGS_CONFLICT' } });
    expect(await call('PUT', url, { settings: { ...settings, retentionDays: 0 }, expectedUpdatedAt: saved.data.updatedAt }))
      .toMatchObject({ status: 400, error: { code: 'WARMER_SETTINGS_INVALID', meta: { field: 'retentionDays' } } });
    expect((await call('PUT', url, { settings: { ...settings, retentionDays: 25 }, expectedUpdatedAt: saved.data.updatedAt })).status).toBe(200);
    const [last] = await prisma.auditLog.findMany({ where: { userId: users.root, action: 'WARMER_SETTINGS_UPDATED' }, orderBy: { createdAt: 'desc' }, take: 1 });
    expect(last!.meta).toEqual({ changes: { retentionDays: { from: 20, to: 25 } } });
  });

  it('ADMIN de conta não lê o painel da plataforma', async () => {
    as('admin');
    expect((await call('GET', '/admin/warmer/overview')).status).toBe(403);
  });
});
