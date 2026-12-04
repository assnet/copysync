import { WARMER_PLAN_CATALOG, type WarmerPlanCatalogItem } from '@/features/warmer/plans/catalog';

export type WarmerPlanSlug = WarmerPlanCatalogItem['planSlug'];

export const planBySlug = (slug: string | null): WarmerPlanCatalogItem | null =>
  WARMER_PLAN_CATALOG.find((plan) => plan.planSlug === slug) ?? null;

const MAX_EXTRA = 500;

export function parseExtras(text: string): number | null {
  const clean = text.trim();
  return /^\d{1,3}$/.test(clean) && Number(clean) <= MAX_EXTRA ? Number(clean) : null;
}
