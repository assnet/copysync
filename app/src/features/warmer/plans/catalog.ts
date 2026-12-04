/**
 * Vitrine de planos do Aquecedor de Chip (fonte: `.specs/features/chip-warmer/context.md` D1 e
 * `docs/produto-roadmap.md`). Preço é texto de marketing, nunca regra nem banco.
 * `numbers` espelha `WARMER_PLAN_PRESETS` da API; o teste ao lado trava os dois. É o padrão: a vitrine mostra o
 * limite gravado (`GET /warmer/plans`, editável em `/admin/plan-entitlements`) por cima dele, com `withWarmerPlanLimits`.
 */
import { REDIRECT_PUBLIC_PATH } from '@/features/redirectLinks/strings';
import type { WarmerPlanLimits } from '../types';

export type WarmerPlanTier = 'lite' | 'pro' | 'max';
export type WarmerBillingPeriod = 'monthly' | 'annual';

export interface WarmerPlanCatalogItem {
  tier: WarmerPlanTier;
  /** Slug interno da API, para destacar o plano atual. */
  planSlug: 'WARMER_LITE' | 'WARMER_PRO' | 'WARMER_MAX';
  name: string;
  tagline: string;
  /** R$/mês no mensal. */
  price: number;
  /** Parcela do anual no cartão em 12x (R$), igual ao checkout da Cakto. */
  priceAnnualMonthly: number;
  /** Anual à vista (1x) no checkout da Cakto (R$); a Cakto repassa a tarifa do parcelamento. */
  priceAnnualCash: number;
  recommended?: boolean;
  /** Números aquecendo ao mesmo tempo. */
  numbers: number;
  fit: string;
}

export const WARMER_PLAN_CATALOG: readonly WarmerPlanCatalogItem[] = [
  {
    tier: 'lite',
    planSlug: 'WARMER_LITE',
    name: 'LITE',
    tagline: 'Para preparar o seu primeiro número',
    price: 29.9,
    priceAnnualMonthly: 19.9,
    priceAnnualCash: 192.67,
    numbers: 1,
    fit: 'quem acabou de ativar um chip.',
  },
  {
    tier: 'pro',
    planSlug: 'WARMER_PRO',
    name: 'PRO',
    tagline: 'Para quem trabalha com vários números',
    price: 119,
    priceAnnualMonthly: 89.9,
    priceAnnualCash: 870.4,
    recommended: true,
    numbers: 5,
    fit: 'quem divide o trabalho entre alguns números.',
  },
  {
    tier: 'max',
    planSlug: 'WARMER_MAX',
    name: 'MAX',
    tagline: 'Para operações com muitos números',
    price: 299,
    priceAnnualMonthly: 223.5,
    priceAnnualCash: 2163.9,
    numbers: 15,
    fit: 'quem ativa chips novos com frequência.',
  },
];

/**
 * Catálogo com o limite gravado por cima. Plano sem leitura (ou com leitura fora do contrato) fica com o padrão do
 * catálogo; nome, preço e textos nunca vêm da API. `live` null = carregando ou leitura falhou.
 */
export function withWarmerPlanLimits(
  live: readonly WarmerPlanLimits[] | null | undefined,
  catalog: readonly WarmerPlanCatalogItem[] = WARMER_PLAN_CATALOG,
): readonly WarmerPlanCatalogItem[] {
  if (!Array.isArray(live)) return catalog;
  return catalog.map((plan) => {
    const numbers = live.find((p) => p?.planSlug === plan.planSlug)?.numbers;
    return typeof numbers === 'number' && Number.isInteger(numbers) && numbers >= 0 ? { ...plan, numbers } : plan;
  });
}

/** Número extra em qualquer plano (R$/mês por número); contratado pelo suporte. */
export const WARMER_EXTRA_NUMBER_PRICE = 24.9;

/** Link de compra do plano no período, em `/redirect/warmer-<tier>-<mensal|anual>` (migration `add_warmer_checkout_redirect_links`, docs/redirect-links.md). */
export function warmerCheckoutPath(tier: WarmerPlanTier, period: WarmerBillingPeriod): string {
  return `${REDIRECT_PUBLIC_PATH}/warmer-${tier}-${period === 'annual' ? 'anual' : 'mensal'}`;
}

/** R$/mês exibido no período; no anual, a parcela em 12x. */
export function warmerPriceFor(plan: WarmerPlanCatalogItem, period: WarmerBillingPeriod): number {
  return period === 'annual' ? plan.priceAnnualMonthly : plan.price;
}

/**
 * Economia do anual contra o mensal, pela parcela em 12x (o menor desconto dos dois jeitos de pagar o ano).
 * `percent` arredonda para baixo: o selo nunca anuncia mais do que o plano entrega.
 */
export function warmerAnnualSavings(plan: WarmerPlanCatalogItem): { perMonth: number; percent: number } {
  const perMonth = Math.round((plan.price - plan.priceAnnualMonthly) * 100) / 100;
  return { perMonth, percent: Math.floor((perMonth / plan.price) * 100) };
}

/** Maior desconto do anual entre os planos, para o selo "até −N%" do seletor. */
export function warmerMaxAnnualDiscountPercent(catalog: readonly WarmerPlanCatalogItem[] = WARMER_PLAN_CATALOG): number {
  return Math.max(0, ...catalog.map((plan) => warmerAnnualSavings(plan).percent));
}
