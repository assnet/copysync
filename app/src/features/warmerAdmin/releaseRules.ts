import { WARMER_PLAN_CATALOG, type WarmerPlanCatalogItem } from '@/features/warmer/plans/catalog';

export type WarmerPlanSlug = WarmerPlanCatalogItem['planSlug'];

/** A API devolve as vagas do plano, não o nome: vale o plano da vitrine com a mesma quantidade. */
export const planByNumbers = (numbers: number): WarmerPlanCatalogItem | null =>
  WARMER_PLAN_CATALOG.find((plan) => plan.numbers === numbers) ?? null;

const MAX_EXTRA = 500;

export function parseExtras(text: string): number | null {
  const clean = text.trim();
  return /^\d{1,3}$/.test(clean) && Number(clean) <= MAX_EXTRA ? Number(clean) : null;
}
