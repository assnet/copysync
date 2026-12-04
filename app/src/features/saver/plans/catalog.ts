/**
 * Vitrine de planos do Saver (fonte: `.specs/features/saver/design.md` §2.1 e `docs/produto-roadmap.md`).
 * Preço é texto de marketing, nunca regra nem banco: o sistema guarda só `planSlug` e entitlements.
 * Limites espelham `SAVER_PLAN_PRESETS` da API (`api/src/modules/tenants/domain/planPresets.ts`);
 * o teste ao lado trava os dois.
 */
import { REDIRECT_PUBLIC_PATH } from '@/features/redirectLinks/strings';

export type SaverPlanTier = 'lite' | 'pro' | 'max';
export type SaverBillingPeriod = 'monthly' | 'annual';

export interface SaverPlanCatalogItem {
  tier: SaverPlanTier;
  /** Slug interno da API (`SAVER_PRO`…), para destacar o plano atual. */
  planSlug: 'SAVER_LITE' | 'SAVER_PRO' | 'SAVER_MAX';
  name: string;
  tagline: string;
  /** R$/mês no mensal. */
  price: number;
  /** Parcela do anual no cartão em 12x (R$), igual ao checkout da Cakto. */
  priceAnnualMonthly: number;
  /** Anual à vista (1x) no checkout da Cakto (R$); a Cakto repassa a tarifa do parcelamento. */
  priceAnnualCash: number;
  recommended?: boolean;
  limits: {
    /** `null` = ilimitado. */
    groups: number | null;
    /** Contatos distintos guardados; `null` = ilimitado. */
    contacts: number | null;
    /** Leituras de grupo em 24 h (proteção do número, não limite comercial). */
    groupScansPerDay: number;
    whatsappSessions: number;
    autoRefresh: boolean;
  };
  fit: string;
}

export const SAVER_PLAN_CATALOG: readonly SaverPlanCatalogItem[] = [
  {
    tier: 'lite',
    planSlug: 'SAVER_LITE',
    name: 'LITE',
    tagline: 'Para salvar os contatos dos seus primeiros grupos',
    price: 29.9,
    priceAnnualMonthly: 23.9,
    priceAnnualCash: 231.38,
    limits: { groups: 10, contacts: 10_000, groupScansPerDay: 20, whatsappSessions: 1, autoRefresh: false },
    fit: 'quem tem poucos grupos e quer a lista em mãos.',
  },
  {
    tier: 'pro',
    planSlug: 'SAVER_PRO',
    name: 'PRO',
    tagline: 'Para quem cuida de vários grupos todo dia',
    price: 39.9,
    priceAnnualMonthly: 32.9,
    priceAnnualCash: 318.45,
    recommended: true,
    limits: { groups: 50, contacts: 50_000, groupScansPerDay: 100, whatsappSessions: 1, autoRefresh: true },
    fit: 'quem precisa da lista sempre atualizada.',
  },
  {
    tier: 'max',
    planSlug: 'SAVER_MAX',
    name: 'MAX',
    tagline: 'Para operações com muitos grupos e dois números',
    price: 49.9,
    priceAnnualMonthly: 39.9,
    priceAnnualCash: 386.3,
    limits: { groups: null, contacts: null, groupScansPerDay: 500, whatsappSessions: 2, autoRefresh: true },
    fit: 'quem não quer pensar em limite de grupos ou de contatos.',
  },
];

/**
 * Link de compra do plano×período: link de redirecionamento da plataforma (`/redirect/saver-<tier>-<mensal|anual>`,
 * migration `add_saver_checkout_redirect_links`). O super admin troca o destino em Plataforma → Links de
 * redirecionamento sem deploy (docs/redirect-links.md).
 */
export function saverCheckoutPath(tier: SaverPlanTier, period: SaverBillingPeriod): string {
  return `${REDIRECT_PUBLIC_PATH}/saver-${tier}-${period === 'annual' ? 'anual' : 'mensal'}`;
}

/** R$/mês exibido no período; no anual, a parcela em 12x. */
export function saverPriceFor(plan: SaverPlanCatalogItem, period: SaverBillingPeriod): number {
  return period === 'annual' ? plan.priceAnnualMonthly : plan.price;
}

/** Total do anual em 12x no cartão (R$), sem erro de ponto flutuante. À vista: `priceAnnualCash`. */
export function saverAnnualTotal(plan: SaverPlanCatalogItem): number {
  return Math.round(plan.priceAnnualMonthly * 12 * 100) / 100;
}

/**
 * Economia do anual contra o mensal, pela parcela em 12x (o menor desconto dos dois jeitos de pagar o ano).
 * `percent` arredonda para baixo: o selo nunca anuncia mais do que o plano entrega.
 */
export function saverAnnualSavings(plan: SaverPlanCatalogItem): { perMonth: number; percent: number } {
  const perMonth = Math.max(0, Math.round((plan.price - plan.priceAnnualMonthly) * 100) / 100);
  return { perMonth, percent: Math.floor((perMonth / plan.price) * 100) };
}

/** Maior desconto do anual entre os planos, para o selo "até −N%" do seletor. */
export function saverMaxAnnualDiscountPercent(catalog: readonly SaverPlanCatalogItem[] = SAVER_PLAN_CATALOG): number {
  return Math.max(0, ...catalog.map((plan) => saverAnnualSavings(plan).percent));
}

export function saverPlanBySlug(planSlug: string | null | undefined): SaverPlanCatalogItem | undefined {
  return SAVER_PLAN_CATALOG.find((p) => p.planSlug === planSlug);
}
