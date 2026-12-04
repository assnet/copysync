import { useProductPlanSlug } from '@/features/subscription/useProductPlanSlug';

/** Plano Saver atual do tenant, para destacar o cartão. */
export function useSaverCurrentPlan(): string | null {
  return useProductPlanSlug('SAVER');
}
