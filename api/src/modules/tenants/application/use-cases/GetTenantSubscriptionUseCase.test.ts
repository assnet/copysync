import { describe, expect, it, vi } from 'vitest';
import { Tenant, type TenantProps } from '../../domain/entities/Tenant';
import type { ITenantRepository } from '../../domain/contracts/ITenantRepository';
import type { SubscriptionUsage } from '../../domain/services/subscriptionLimits';
import { NotFoundError } from '../../../../shared/errors/internal/ResourceErrors';
import { GetTenantSubscriptionUseCase } from './GetTenantSubscriptionUseCase';
import type { TenantProduct } from '../../domain/contracts/ITenantProductRepository';

const ch = (whatsapp: number, telegram: number) => ({ whatsapp, telegram });
const USAGE: SubscriptionUsage = {
  sessions: ch(2, 0),
  monitoredGroups: ch(5, 0),
  broadcastGroups: ch(8, 0),
  linkRotations: ch(1, 0),
  offerGenerationsToday: 12,
  offerHunterFindsToday: 4,
  aiRequestsToday: null,
  mercadoLivreAffiliateTags: 2,
  saverGroups: 3,
  saverContacts: 120,
  saverGroupScans: 4,
  warmerNumbers: 2,
};

function tenant(over: Partial<TenantProps> = {}): Tenant {
  return new Tenant({
    id: 't1', name: 'Loja', slug: 'loja', status: 'ACTIVE', billingCustomerId: null, planSlug: 'COPYSYNC_PRO',
    lastBillingEventSeq: null, suspendedAt: null, subscriptionExpiresAt: null, createdAt: new Date(0), updatedAt: new Date(0), ...over,
  });
}

/** Usuário comum; `hidden` = chaves com flag "Só super admin" ligada. */
const USER = { isSuperAdmin: false };
function build(found: Tenant | null, values: Record<string, unknown> = {}, usage = USAGE, rows: TenantProduct[] = [], hidden: string[] = []) {
  const repo = { findById: vi.fn().mockResolvedValue(found) } as unknown as ITenantRepository;
  const readAll = vi.fn().mockResolvedValue(values);
  const read = vi.fn().mockResolvedValue(usage);
  const audience = { isVisible: vi.fn(async (k: string, v: { isSuperAdmin: boolean }) => !hidden.includes(k) || v.isSuperAdmin) };
  return { uc: new GetTenantSubscriptionUseCase(repo, { readAll }, { read }, { findAll: async () => rows }, audience), repo, readAll, read };
}

const item = (out: { limits: { key: string }[] }, key: string) => out.limits.find((l) => l.key === key);

