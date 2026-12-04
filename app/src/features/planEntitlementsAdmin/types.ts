/** Slugs de plano da API (fonte: `api/src/modules/tenants/domain/planPresets.ts`). */
export type AdminPlanSlug = 'COPYSYNC_LITE' | 'COPYSYNC_PRO' | 'COPYSYNC_MAX';

/** Valor do preset; `null` = plano sem preset gravado (desligado/0) ou, em chave com ilimitado, ver `unlimitedPlans`. */
export type PlanEntitlementValue = boolean | number | null;

/** Tipo do valor da chave (fonte: `api/src/modules/tenants/domain/adminEditableEntitlements.ts`). */
export type AdminEntitlementValueType =
  | { kind: 'boolean' }
  | { kind: 'integer'; min: number; max: number; allowUnlimited?: boolean };

/** Valor que a tela grava: boolean (Switch), inteiro na faixa (campo numérico) ou `null` = ilimitado (só chave `allowUnlimited`). */
export type EditablePlanEntitlementValue = boolean | number | null;

export interface AdminPlanEntitlementRow {
  key: string;
  /** Ausente = chave só de audiência (ex.: `saver`): sem valor por plano, colunas de plano mostram "—". */
  type?: AdminEntitlementValueType;
  plans: Partial<Record<string, PlanEntitlementValue>>;
  /** Só em chave `allowUnlimited`: planos gravados como ilimitado (JSON `null`). Fora da lista, `null` = sem valor. */
  unlimitedPlans?: string[];
  /** Produto dono da chave (ex.: `AFFILIATES`). */
  product?: string;
  /** Planos em que a chave é editável (só os do produto dono). Ausente = todos. */
  editablePlans?: string[];
  /** Audiência do recurso: true = só super admin vê/usa; null/ausente = não se aplica a esta chave. */
  superAdminOnly?: boolean | null;
}

export interface AdminPlanEntitlementList {
  plans: string[];
  /** Contas com cada plano ativo agora (as que a mudança alcança). Ausente = a confirmação não cita a quantidade. */
  tenantCounts?: Partial<Record<string, number>>;
  entitlements: AdminPlanEntitlementRow[];
}

export interface SetPlanEntitlementResult {
  planSlug: string;
  key: string;
  value: EditablePlanEntitlementValue;
  tenantsUpdated: number;
}

/** `PUT /admin/plan-entitlements/:key/audience`. */
export interface SetEntitlementAudienceResult {
  key: string;
  superAdminOnly: boolean;
}
