import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { WarmerActionNotAllowedError, WarmerNumberNotFoundError } from '../../../../shared/errors/internal/WarmerErrors';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerAbortReason, WarmerNumberStatus, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { nextBreaker } from '../../domain/services/circuitBreaker';
import type { ResolveWarmerRestrictionUseCase } from './ResolveWarmerRestrictionUseCase';
import { assertWarmerPlatform, type WarmerPlatformActor } from './warmerActor';
import { readEngineSettings } from './warmerSessionView';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

export const WARMER_ADMIN_ACTIONS = ['PAUSE', 'RESUME', 'REMOVE', 'REARM', 'RESUME_AFTER_RESTRICTION'] as const;
export type WarmerAdminAction = (typeof WARMER_ADMIN_ACTIONS)[number];

export interface AdminWarmerNumberActionDeps extends WarmerSlotSources {
  numbers: Pick<IWarmerNumberRepository, 'findByIdForPlatform' | 'pause' | 'resume' | 'remove' | 'updateBreaker'>;
  settings: Pick<IWarmerEngineSettingsRepository, 'get'>;
  resolveRestriction: Pick<ResolveWarmerRestrictionUseCase, 'execute'>;
  audit: IAuditLogRepository;
  suppression?: { invalidate(): void };
  now?: () => Date;
}

const ADMIN_RESUMABLE = [
  WarmerPauseReason.USER, WarmerPauseReason.PROTECTION, WarmerPauseReason.PLAN_LIMIT, WarmerPauseReason.ADMIN,
] as const;

/** Ação do super admin em número de qualquer conta (WARM-61). O limite de vagas da conta continua valendo. */
export class AdminWarmerNumberActionUseCase {
  constructor(private readonly deps: AdminWarmerNumberActionDeps) {}

  async execute(actor: WarmerPlatformActor, numberId: string, action: WarmerAdminAction): Promise<void> {
    assertWarmerPlatform(actor);
    const number = await this.deps.numbers.findByIdForPlatform(numberId);
    if (!number || number.status === WarmerNumberStatus.REMOVED) throw new WarmerNumberNotFoundError();
    await this.run(actor, number, action, this.deps.now?.() ?? new Date());
    this.deps.suppression?.invalidate();
    await this.deps.audit.create({
      tenantId: number.tenantId,
      userId: actor.userId,
      action: 'WARMER_ADMIN_ACTION',
      meta: { action, numberId, sessionId: number.sessionId, fromStatus: number.status, fromPauseReason: number.pauseReason },
    });
  }

  private async run(actor: WarmerPlatformActor, number: WarmerNumber, action: WarmerAdminAction, now: Date): Promise<void> {
    const { numbers } = this.deps;
    const { id: numberId, tenantId, status, pauseReason } = number;
    const restricted = status === WarmerNumberStatus.PAUSED && pauseReason === WarmerPauseReason.RESTRICTION;
    switch (action) {
      case 'PAUSE': {
        const paused = await numbers.pause({
          tenantId,
          numberId,
          reason: WarmerPauseReason.ADMIN,
          abort: { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: null },
          now,
        });
        if (!paused) throw new WarmerActionNotAllowedError('NOT_ACTIVE');
        return;
      }
      case 'RESUME': {
        if (restricted) throw new WarmerActionNotAllowedError('RESTRICTION');
        if (status !== WarmerNumberStatus.PAUSED) throw new WarmerActionNotAllowedError('NOT_PAUSED');
        const limit = await loadWarmerSlotLimit(this.deps, tenantId);
        const resumed = await numbers.resume({ tenantId, numberId, allowedReasons: ADMIN_RESUMABLE, now }, limit);
        if (!resumed) throw new WarmerActionNotAllowedError('NOT_PAUSED');
        return;
      }
      case 'REMOVE':
        if (!(await numbers.remove({ tenantId, numberId, actorUserId: actor.userId, now }))) throw new WarmerNumberNotFoundError();
        return;
      case 'REARM': {
        const { breaker } = await readEngineSettings(this.deps.settings);
        const outcome = await numbers.updateBreaker(numberId, now, (current) => nextBreaker(current, { type: 'REARMED' }, now, breaker));
        if (!outcome) throw new WarmerNumberNotFoundError();
        return;
      }
      case 'RESUME_AFTER_RESTRICTION':
        if (!restricted) throw new WarmerActionNotAllowedError('NOT_RESTRICTED');
        await this.deps.resolveRestriction.execute({ actor: { tenantId, userId: actor.userId, role: 'SUPER_ADMIN' }, numberId, now });
        return;
    }
  }
}
