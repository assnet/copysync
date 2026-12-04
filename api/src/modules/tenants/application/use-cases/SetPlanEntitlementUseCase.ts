import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import { type AdminEntitlementValue, adminEntitlementProductOf, adminEntitlementTypeOf, isAdminEditableEntitlementKey, isValidAdminEntitlementValue } from '../../domain/adminEditableEntitlements';
import type { IPlanEntitlementPresetRepository } from '../../domain/contracts/IPlanEntitlementPresetRepository';
import { isKnownPlanSlug, productOfPlanSlug, type AnyPlanSlug } from '../../domain/planCatalog';

export interface SetPlanEntitlementCommand {
  planSlug: string;
  key: string;
  /** Validado pelo tipo da chave (`adminEditableEntitlements.ts`): boolean, inteiro na faixa ou `null` (ilimitado) em chave `allowUnlimited`. */
  value: unknown;
  /** Super admin que alterou (AuditLog). */
  actorUserId: string;
}

export interface SetPlanEntitlementResult {
  planSlug: AnyPlanSlug;
  key: string;
  value: AdminEntitlementValue;
  tenantsUpdated: number;
}

/** Repositórios presos à mesma transação: preset + tenants do plano + auditoria num só commit. */
export type PlanEntitlementTransaction = <T>(
  fn: (scope: { presets: IPlanEntitlementPresetRepository; audit: IAuditLogRepository }) => Promise<T>,
) => Promise<T>;

/**
 * Super admin altera uma chave da allowlist num plano do produto dono da chave (SHEIN-15/16; inteiro na faixa para chave numérica; `null` = ilimitado só em chave `allowUnlimited`): grava o preset, propaga
 * para todos os tenants do plano e audita (`PLAN_ENTITLEMENT_CHANGED`), tudo na mesma transação.
 * Não chama a central: eventos de billing seguintes leem o preset novo.
 */
export class SetPlanEntitlementUseCase {
  constructor(private readonly transaction: PlanEntitlementTransaction) {}

  async execute(cmd: SetPlanEntitlementCommand): Promise<SetPlanEntitlementResult> {
    if (!isAdminEditableEntitlementKey(cmd.key)) throw new ValidationError('Entitlement key is not editable', { key: cmd.key });
    if (!isKnownPlanSlug(cmd.planSlug)) {
      throw new ValidationError('Unknown plan', { planSlug: cmd.planSlug });
    }
    // Chave só nos planos do produto dono (Shein/Caçador = Afiliados, `saver_*` = Saver): plano de outro produto = 400
    const product = adminEntitlementProductOf(cmd.key);
    if (productOfPlanSlug(cmd.planSlug) !== product) {
      throw new ValidationError('Entitlement key does not belong to the plan product', { key: cmd.key, planSlug: cmd.planSlug, product });
    }
    const type = adminEntitlementTypeOf(cmd.key);
    if (!isValidAdminEntitlementValue(type, cmd.value)) {
      throw new ValidationError('Invalid entitlement value', { key: cmd.key, type });
    }
    const planSlug: AnyPlanSlug = cmd.planSlug;
    const key = cmd.key;
    const value = cmd.value;
    return this.transaction(async ({ presets, audit }) => {
      const { tenantsUpdated } = await presets.setForPlan({ planSlug, key, value });
      await audit.create({
        userId: cmd.actorUserId,
        action: 'PLAN_ENTITLEMENT_CHANGED',
        meta: { planSlug, key, value, tenantsUpdated },
      });
      return { planSlug, key, value, tenantsUpdated };
    });
  }
}
