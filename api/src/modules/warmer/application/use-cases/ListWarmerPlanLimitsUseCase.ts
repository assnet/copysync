import type { IPlanPresetReader } from '../../../tenants/domain/contracts/IPlanPresetReader';
import { WARMER_PLAN_SLUGS } from '../../../tenants/domain/planPresets';
import { WARMER_LIMIT_KEYS, readWarmerPlanNumbers } from '../../domain/services/warmerLimits';

export interface WarmerShowcasePlanDTO {
  planSlug: string;
  /** Números aquecendo ao mesmo tempo que o plano dá; preset sem a chave = 0, como a conta receberia. */
  numbers: number;
}

/**
 * Limites dos planos para a vitrine (`GET /warmer/plans`): o preset gravado, editável em `/admin/plan-entitlements`.
 * Sem ator: não lê conta nenhuma (número extra é da conta e fica de fora); quem pode ver é decidido na rota.
 */
export class ListWarmerPlanLimitsUseCase {
  constructor(private readonly presets: IPlanPresetReader) {}

  async execute(): Promise<WarmerShowcasePlanDTO[]> {
    const snapshots = await this.presets.snapshots(WARMER_PLAN_SLUGS, [WARMER_LIMIT_KEYS.NUMBERS]);
    return WARMER_PLAN_SLUGS.map((planSlug) => ({ planSlug, numbers: readWarmerPlanNumbers(snapshots[planSlug] ?? {}) }));
  }
}
