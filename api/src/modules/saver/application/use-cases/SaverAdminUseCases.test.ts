import { describe, expect, it, vi } from 'vitest';
import type { SaverAdminAccountDetailRow, SaverAdminAccountRow, SaverAdminOverviewRead } from '../../domain/contracts/ISaverAdminReader';
import { DEFAULT_SAVER_ENGINE_SETTINGS } from '../../domain/services/saverEngineSettings';
import {
  GetSaverAdminAccountUseCase,
  GetSaverAdminOverviewUseCase,
  ListSaverAdminAccountsUseCase,
  SAVER_ADMIN_ACCOUNTS_PAGE_SIZE,
  lastDays,
} from './SaverAdminUseCases';

const admin = { userId: 'root', isSuperAdmin: true };
const outsider = { userId: 'u', isSuperAdmin: false };
// 01:30 UTC de 04/12 ainda é 03/12 em São Paulo.
const NOW = new Date('2026-12-04T01:30:00.000Z');

const read = (over: Partial<SaverAdminOverviewRead> = {}): SaverAdminOverviewRead => ({
  products: [],
  groups: { active: 0, removed: 0 },
  queue: { ready: 0, waiting: 0, running: 0, failedLast24h: 0 },
  pausedSessions: [],
  nextResumeAt: null,
  extractionsByDay: [],
  exportsByDay: [],
  ...over,
});

const account = (i: number, over: Partial<SaverAdminAccountRow> = {}): SaverAdminAccountRow => ({
  tenantId: `t${i}`,
  name: `Loja ${String(i).padStart(2, '0')}`,
  slug: `loja-${i}`,
  tenantStatus: 'ACTIVE',
  affiliatePlanSlug: null,
  product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN', expiresAt: null, inactiveSince: null, updatedAt: NOW },
  groupsUsed: 7,
  contactsUsed: 1830,
  scansLast24h: 3,
  sessionsTotal: 2,
  sessionsConnected: 1,
  lastExtractionAt: NOW,
  entitlements: { saver_groups: 50, saver_contacts: null, saver_group_scans_per_day: 100, saver_auto_refresh_enabled: true },
  ...over,
});

describe('lastDays', () => {
  it('conta os dias no fuso pedido, do mais antigo para hoje', () => {
    const days = lastDays(NOW, 14, 'America/Sao_Paulo');
    expect(days).toHaveLength(14);
    expect(days[13]).toBe('2026-12-03');
    expect(days[0]).toBe('2026-11-20');
  });
});

