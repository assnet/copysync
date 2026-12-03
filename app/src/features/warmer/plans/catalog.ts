/**
 * Vitrine de planos do Aquecedor de Chip (fonte: `.specs/features/chip-warmer/context.md` D1 e
 * `docs/produto-roadmap.md`). Preço é texto de marketing, nunca regra nem banco.
 * `numbers` espelha `WARMER_PLAN_PRESETS` da API; o teste ao lado trava os dois.
 */
import { REDIRECT_PUBLIC_PATH } from '@/features/redirectLinks/strings';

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
  /** Total do anual (R$), cobrado de uma vez. */
  priceAnnual: number;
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
    priceAnnual: 238.9,
    numbers: 1,
    fit: 'quem acabou de ativar um chip.',
  },
  {
    tier: 'pro',
    planSlug: 'WARMER_PRO',
    name: 'PRO',
    tagline: 'Para quem trabalha com vários números',
    price: 119,
    priceAnnual: 1074,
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
    priceAnnual: 2682,
    numbers: 15,
    fit: 'quem ativa chips novos com frequência.',
  },
];

/** Número extra em qualquer plano (R$/mês por número); contratado pelo suporte. */
export const WARMER_EXTRA_NUMBER_PRICE = 24.9;

/**
 * Venda aberta? Os links `/redirect/warmer-*` ainda não têm destino (ofertas a criar na Cakto): com `false` o botão
 * mostra "Em breve" em vez de levar a "Link indisponível". Trocar para `true` quando os seis links existirem e estiverem ativos.
 */
export const WARMER_CHECKOUT_ENABLED: boolean = false;

/** Link de compra do plano no período, em `/redirect/warmer-<tier>-<mensal|anual>` (docs/redirect-links.md). */
export function warmerCheckoutPath(tier: WarmerPlanTier, period: WarmerBillingPeriod): string {
  return `${REDIRECT_PUBLIC_PATH}/warmer-${tier}-${period === 'annual' ? 'anual' : 'mensal'}`;
}

/** R$/mês exibido no período; no anual, o equivalente mensal arredondado ao centavo. */
export function warmerPriceFor(plan: WarmerPlanCatalogItem, period: WarmerBillingPeriod): number {
  return period === 'annual' ? Math.round((plan.priceAnnual / 12) * 100) / 100 : plan.price;
}
