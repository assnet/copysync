import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { errorHandler } from '../../../../shared/http/errorHandler';
import { SaverAdminReadUnavailableError, SaverCursorInvalidError, SaverSettingsConflictError, SaverSettingsInvalidError } from '../../../../shared/errors/internal/SaverExportErrors';
import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import { saverAdminRoutes } from './saverAdmin.routes';

/* Contrato HTTP do painel do super admin sem banco: auth falso e use cases falsos. */
const st = vi.hoisted(() => ({ isSuperAdmin: true }));

vi.mock('../../../../shared/database/prisma.client', () => ({ prisma: {} }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => {
    request.user = { userId: 'root', isSuperAdmin: st.isSuperAdmin };
  },
}));

const fake = vi.hoisted(() => {
  const AT = new Date('2026-12-04T12:00:00.000Z');
  const uc = (impl: (...a: unknown[]) => unknown) => ({ execute: vi.fn(async (...a: unknown[]) => impl(...a)) });
  const settings = { extractionPaused: false, scanGapSeconds: [3, 5], pauseMinutes: 15, maxAttempts: 3, backoffBaseSeconds: 30, itemMaxAgeHours: 24, contactsAlertThreshold: 500_000 };
  const account = {
    tenantId: 't1', name: 'Loja Azul', slug: 'loja-azul', tenantStatus: 'ACTIVE',
    product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN', expiresAt: null, inactiveSince: null, updatedAt: AT },
    usage: { groups: { used: 7, limit: 50 }, contacts: { used: 10, limit: null }, scansLast24h: { used: 3, limit: 100 } },
    autoRefreshEnabled: true, sessions: { total: 2, connected: 1 }, lastExtractionAt: AT,
  };
  const settingsDTO = { settings, defaults: settings, ranges: { pauseMinutes: { min: 5, max: 1440 } }, updatedAt: AT, updatedById: 'root' };
  return {
    AT,
    settings,
    admin: {
      getOverview: uc(() => ({ generatedAt: AT, engine: { workerEnabled: true, extractionPaused: false, queueRunning: true }, contacts: { total: 9 } })),
      listAccounts: uc(() => ({ items: [account], nextCursor: 'next' })),
      getAccount: uc(() => ({ ...account, affiliatePlanSlug: null, queue: { pending: 0, failedLast24h: 0 }, pausedSessions: 0, recentExtractions: [] })),
      searchTenants: uc(() => [{ id: 't1', name: 'Loja Azul', slug: 'loja-azul', status: 'ACTIVE', productActive: false, planSlug: null }]),
      getSettings: uc(() => settingsDTO),
      updateSettings: uc(() => settingsDTO),
    },
  };
});

vi.mock('../../infrastructure/saverContainer', () => ({ saverAdminUseCases: fake.admin, saverPlatformUseCases: {} }));

const ROUTES: [string, string, object?][] = [
  ['GET', '/overview'],
  ['GET', '/accounts'],
  ['GET', '/accounts/t1'],
  ['GET', '/tenants/search?search=loja'],
  ['GET', '/settings'],
  ['PUT', '/settings', { settings: fake.settings, expectedUpdatedAt: null }],
];
const actor = { userId: 'root', isSuperAdmin: true };

let app: FastifyInstance;
const call = (method: string, url: string, payload?: object) =>
  app.inject({ method: method as 'GET', url: `/api/admin/saver${url}`, payload });

beforeEach(async () => {
  st.isSuperAdmin = true;
  app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(saverAdminRoutes, { prefix: '/api/admin/saver' });
  await app.ready();
});
afterEach(async () => { await app.close(); });