describe('GetSaverAdminOverviewUseCase', () => {
  const setup = (data: SaverAdminOverviewRead, opts: { paused?: boolean; worker?: boolean } = {}) => {
    const reader = { overview: vi.fn(async () => data) };
    const settings = {
      get: vi.fn(async () => (opts.paused === undefined ? null : {
        settings: { ...DEFAULT_SAVER_ENGINE_SETTINGS, extractionPaused: opts.paused }, updatedAt: NOW, updatedById: null,
      })),
    };
    const platformContacts = { countAll: vi.fn(async () => 2145) };
    return { reader, uc: new GetSaverAdminOverviewUseCase({ reader, platformContacts, settings, workerEnabled: () => opts.worker ?? true, now: () => NOW }) };
  };

  it('só super admin, sem consultar', async () => {
    const { uc, reader } = setup(read());
    await expect(uc.execute(outsider)).rejects.toMatchObject({ statusCode: 403 });
    expect(reader.overview).not.toHaveBeenCalled();
  });

  it('motor: fila roda com a flag ligada e a chave geral desligada; sem configuração salva = não pausado', async () => {
    expect((await setup(read()).uc.execute(admin)).engine).toEqual({ workerEnabled: true, extractionPaused: false, queueRunning: true });
    expect((await setup(read(), { paused: true }).uc.execute(admin)).engine).toEqual({ workerEnabled: true, extractionPaused: true, queueRunning: false });
    expect((await setup(read(), { worker: false, paused: false }).uc.execute(admin)).engine).toEqual({ workerEnabled: false, extractionPaused: false, queueRunning: false });
  });

  it('contas somadas por plano (LITE, PRO, MAX, depois o resto) e por origem', async () => {
    const out = await setup(read({
      products: [
        { status: 'ACTIVE', planSlug: 'SAVER_MAX', source: 'BILLING', count: 2 },
        { status: 'ACTIVE', planSlug: 'SAVER_LITE', source: 'ADMIN', count: 1 },
        { status: 'INACTIVE', planSlug: 'SAVER_LITE', source: 'BILLING', count: 3 },
        { status: 'INACTIVE', planSlug: null, source: 'ADMIN', count: 1 },
      ],
    })).uc.execute(admin);
    expect(out.accounts).toEqual({
      total: 7,
      active: 3,
      inactive: 4,
      byPlan: [
        { planSlug: 'SAVER_LITE', active: 1, inactive: 3 },
        { planSlug: 'SAVER_MAX', active: 2, inactive: 0 },
        { planSlug: null, active: 0, inactive: 1 },
      ],
      bySource: [
        { source: 'ADMIN', active: 1, inactive: 1 },
        { source: 'BILLING', active: 2, inactive: 3 },
      ],
    });
  });

  it('séries de 14 dias sempre completas, com zeros, e dia fora da janela descartado', async () => {
    const { uc, reader } = setup(read({
      extractionsByDay: [
        { day: '2026-12-03', key: 'DONE', count: 4 },
        { day: '2026-12-03', key: 'PARTIAL', count: 1 },
        { day: '2026-11-19', key: 'DONE', count: 9 },
      ],
      exportsByDay: [
        { day: '2026-12-02', key: 'SAVER_EXPORTED', count: 2 },
        { day: '2026-12-02', key: 'SAVER_PLATFORM_EXPORTED', count: 1 },
      ],
    }));
    const out = await uc.execute(admin);
    expect(out.extractionsByDay).toHaveLength(14);
    expect(out.extractionsByDay[13]).toEqual({
      day: '2026-12-03', total: 5, byStatus: { QUEUED: 0, RUNNING: 0, DONE: 4, PARTIAL: 1, FAILED: 0, CANCELLED: 0 },
    });
    expect(out.extractionsByDay.reduce((sum, d) => sum + d.total, 0)).toBe(5);
    expect(out.exportsByDay[12]).toEqual({ day: '2026-12-02', tenant: 2, platform: 1 });
    expect(out.exportsByDay[13]).toEqual({ day: '2026-12-03', tenant: 0, platform: 0 });
    expect(reader.overview).toHaveBeenCalledWith({ now: NOW, since: new Date(NOW.getTime() - 15 * 86_400_000), timeZone: 'America/Sao_Paulo' });
  });

  it('pausas somadas com o próximo retorno', async () => {
    const next = new Date('2026-12-04T01:40:00.000Z');
    const out = await setup(read({
      pausedSessions: [{ reason: 'ENGINE_RATE_LIMITED', count: 2 }, { reason: 'ENGINE_TEMPORARILY_UNAVAILABLE', count: 1 }],
      nextResumeAt: next,
    })).uc.execute(admin);
    expect(out.pausedSessions).toMatchObject({ total: 3, nextResumeAt: next });
    expect(out.contacts).toEqual({ total: 2145 });
  });
});

