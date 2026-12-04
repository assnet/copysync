import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import type { IWarmerSessionReader } from '../../domain/contracts/IWarmerSessionReader';
import type { IWarmerTermAcceptanceRepository } from '../../domain/contracts/IWarmerTermAcceptanceRepository';
import { rampPlan, type RampPlanPhase } from '../../domain/services/rampPolicy';
import { canWarmer } from '../../domain/services/warmerPermissions';
import { WARMER_TERM_VERSION } from '../../domain/services/warmerTerm';
import type { EnrollConnectedDedicatedSessionsUseCase } from './EnrollConnectedDedicatedSessionsUseCase';
import { assertCanWarmer, type WarmerActor } from './warmerActor';
import { readEngineSettings, toWarmerSessionItem, type WarmerSessionItemDTO } from './warmerSessionView';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

export interface WarmerOverviewDTO {
  slots: { used: number; limit: number };
  term: { version: string; accepted: boolean };
  canManage: boolean;
  /** Só a faixa de dias de cada fase: nunca volume, parceiro nem nota (WARM-16). */
  plan: { phases: RampPlanPhase[] };
  sessions: WarmerSessionItemDTO[];
}

export interface GetWarmerOverviewDeps extends WarmerSlotSources {
  numbers: Pick<IWarmerNumberRepository, 'listByTenant' | 'slotUsage'>;
  sessions: Pick<IWarmerSessionReader, 'listWhatsapp'>;
  terms: Pick<IWarmerTermAcceptanceRepository, 'find'>;
  settings: Pick<IWarmerEngineSettingsRepository, 'get'>;
  enrollDedicated: Pick<EnrollConnectedDedicatedSessionsUseCase, 'execute'>;
  now?: () => Date;
}

export class GetWarmerOverviewUseCase {
  constructor(private readonly deps: GetWarmerOverviewDeps) {}

  async execute(actor: WarmerActor): Promise<WarmerOverviewDTO> {
    assertCanWarmer(actor, 'view');
    const { tenantId } = actor;
    await this.deps.enrollDedicated.execute({ tenantId });

    const [limit, usage, sessions, numbers, acceptance, settings] = await Promise.all([
      loadWarmerSlotLimit(this.deps, tenantId),
      this.deps.numbers.slotUsage(tenantId),
      this.deps.sessions.listWhatsapp(tenantId),
      this.deps.numbers.listByTenant(tenantId),
      this.deps.terms.find(tenantId, WARMER_TERM_VERSION),
      readEngineSettings(this.deps.settings),
    ]);
    const now = this.deps.now?.() ?? new Date();
    const bySession = new Map(numbers.map((n) => [n.sessionId, n]));
    return {
      slots: { used: usage.used, limit },
      term: { version: WARMER_TERM_VERSION, accepted: acceptance !== null },
      canManage: canWarmer(actor.role, 'manage'),
      plan: { phases: rampPlan(settings.phases) },
      sessions: sessions.map((s) => toWarmerSessionItem(s, bySession.get(s.id) ?? null, settings, now)),
    };
  }
}