describe('/admin/saver/* (visão geral, contas, liberação e configuração)', () => {
  it('só super admin: ADMIN de conta → 403 em toda rota, sem chamar use case', async () => {
    st.isSuperAdmin = false;
    for (const [m, p, body] of ROUTES) expect((await call(m, p, body)).statusCode, `${m} ${p}`).toBe(403);
    for (const uc of Object.values(fake.admin)) expect(uc.execute).not.toHaveBeenCalled();
  });

  it('super admin → 200 com o envelope em toda rota', async () => {
    for (const [m, p, body] of ROUTES) {
      const res = await call(m, p, body);
      expect(res.statusCode, `${m} ${p}`).toBe(200);
      expect(res.json().success, `${m} ${p}`).toBe(true);
    }
  });

  it('nenhuma resposta traz campo de contato (phone, lid)', async () => {
    for (const [m, p, body] of ROUTES) expect((await call(m, p, body)).body, `${m} ${p}`).not.toMatch(/"(phone|lid)"/);
  });

  it('visão geral e datas em ISO', async () => {
    const res = await call('GET', '/overview');
    expect(res.json().data).toMatchObject({ generatedAt: '2026-12-04T12:00:00.000Z', engine: { queueRunning: true }, contacts: { total: 9 } });
    expect(fake.admin.getOverview.execute).toHaveBeenCalledWith(actor);
  });

  it('contas: filtros e cursor passam; limit/offset ignorados; plano ou situação desconhecidos = 400', async () => {
    const res = await call('GET', '/accounts?plan=SAVER_PRO&status=ACTIVE&search=loja&cursor=abc');
    expect(res.json().data).toMatchObject({ items: [{ tenantId: 't1', usage: { contacts: { used: 10, limit: null } } }], nextCursor: 'next' });
    expect(fake.admin.listAccounts.execute).toHaveBeenCalledWith({ actor, plan: 'SAVER_PRO', status: 'ACTIVE', search: 'loja', cursor: 'abc' });
    // `limit`/`offset` do cliente são descartados pelo schema: a página é fixa no servidor.
    await call('GET', '/accounts?limit=500&offset=10');
    expect(fake.admin.listAccounts.execute).toHaveBeenLastCalledWith({ actor, plan: undefined, status: undefined, search: undefined, cursor: undefined });
    expect((await call('GET', '/accounts?plan=COPYSYNC_MAX')).statusCode).toBe(400);
    expect((await call('GET', '/accounts?status=SUSPENDED')).statusCode).toBe(400);
  });

  it('cursor inválido = 400 SAVER_CURSOR_INVALID; leitura lenta = 503', async () => {
    fake.admin.listAccounts.execute.mockRejectedValueOnce(new SaverCursorInvalidError());
    const bad = await call('GET', '/accounts?cursor=lixo');
    expect(bad.statusCode).toBe(400);
    expect(JSON.stringify(bad.json())).toContain('SAVER_CURSOR_INVALID');
    fake.admin.getOverview.execute.mockRejectedValueOnce(new SaverAdminReadUnavailableError());
    const slow = await call('GET', '/overview');
    expect(slow.statusCode).toBe(503);
    expect(JSON.stringify(slow.json())).toContain('SAVER_OVERVIEW_UNAVAILABLE');
  });

  it('detalhe da conta pelo id', async () => {
    const res = await call('GET', '/accounts/t1');
    expect(res.json().data).toMatchObject({ tenantId: 't1', tenantStatus: 'ACTIVE', product: { planSlug: 'SAVER_PRO' }, recentExtractions: [] });
    expect(fake.admin.getAccount.execute).toHaveBeenCalledWith(actor, 't1');
  });

  it('busca para liberar: devolve items; sem search = 400; termo curto leva o campo', async () => {
    const res = await call('GET', '/tenants/search?search=loja');
    expect(res.json().data).toEqual({ items: [{ id: 't1', name: 'Loja Azul', slug: 'loja-azul', status: 'ACTIVE', productActive: false, planSlug: null }] });
    expect(fake.admin.searchTenants.execute).toHaveBeenCalledWith(actor, 'loja');
    expect((await call('GET', '/tenants/search')).statusCode).toBe(400);
    fake.admin.searchTenants.execute.mockRejectedValueOnce(new ValidationError('Search must have at least 2 characters', { field: 'search' }));
    const short = await call('GET', '/tenants/search?search=a');
    expect(short.statusCode).toBe(400);
    expect(JSON.stringify(short.json())).toContain('"field":"search"');
  });

  it('configuração: leitura com padrões e faixas; gravação passa a data esperada', async () => {
    expect((await call('GET', '/settings')).json().data).toMatchObject({ settings: { pauseMinutes: 15 }, updatedAt: '2026-12-04T12:00:00.000Z' });
    await call('PUT', '/settings', { settings: fake.settings, expectedUpdatedAt: '2026-12-04T12:00:00.000Z' });
    expect(fake.admin.updateSettings.execute).toHaveBeenLastCalledWith({ actor, settings: fake.settings, expectedUpdatedAt: fake.AT });
    await call('PUT', '/settings', { settings: fake.settings, expectedUpdatedAt: null });
    expect(fake.admin.updateSettings.execute).toHaveBeenLastCalledWith({ actor, settings: fake.settings, expectedUpdatedAt: null });
  });

  it('configuração: corpo fora do schema = 400; campo inválido leva meta.field; conflito = 409', async () => {
    expect((await call('PUT', '/settings', { settings: fake.settings })).statusCode).toBe(400);
    expect((await call('PUT', '/settings', { expectedUpdatedAt: null })).statusCode).toBe(400);
    expect((await call('PUT', '/settings', { settings: fake.settings, expectedUpdatedAt: 'ontem' })).statusCode).toBe(400);
    fake.admin.updateSettings.execute.mockRejectedValueOnce(new SaverSettingsInvalidError('pauseMinutes', 'must be an integer between 5 and 1440'));
    const invalid = await call('PUT', '/settings', { settings: fake.settings, expectedUpdatedAt: null });
    expect(invalid.statusCode).toBe(400);
    expect(JSON.stringify(invalid.json())).toContain('SAVER_SETTINGS_INVALID');
    expect(JSON.stringify(invalid.json())).toContain('"field":"pauseMinutes"');
    fake.admin.updateSettings.execute.mockRejectedValueOnce(new SaverSettingsConflictError());
    const conflict = await call('PUT', '/settings', { settings: fake.settings, expectedUpdatedAt: null });
    expect(conflict.statusCode).toBe(409);
    expect(JSON.stringify(conflict.json())).toContain('SAVER_SETTINGS_CONFLICT');
  });
});
