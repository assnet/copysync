import { describe, expect, it } from 'vitest';
import { ENTITLEMENT_KEYS } from '../entitlementKeys';
import { buildSubscriptionLimits, SUBSCRIPTION_HIDDEN_KEYS, SUBSCRIPTION_LIMIT_ITEMS, type SubscriptionUsage } from './subscriptionLimits';

const usage: SubscriptionUsage = {
  sessions: { whatsapp: 2, telegram: 0 },
  monitoredGroups: { whatsapp: 3, telegram: 1 },
  broadcastGroups: { whatsapp: 7, telegram: 4 },
  linkRotations: { whatsapp: 1, telegram: 0 },
  offerGenerationsToday: 12,
  offerHunterFindsToday: 4,
  aiRequestsToday: null,
  mercadoLivreAffiliateTags: 2,
  saverGroups: 3,
  saverContacts: 120,
  saverGroupScans: 4,
  warmerNumbers: 2,
};

const byKey = (items: ReturnType<typeof buildSubscriptionLimits>) => Object.fromEntries(items.map((i) => [i.key, i]));

describe('subscriptionLimits', () => {
  it('toda chave de ENTITLEMENT_KEYS tem decisão (exibida uma vez ou oculta)', () => {
    const shown = SUBSCRIPTION_LIMIT_ITEMS.map((i) => i.key);
    expect(new Set(shown).size).toBe(shown.length);
    expect([...shown, ...SUBSCRIPTION_HIDDEN_KEYS].sort()).toEqual(Object.values(ENTITLEMENT_KEYS).sort());
  });

  it('canal e kind por chave', () => {
    const m = Object.fromEntries(SUBSCRIPTION_LIMIT_ITEMS.map((i) => [i.key, i]));
    expect(m.whatsapp_sessions).toMatchObject({ channel: 'whatsapp', kind: 'count' });
    expect(m.telegram_broadcast_groups).toMatchObject({ channel: 'telegram', kind: 'count' });
    expect(m.offer_generations_per_day).toMatchObject({ channel: null, kind: 'daily' });
    expect(m.storefront_enabled).toMatchObject({ channel: null, kind: 'feature' });
    expect(m.mercado_livre_affiliate_tags).toMatchObject({ channel: null, kind: 'count' });
  });

  it('achados do caçador: usado = contagem do dia', () => {
    expect(byKey(buildSubscriptionLimits({ offer_hunter_finds_per_day: 10 }, usage)).offer_hunter_finds_per_day)
      .toMatchObject({ used: 4, limit: 10 });
  });

  it('etiquetas do ML: uso do contador; ausente/lixo vale 1 (nunca sem limite); valor do plano', () => {
    const empty = byKey(buildSubscriptionLimits({}, usage));
    expect(empty.mercado_livre_affiliate_tags).toMatchObject({ used: 2, limit: 1, enabled: true });
    expect(byKey(buildSubscriptionLimits({ mercado_livre_affiliate_tags: 'x' }, usage)).mercado_livre_affiliate_tags.limit).toBe(1);
    expect(byKey(buildSubscriptionLimits({ mercado_livre_affiliate_tags: 10 }, usage)).mercado_livre_affiliate_tags)
      .toMatchObject({ used: 2, limit: 10, enabled: true });
  });

  it('achados do caçador: ausente/lixo vale 0 (nunca sem limite); valor do plano; feature ausente = desligada', () => {
    const empty = byKey(buildSubscriptionLimits({}, usage));
    expect(empty.offer_hunter_finds_per_day).toMatchObject({ kind: 'daily', used: 4, limit: 0, enabled: false });
    expect(empty.offer_hunter_enabled.enabled).toBe(false);
    expect(byKey(buildSubscriptionLimits({ offer_hunter_finds_per_day: 'x' }, usage)).offer_hunter_finds_per_day.limit).toBe(0);
    const max = byKey(buildSubscriptionLimits({ offer_hunter_finds_per_day: 10, offer_hunter_enabled: true }, usage));
    expect(max.offer_hunter_finds_per_day).toMatchObject({ limit: 10, enabled: true });
    expect(max.offer_hunter_enabled.enabled).toBe(true);
  });

  it('snapshot vazio: numérico ilimitado, feature desligada salvo mention_all/ai_rewrite', () => {
    const r = byKey(buildSubscriptionLimits({}, usage));
    expect(r.whatsapp_sessions).toMatchObject({ used: 2, limit: null, enabled: true });
    expect(r.telegram_monitored_groups).toMatchObject({ used: 1, limit: null, enabled: true });
    expect(r.link_rotation_groups).toMatchObject({ used: null, limit: null });
    expect(r.offer_generations_per_day).toMatchObject({ used: 12, limit: null, enabled: true });
    expect(r.ai_requests_per_day).toMatchObject({ used: null, limit: null });
    expect(r.cross_session_dispatch).toMatchObject({ used: null, limit: null, enabled: false });
    expect(r.storefront_enabled.enabled).toBe(false);
    expect(r.offer_story_enabled.enabled).toBe(false);
    expect(r.marketplace_extension.enabled).toBe(false);
    expect(r.mention_all_enabled.enabled).toBe(true);
    expect(r.ai_rewrite_enabled.enabled).toBe(true);
  });

  it('valores explícitos: 0 bloqueia, string numérica e booleana aceitas, lixo = ausente', () => {
    const r = byKey(
      buildSubscriptionLimits(
        {
          telegram_sessions: 0,
          whatsapp_sessions: '3',
          broadcast_groups: 'abc',
          monitored_groups: null,
          mention_all_enabled: false,
          ai_rewrite_enabled: 'FALSE',
          cross_session_dispatch: 'true',
          storefront_enabled: true,
          offer_story_enabled: 'sim',
        },
        usage,
      ),
    );
    expect(r.telegram_sessions).toMatchObject({ used: 0, limit: 0, enabled: false });
    expect(r.whatsapp_sessions).toMatchObject({ limit: 3, enabled: true });
    expect(r.broadcast_groups).toMatchObject({ used: 7, limit: null, enabled: true });
    expect(r.monitored_groups.limit).toBeNull();
    expect(r.mention_all_enabled.enabled).toBe(false);
    expect(r.ai_rewrite_enabled.enabled).toBe(false);
    expect(r.cross_session_dispatch.enabled).toBe(true);
    expect(r.storefront_enabled.enabled).toBe(true);
    expect(r.offer_story_enabled.enabled).toBe(false);
  });

  it('produto por chave: sessões compartilhadas (null), Saver próprio, resto Afiliados', () => {
    const m = Object.fromEntries(SUBSCRIPTION_LIMIT_ITEMS.map((i) => [i.key, i.product]));
    expect(m.whatsapp_sessions).toBeNull();
    expect(m.telegram_sessions).toBeNull();
    expect(m.monitored_groups).toBe('AFFILIATES');
    expect(m.storefront_enabled).toBe('AFFILIATES');
    expect(m.saver_groups).toBe('SAVER');
    expect(m.saver_auto_refresh_enabled).toBe('SAVER');
  });

  it('itens do Saver só com o produto; ausente = 0/desligado, null = ilimitado', () => {
    expect(buildSubscriptionLimits({}, usage).some((i) => i.product === 'SAVER')).toBe(false);
    expect(buildSubscriptionLimits({}, usage, ['AFFILIATES', 'CHAT']).some((i) => i.product === 'SAVER')).toBe(false);
    const r = byKey(buildSubscriptionLimits({ saver_contacts: null, saver_group_scans_per_day: 20 }, usage, ['SAVER']));
    expect(r.saver_groups).toMatchObject({ kind: 'count', used: 3, limit: 0, enabled: false });
    expect(r.saver_contacts).toMatchObject({ used: 120, limit: null, enabled: true });
    expect(r.saver_group_scans_per_day).toMatchObject({ kind: 'daily', used: 4, limit: 20, enabled: true });
    expect(r.saver_auto_refresh_enabled).toMatchObject({ used: null });
    expect(r.saver_auto_refresh_enabled).toMatchObject({ kind: 'feature', enabled: false });
  });

  it('vagas do Aquecedor só com o produto: plano + extras; ausente, null ou negativo = 0, nunca ilimitado', () => {
    expect(buildSubscriptionLimits({ warmer_numbers: 5 }, usage, ['AFFILIATES', 'CHAT', 'SAVER']).some((i) => i.product === 'WARMER')).toBe(false);
    const limitOf = (values: Record<string, unknown>) => byKey(buildSubscriptionLimits(values, usage, ['WARMER'])).warmer_numbers;
    expect(limitOf({})).toMatchObject({ kind: 'count', product: 'WARMER', used: null, limit: 0, enabled: false });
    expect(limitOf({ warmer_numbers: null })).toMatchObject({ limit: 0, enabled: false });
    expect(limitOf({ warmer_numbers: 5 })).toMatchObject({ limit: 5, used: 2 });
    expect(limitOf({ warmer_numbers: 5, warmer_extra_numbers: 3 })).toMatchObject({ limit: 8, enabled: true });
    expect(limitOf({ warmer_numbers: 5, warmer_extra_numbers: -3 }).limit).toBe(5);
  });
});
