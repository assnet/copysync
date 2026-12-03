/**
 * Textos da tela "Assinatura", centralizados até o painel ter uma lib de i18n — mesmas regras de
 * `features/plans/strings.ts`:
 * - chaves semânticas, nunca o texto como chave
 * - frase com variável é função tipada; componente nunca concatena pedaços
 * - sem nome de marca do produto (white label) e sem preço (preço só na vitrine `/affiliates/plans`)
 *
 * As chaves de limite espelham `ENTITLEMENT_KEYS` da API (`api/src/modules/tenants/domain/entitlementKeys.ts`);
 * o teste ao lado trava a lista.
 */
import { PLAN_CATALOG, PLAN_HINTS, type PlanCatalogItem, type PlanSlug } from '@/features/plans/catalog';

export type SubscriptionStatus = 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type SubscriptionChannel = 'whatsapp' | 'telegram';

/** Chaves de entitlement exibidas na tabela de limites (contrato `limits[].key`). */
export const SUBSCRIPTION_LIMIT_KEYS = [
  'whatsapp_sessions',
  'telegram_sessions',
  'monitored_groups',
  'broadcast_groups',
  'telegram_monitored_groups',
  'telegram_broadcast_groups',
  'mention_all_enabled',
  'offer_generations_per_day',
  'marketplace_extension',
  'ai_rewrite_enabled',
  'ai_requests_per_day',
  'cross_session_dispatch',
  'link_rotations',
  'link_rotation_groups',
  'telegram_link_rotations',
  'telegram_link_rotation_groups',
  'storefront_enabled',
  'offer_story_enabled',
  'enrich_link_only_enabled',
  'capture_outside_window_enabled',
  'marketplace_shein_enabled',
  'marketplace_kabum_enabled',
  'marketplace_magalu_enabled',
  'marketplace_aliexpress_enabled',
  'mercado_livre_affiliate_tags',
  'offer_hunter_enabled',
  'offer_hunter_finds_per_day',
  'offer_clean_image_enabled',
  'offer_watermark_enabled',
  'saver_groups',
  'saver_contacts',
  'saver_group_scans_per_day',
  'saver_auto_refresh_enabled',
  'warmer_numbers',
] as const;

export type SubscriptionLimitKey = (typeof SUBSCRIPTION_LIMIT_KEYS)[number];

type CatalogLimitField = keyof PlanCatalogItem['limits'];

/**
 * Menor plano que libera cada chave. Numérica com par em `catalog.ts` → derivada dos `limits` do
 * catálogo (primeiro plano com valor > 0); booleana ou fora da vitrine → plano fixo (espelha `PLAN_PRESETS`).
 */
const CATALOG_FIELD: Partial<Record<SubscriptionLimitKey, CatalogLimitField>> = {
  whatsapp_sessions: 'whatsappSessions',
  telegram_sessions: 'telegramSessions',
  monitored_groups: 'monitoredGroups',
  broadcast_groups: 'broadcastGroups',
  telegram_monitored_groups: 'telegramMonitoredGroups',
  telegram_broadcast_groups: 'telegramBroadcastGroups',
  link_rotations: 'linkRotations',
  link_rotation_groups: 'linkRotationGroups',
  telegram_link_rotations: 'telegramLinkRotations',
  telegram_link_rotation_groups: 'telegramLinkRotationGroups',
  mercado_livre_affiliate_tags: 'mercadoLivreTags',
};

const FIXED_MIN_PLAN: Partial<Record<SubscriptionLimitKey, PlanSlug>> = {
  mention_all_enabled: 'pro',
  storefront_enabled: 'pro',
  cross_session_dispatch: 'max',
  offer_story_enabled: 'max',
  enrich_link_only_enabled: 'pro',
  capture_outside_window_enabled: 'max',
  marketplace_shein_enabled: 'max',
  marketplace_kabum_enabled: 'max',
  marketplace_magalu_enabled: 'max',
  marketplace_aliexpress_enabled: 'max',
  offer_hunter_enabled: 'max',
  offer_hunter_finds_per_day: 'max',
  offer_clean_image_enabled: 'pro',
  offer_watermark_enabled: 'max',
  ai_rewrite_enabled: 'pro',
  marketplace_extension: 'lite',
  offer_generations_per_day: 'lite',
  ai_requests_per_day: 'pro',
};

/**
 * Chaves do Saver: o catálogo de Afiliados não se aplica. Menor tier que libera, espelho de
 * `SAVER_PLAN_PRESETS` da API (só a renovação automática fica fora do LITE).
 */
export const SAVER_MIN_TIER: Readonly<Record<string, 'LITE' | 'PRO' | 'MAX'>> = {
  saver_groups: 'LITE',
  saver_contacts: 'LITE',
  saver_group_scans_per_day: 'LITE',
  saver_auto_refresh_enabled: 'PRO',
};

/** Chaves do Aquecedor: menor tier que libera, espelho de `WARMER_PLAN_PRESETS` da API. */
export const WARMER_MIN_TIER: Readonly<Record<string, 'LITE' | 'PRO' | 'MAX'>> = {
  warmer_numbers: 'LITE',
};

