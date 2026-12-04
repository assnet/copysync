import type { ISaverAdminReader } from '../../domain/contracts/ISaverAdminReader';
import { readSaverLimits, type EntitlementSnapshot, type SaverLimits } from '../../domain/services/saverLimits';

/** Planos do Saver, do menor para o maior (idênticos a `SAVER_PLAN_SLUGS` de `tenants`). */
export const SAVER_PLAN_ORDER: readonly string[] = ['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX'];

/** Chave compartilhada entre produtos; valor próprio, como as de `saverLimits.ts`. */
const WHATSAPP_SESSIONS_KEY = 'whatsapp_sessions';

/** Limites que cada plano dá hoje (preset gravado, editável em `/admin/plan-entitlements`). */
export interface SaverPlanLimitsDTO extends SaverLimits {
  planSlug: string;
}

/** LITE, PRO, MAX pelo preset gravado. Chave ausente = 0, como a conta receberia (`readSaverLimits`). */
export function saverPlanLimitsOf(presets: Readonly<Record<string, EntitlementSnapshot>>): SaverPlanLimitsDTO[] {
  return SAVER_PLAN_ORDER.map((planSlug) => ({ planSlug, ...readSaverLimits(presets[planSlug] ?? {}) }));
}

export interface SaverShowcasePlanDTO extends SaverPlanLimitsDTO {
  /** Números de WhatsApp do plano; `null` = preset sem número válido (a vitrine fica com o padrão dela). */
  whatsappSessions: number | null;
}

function readSessions(snapshot: EntitlementSnapshot): number | null {
  const value = snapshot[WHATSAPP_SESSIONS_KEY];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

/**
 * Limites dos planos para a vitrine (`GET /saver/plans`): os mesmos números que a conta recebe ao assinar. Sem ator:
 * não lê conta nenhuma, e quem pode ver a vitrine é decidido na rota (audiência). Preço não passa por aqui.
 */
export class ListSaverPlanLimitsUseCase {
  constructor(private readonly reader: Pick<ISaverAdminReader, 'planPresets'>) {}

  async execute(): Promise<SaverShowcasePlanDTO[]> {
    const presets = await this.reader.planPresets(SAVER_PLAN_ORDER, [WHATSAPP_SESSIONS_KEY]);
    return saverPlanLimitsOf(presets).map((plan) => ({ ...plan, whatsappSessions: readSessions(presets[plan.planSlug] ?? {}) }));
  }
}