describe('ListSaverAdminAccountsUseCase', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => account(i));
  const setup = (data: SaverAdminAccountRow[]) => {
    const reader = { listAccounts: vi.fn(async () => data) };
    return { reader, uc: new ListSaverAdminAccountsUseCase(reader, () => NOW) };
  };

  it('uso × limite pelo snapshot da conta; null = ilimitado, chave ausente = 0', async () => {
    const out = await setup([account(1), account(2, { entitlements: {} })]).uc.execute({ actor: admin });
    expect(out.items[0]).toMatchObject({
      tenantId: 't1',
      usage: { groups: { used: 7, limit: 50 }, contacts: { used: 1830, limit: null }, scansLast24h: { used: 3, limit: 100 } },
      autoRefreshEnabled: true,
      sessions: { total: 2, connected: 1 },
    });
    expect(out.items[1]!.usage.groups.limit).toBe(0);
    expect(out.items[0]).not.toHaveProperty('entitlements');
    expect(out.nextCursor).toBeNull();
  });

  it('página de 25 com cursor; o cursor só vale para os mesmos filtros', async () => {
    const { uc, reader } = setup(rows(SAVER_ADMIN_ACCOUNTS_PAGE_SIZE + 1));
    const first = await uc.execute({ actor: admin, plan: 'SAVER_PRO', search: '  loja ' });
    expect(first.items).toHaveLength(SAVER_ADMIN_ACCOUNTS_PAGE_SIZE);
    expect(first.nextCursor).toEqual(expect.any(String));
    expect(reader.listAccounts).toHaveBeenLastCalledWith({ planSlug: 'SAVER_PRO', status: null, search: 'loja' }, null, 26, NOW);

    await uc.execute({ actor: admin, plan: 'SAVER_PRO', search: 'loja', cursor: first.nextCursor });
    expect(reader.listAccounts).toHaveBeenLastCalledWith(expect.anything(), { name: 'Loja 24', id: 't24' }, 26, NOW);

    await expect(uc.execute({ actor: admin, plan: 'SAVER_MAX', search: 'loja', cursor: first.nextCursor }))
      .rejects.toMatchObject({ statusCode: 400, code: 'SAVER_CURSOR_INVALID' });
    await expect(uc.execute({ actor: admin, cursor: 'lixo' })).rejects.toMatchObject({ statusCode: 400, code: 'SAVER_CURSOR_INVALID' });
    await expect(uc.execute({ actor: admin, cursor: `${first.nextCursor}x` })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('só super admin; busca longa demais = 400', async () => {
    const { uc, reader } = setup([]);
    await expect(uc.execute({ actor: outsider })).rejects.toMatchObject({ statusCode: 403 });
    await expect(uc.execute({ actor: admin, search: 'x'.repeat(81) })).rejects.toMatchObject({ statusCode: 400, meta: { field: 'search' } });
    expect(reader.listAccounts).not.toHaveBeenCalled();
  });
});

describe('GetSaverAdminAccountUseCase', () => {
  const detail = (over: Partial<SaverAdminAccountDetailRow> = {}): SaverAdminAccountDetailRow => ({
    ...account(1, { tenantStatus: 'SUSPENDED', affiliatePlanSlug: 'COPYSYNC_PRO' }),
    queuePending: 2,
    queueFailedLast24h: 1,
    pausedSessions: 1,
    recentExtractions: [],
    contactsUnavailable: false,
    ...over,
  });

  const planPresets = vi.fn(async () => ({
    SAVER_LITE: { saver_groups: 12, saver_contacts: 9_000, saver_group_scans_per_day: 20 },
    SAVER_MAX: { saver_groups: null, saver_contacts: null, saver_group_scans_per_day: 500, saver_auto_refresh_enabled: true },
  }));

  it('limites de cada plano vêm do preset gravado, na ordem LITE, PRO, MAX; plano sem preset = 0', async () => {
    const uc = new GetSaverAdminAccountUseCase({ findAccount: vi.fn(async () => detail()), planPresets }, () => NOW);
    expect((await uc.execute(admin, 't1')).planLimits).toEqual([
      { planSlug: 'SAVER_LITE', groups: 12, contacts: 9_000, groupScansPerDay: 20, autoRefreshEnabled: false },
      { planSlug: 'SAVER_PRO', groups: 0, contacts: 0, groupScansPerDay: 0, autoRefreshEnabled: false },
      { planSlug: 'SAVER_MAX', groups: null, contacts: null, groupScansPerDay: 500, autoRefreshEnabled: true },
    ]);
    expect(planPresets).toHaveBeenCalledWith(['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX']);
  });

  it('contagem de contatos indisponível: usado nulo com o indicador, o resto da conta segue', async () => {
    const uc = new GetSaverAdminAccountUseCase({ findAccount: vi.fn(async () => detail({ contactsUsed: null, contactsUnavailable: true })), planPresets }, () => NOW);
    expect(await uc.execute(admin, 't1')).toMatchObject({
      contactsUnavailable: true, usage: { contacts: { used: null, limit: null }, groups: { used: 7, limit: 50 } }, queue: { pending: 2 },
    });
  });

  it('conta suspensa mostra situação, plano do produto e o plano de Afiliados', async () => {
    const uc = new GetSaverAdminAccountUseCase({ findAccount: vi.fn(async () => detail()), planPresets }, () => NOW);
    expect(await uc.execute(admin, 't1')).toMatchObject({
      tenantStatus: 'SUSPENDED',
      affiliatePlanSlug: 'COPYSYNC_PRO',
      product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN' },
      queue: { pending: 2, failedLast24h: 1 },
      pausedSessions: 1,
    });
  });

  it('conta sem o produto: product nulo e limites zerados', async () => {
    const uc = new GetSaverAdminAccountUseCase({ findAccount: vi.fn(async () => detail({ product: null, entitlements: {} })), planPresets }, () => NOW);
    const out = await uc.execute(admin, 't1');
    expect(out.product).toBeNull();
    expect(out.usage.contacts.limit).toBe(0);
  });

  it('conta inexistente = 404; só super admin', async () => {
    const findAccount = vi.fn(async () => null);
    const uc = new GetSaverAdminAccountUseCase({ findAccount, planPresets }, () => NOW);
    await expect(uc.execute(admin, 'nope')).rejects.toMatchObject({ statusCode: 404 });
    await expect(uc.execute(outsider, 't1')).rejects.toMatchObject({ statusCode: 403 });
    expect(findAccount).toHaveBeenCalledTimes(1);
  });
});