/** Menor plano do catálogo de Afiliados que libera a chave, ou `null` se nenhum libera (chave do Saver ou do Aquecedor = `null`). */
export function minPlanFor(key: SubscriptionLimitKey): PlanCatalogItem | null {
  const field = CATALOG_FIELD[key];
  if (field) return PLAN_CATALOG.find((p) => p.limits[field] > 0) ?? null;
  const slug = FIXED_MIN_PLAN[key];
  return PLAN_CATALOG.find((p) => p.slug === slug) ?? null;
}

/** Nome de vitrine do plano pelo slug (`null` = sem plano). */
export function planNameOf(slug: PlanSlug | null): string | null {
  return PLAN_CATALOG.find((p) => p.slug === slug)?.name ?? null;
}

const count = (n: number) => n.toLocaleString('pt-BR');

export const subscriptionStrings = {
  menuLabel: 'Assinatura',

  page: {
    title: 'Assinatura',
    subtitle: 'Seu plano, a situação da assinatura e quanto você já usa de cada limite.',
    loadError: 'Não foi possível carregar a sua assinatura.',
    retry: 'Tentar de novo',
  },

  plan: {
    eyebrow: 'Plano atual',
    noPlan: 'Sem plano',
    noPlanTagline: 'Escolha um plano para liberar sessões, grupos e links.',
    tenantLabel: 'Conta',
    /** Cartão de produto que não é Afiliados: "Plano atual · Saver". */
    productEyebrow: (product: string) => `Plano atual · ${product}`,
    /** Nome do plano no cartão do produto: "Saver PRO". */
    productPlanName: (product: string, tier: string) => `${product} ${tier}`,
  },

  status: {
    label: 'Situação da assinatura',
    ACTIVE: 'Ativa',
    SUSPENDED: 'Suspensa',
    CANCELLED: 'Cancelada',
    noPlan: 'Sem plano',
  } satisfies Record<SubscriptionStatus | 'noPlan' | 'label', string>,

  expiry: {
    /** `date` já formatada em data local pelo componente (`Intl.DateTimeFormat`). */
    renewsOn: (date: string) => `Renova em ${date}`,
    expiredOn: (date: string) => `Venceu em ${date}`,
    suspendedOn: (date: string) => `Suspensa desde ${date}`,
  },

  /** Sem plano ativo: assinar. Com plano ativo: trocar (mesmo texto em todo produto). */
  cta: {
    label: 'Ver planos e assinar',
    tooltip: 'Escolha o plano e o período antes de seguir para o pagamento seguro.',
    changeLabel: 'Trocar de plano',
    changeTooltip: 'Compare os planos e mude quando quiser. O seu plano atual aparece destacado.',
    /** OPERATOR não assina (D4). */
    operatorHint: 'Para mudar de plano, fale com o administrador da conta.',
  },

  /** Aviso quando o tenant está com pendência (SUB-09). */
  pending: {
    SUSPENDED: {
      title: 'Assinatura suspensa',
      description: 'Há uma pendência no pagamento e os recursos estão pausados. Regularize para voltar a monitorar e disparar.',
    },
    CANCELLED: {
      title: 'Assinatura cancelada',
      description: 'Sua assinatura foi cancelada e os recursos estão pausados. Escolha um plano para voltar a usar.',
    },
    redirected: 'Você foi trazido para cá porque a assinatura precisa de atenção.',
  },

  limits: {
    title: 'Limites do plano',
    /** Título da tabela quando há mais de um produto: "Limites do plano Saver". */
    productTitle: (product: string) => `Limites do plano ${product}`,
    channelTabsLabel: 'Canal',
    general: 'Recursos gerais',
    column: { resource: 'Recurso', usage: 'Uso', limit: 'Limite' },
    unlimited: 'Ilimitado',
    included: 'Incluso',
    notIncluded: 'Não incluso',
    today: 'hoje',
    /** "3 de 10". */
    usage: (used: number, limit: number) => `${count(used)} de ${count(limit)}`,
    /** "3 de 10 hoje". */
    usageToday: (used: number, limit: number) => `${count(used)} de ${count(limit)} hoje`,
    /** Uso sem limite: "3 em uso" / "3 hoje". */
    usageUnlimited: (used: number) => `${count(used)} em uso`,
    usageUnlimitedToday: (used: number) => `${count(used)} hoje`,
    /** Item sem contador de uso na API: só o limite vale. */
    usageUnavailable: '—',
    /** Barra de uso (leitor de tela). */
    usageAria: (label: string, used: number, limit: number) => `${label}: ${count(used)} de ${count(limit)}`,
    /** "A partir do PRO" — nome vindo do `PLAN_CATALOG`. */
    availableFrom: (planName: string) => `A partir do ${planName}`,
  },

  channel: {
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
  } satisfies Record<SubscriptionChannel, string>,

  /** Rótulo e Tooltip de cada limite. */
  limit: {
    whatsapp_sessions: { label: 'Sessões', hint: 'Números de WhatsApp conectados ao mesmo tempo.' },
    telegram_sessions: { label: 'Sessões', hint: 'Contas do Telegram conectadas ao mesmo tempo.' },
    monitored_groups: { label: 'Grupos monitorados', hint: PLAN_HINTS.monitoredGroups },
    broadcast_groups: { label: 'Grupos de disparo', hint: PLAN_HINTS.broadcastGroups },
    telegram_monitored_groups: { label: 'Grupos e canais monitorados', hint: PLAN_HINTS.telegramGroupsChannels },
    telegram_broadcast_groups: { label: 'Grupos e canais de disparo', hint: PLAN_HINTS.broadcastGroups },
    link_rotations: { label: 'Links no Gestor de Links', hint: PLAN_HINTS.linkRotation },
    link_rotation_groups: { label: 'Grupos por link', hint: 'Quantos grupos cada link do Gestor de Links pode distribuir.' },
    telegram_link_rotations: { label: 'Links no Gestor de Links', hint: PLAN_HINTS.telegramLinkRotation },
    telegram_link_rotation_groups: { label: 'Grupos e canais por link', hint: 'Quantos grupos e canais cada link do Gestor de Links pode distribuir.' },
    offer_generations_per_day: { label: 'Ofertas geradas', hint: 'Ofertas criadas no gerador por dia. O contador zera à meia-noite.' },
    ai_requests_per_day: { label: 'Pedidos de IA', hint: 'Textos reescritos pela IA por dia. O contador zera à meia-noite.' },
    mention_all_enabled: { label: 'Menção a todos', hint: PLAN_HINTS.mentionAll },
    marketplace_extension: { label: 'Extensão do navegador', hint: 'Gere ofertas direto da página do produto na Shopee, Amazon e Mercado Livre.' },
    ai_rewrite_enabled: { label: 'Reescrita com IA', hint: PLAN_HINTS.aiRewrite },
    cross_session_dispatch: { label: 'Cross Session', hint: PLAN_HINTS.crossSession },
    storefront_enabled: { label: 'Página de Ofertas', hint: PLAN_HINTS.storefront },
    offer_story_enabled: { label: 'Story de Oferta', hint: 'Arte da oferta pronta para os stories do Instagram.' },
    enrich_link_only_enabled: { label: 'Oferta montada a partir só do link', hint: PLAN_HINTS.enrichLinkOnly },
    capture_outside_window_enabled: { label: 'Captura fora do horário', hint: PLAN_HINTS.captureOutsideWindow },
    marketplace_shein_enabled: { label: 'Afiliado Shein', hint: PLAN_HINTS.sheinAffiliate },
    marketplace_kabum_enabled: { label: 'Afiliado Kabum', hint: 'Ofertas da Kabum com o seu link de afiliado, no gerador e no monitoramento.' },
    marketplace_magalu_enabled: { label: 'Afiliado Magalu', hint: 'Ofertas da Magalu com o link da sua loja, no gerador e no monitoramento.' },
    marketplace_aliexpress_enabled: { label: 'Afiliado AliExpress', hint: 'Ofertas do AliExpress com o seu link de afiliado, no gerador e no monitoramento.' },
    offer_hunter_enabled: {
      label: 'Caçador de Ofertas',
      hint: 'Procura sozinho as ofertas da Shein com melhor comissão e chance de venda e envia as melhores para um grupo.',
    },
    offer_hunter_finds_per_day: {
      label: 'Ofertas garimpadas',
      hint: 'Ofertas escolhidas pelo Caçador de Ofertas por dia. O contador zera à meia-noite.',
    },
    offer_clean_image_enabled: {
      label: 'Foto oficial do produto',
      hint: 'No monitoramento, a foto que veio do grupo é trocada pela foto oficial do produto na loja.',
    },
    offer_watermark_enabled: {
      label: "Marca d'água própria",
      hint: 'Seu logo, o nome da sua marca ou os dois sobre a foto de toda oferta enviada aos grupos.',
    },
    mercado_livre_affiliate_tags: {
      label: 'Etiquetas do Mercado Livre',
      hint: 'Etiquetas da sua conta de afiliado aceitas nos links, contando a principal.',
    },
    saver_groups: { label: 'Grupos salvos', hint: 'Grupos de onde os contatos são guardados.' },
    saver_contacts: { label: 'Contatos guardados', hint: 'Total de contatos guardados a partir dos seus grupos.' },
    saver_group_scans_per_day: { label: 'Leituras de grupo', hint: 'Leituras dos membros dos grupos por dia. O contador zera à meia-noite.' },
    saver_auto_refresh_enabled: { label: 'Atualização automática', hint: 'Os grupos salvos são lidos de novo sozinhos, sem você pedir.' },
    warmer_numbers: { label: 'Números aquecendo', hint: 'Números de WhatsApp que podem aquecer ao mesmo tempo, já somados os números extras.' },
  } satisfies Record<SubscriptionLimitKey, { label: string; hint: string }>,
};