describe('GetTenantSubscriptionUseCase', () => {
  it('tenant inexistente → NotFoundError 404', async () => {
    const { uc } = build(null);
    await expect(uc.execute('t1', USER)).rejects.toBeInstanceOf(NotFoundError);
    await expect(uc.execute('t1', USER)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('consulta as três fontes pelo tenantId', async () => {
    const { uc, repo, readAll, read } = build(tenant());
    await uc.execute('t1', USER);
    expect(repo.findById).toHaveBeenCalledWith('t1');
    expect(readAll).toHaveBeenCalledWith('t1');
    expect(read).toHaveBeenCalledWith('t1');
  });

  it('plano nulo e sem entitlements: tudo ilimitado, sem vencimento', async () => {
    const { uc } = build(tenant({ planSlug: null }));
    const out = await uc.execute('t1', USER);
    expect(out).toMatchObject({ tenantName: 'Loja', planSlug: null, status: 'ACTIVE', suspendedAt: null, expiresAt: null });
    expect(item(out, 'whatsapp_sessions')).toMatchObject({ used: 2, limit: null, enabled: true });
    expect(item(out, 'offer_generations_per_day')).toMatchObject({ kind: 'daily', used: 12, limit: null });
  });

  it('SUSPENDED devolve suspendedAt', async () => {
    const at = new Date('2026-11-01T10:00:00Z');
    const { uc } = build(tenant({ status: 'SUSPENDED', suspendedAt: at }));
    const out = await uc.execute('t1', USER);
    expect(out.status).toBe('SUSPENDED');
    expect(out.suspendedAt).toBe(at);
  });

  it('repassa o vencimento quando o tenant tem', async () => {
    const exp = new Date('2026-12-01T00:00:00Z');
    const { uc } = build(tenant({ subscriptionExpiresAt: exp }));
    expect((await uc.execute('t1', USER)).expiresAt).toBe(exp);
  });

  it('Telegram 0 = bloqueado; limite numérico e feature do snapshot', async () => {
    const { uc } = build(tenant(), { telegram_sessions: 0, whatsapp_sessions: '3', storefront_enabled: true });
    const out = await uc.execute('t1', USER);
    expect(item(out, 'telegram_sessions')).toMatchObject({ channel: 'telegram', used: 0, limit: 0, enabled: false });
    expect(item(out, 'whatsapp_sessions')).toMatchObject({ channel: 'whatsapp', used: 2, limit: 3, enabled: true });
    expect(item(out, 'storefront_enabled')).toMatchObject({ kind: 'feature', used: null, enabled: true });
  });

  it('etiquetas do ML: uso × limite do plano; sem entitlement vale 1', async () => {
    const pro = await build(tenant(), { mercado_livre_affiliate_tags: 2 }).uc.execute('t1', USER);
    expect(item(pro, 'mercado_livre_affiliate_tags')).toMatchObject({ kind: 'count', channel: null, used: 2, limit: 2 });
    const none = await build(tenant({ planSlug: null })).uc.execute('t1', USER);
    expect(item(none, 'mercado_livre_affiliate_tags')).toMatchObject({ limit: 1 });
  });

  it('legado sem linha: products = Afiliados com plano e vencimento do tenant; sem itens do Saver', async () => {
    const exp = new Date('2026-12-01T00:00:00Z');
    const out = await build(tenant({ subscriptionExpiresAt: exp })).uc.execute('t1', USER);
    expect(out.products).toEqual([{ product: 'AFFILIATES', planSlug: 'COPYSYNC_PRO', expiresAt: exp, source: null }]);
    expect(out.limits.some((l) => l.product === 'SAVER')).toBe(false);
  });

  it('só-Saver: products = Saver da linha; itens do Saver presentes', async () => {
    const row = (product: 'AFFILIATES' | 'SAVER', status: 'ACTIVE' | 'INACTIVE', planSlug: string | null): TenantProduct =>
      ({ tenantId: 't1', product, status, planSlug, expiresAt: null, source: 'ADMIN', inactiveSince: null, updatedAt: new Date(0) });
    const out = await build(tenant({ planSlug: null }), {}, USAGE, [row('AFFILIATES', 'INACTIVE', null), row('SAVER', 'ACTIVE', 'SAVER_PRO')]).uc.execute('t1', USER);
    expect(out.products).toEqual([{ product: 'SAVER', planSlug: 'SAVER_PRO', expiresAt: null, source: 'ADMIN' }]);
    expect(out.limits.filter((l) => l.product === 'SAVER').map((l) => l.key)).toContain('saver_groups');
  });
});

describe('GetTenantSubscriptionUseCase — audiência das lojas', () => {
  const KEYS = ['marketplace_kabum_enabled', 'marketplace_magalu_enabled', 'marketplace_aliexpress_enabled'];

  it('flag ligada: usuário comum não recebe o item da loja; demais itens iguais', async () => {
    const shown = await build(tenant(), {}, USAGE, [], []).uc.execute('t1', USER);
    const out = await build(tenant(), {}, USAGE, [], ['marketplace_kabum_enabled']).uc.execute('t1', USER);
    expect(item(out, 'marketplace_kabum_enabled')).toBeUndefined();
    expect(item(out, 'marketplace_shein_enabled')).toBeDefined();
    expect(out.limits.map((l) => l.key)).toEqual(shown.limits.map((l) => l.key).filter((k) => k !== 'marketplace_kabum_enabled'));
  });

  it('super admin recebe os 3 itens com a flag ligada', async () => {
    const out = await build(tenant(), {}, USAGE, [], KEYS).uc.execute('t1', { isSuperAdmin: true });
    for (const k of KEYS) expect(item(out, k)).toBeDefined();
  });
});

describe('GetTenantSubscriptionUseCase — audiência de qualquer chave', () => {
  const IMAGE = ['offer_clean_image_enabled', 'offer_watermark_enabled'];

  it('foto oficial e marca d\'água com flag ligada: somem para usuário comum, ficam para super admin', async () => {
    const user = await build(tenant(), {}, USAGE, [], IMAGE).uc.execute('t1', USER);
    for (const k of IMAGE) expect(item(user, k)).toBeUndefined();
    const admin = await build(tenant(), {}, USAGE, [], IMAGE).uc.execute('t1', { isSuperAdmin: true });
    for (const k of IMAGE) expect(item(admin, k)).toBeDefined();
  });

  it('flag desligada: itens de imagem presentes para usuário comum', async () => {
    const out = await build(tenant(), {}, USAGE, [], []).uc.execute('t1', USER);
    for (const k of IMAGE) expect(item(out, k)).toBeDefined();
  });

  it('caçador com flag ligada também some; audiência sem item (saver) não remove nada', async () => {
    const shown = await build(tenant(), {}, USAGE, [], []).uc.execute('t1', USER);
    const out = await build(tenant(), {}, USAGE, [], ['offer_hunter_enabled', 'saver']).uc.execute('t1', USER);
    expect(out.limits.map((l) => l.key)).toEqual(shown.limits.map((l) => l.key).filter((k) => k !== 'offer_hunter_enabled'));
  });
});
