import type { PlanPresetValue } from '../planPresets';
import type { AnyPlanSlug } from '../planCatalog';

export interface PlanEntitlementPresetRow {
  planSlug: string;
  key: string;
  /** JSON da coluna já como valor de domínio; JSON que não é boolean/number vira `null`. */
  value: PlanPresetValue;
  /** A linha existe com JSON `null` explícito (ilimitado nas chaves que aceitam); distingue de valor inválido. */
  explicitNull?: boolean;
}

export interface SetPlanEntitlementInput {
  /** Afiliados ou produto novo (`ALL_PLAN_SLUGS`). */
  planSlug: AnyPlanSlug;
  key: string;
  value: PlanPresetValue;
}

/** Presets de entitlement por plano (`plan_entitlement_presets`). */
export interface IPlanEntitlementPresetRepository {
  listByKeys(keys: readonly string[]): Promise<PlanEntitlementPresetRow[]>;
  /**
   * Contas que a propagação de cada plano alcança (mesmo critério de `setForPlan`): Afiliados por
   * `Tenant.planSlug`; produto novo por linha ativa de `tenant_products`. Plano sem conta fica de fora.
   */
  countTenantsByPlan(): Promise<Record<string, number>>;
  /**
   * Grava o preset e propaga o valor para `tenant_entitlements` na mesma transação: plano de Afiliados =
   * tenants com esse `Tenant.planSlug`; produto novo = linha ativa de `tenant_products` com o plano (chave
   * compartilhada só pelo merge). Devolve quantos tenants foram alcançados.
   */
  setForPlan(input: SetPlanEntitlementInput): Promise<{ tenantsUpdated: number }>;
}
