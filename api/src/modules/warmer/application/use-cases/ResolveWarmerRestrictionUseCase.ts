import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { WarmerNumberNotFoundError } from '../../../../shared/errors/internal/WarmerErrors';
import { logger } from '../../../../shared/logger/logger';
import type { IWarmerRestrictionEventRepository } from '../../domain/contracts/IWarmerRestrictionEventRepository';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { assertCanWarmer, type WarmerActor } from './warmerActor';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

export interface ResolveWarmerRestrictionDeps extends WarmerSlotSources {
  restrictions: Pick<IWarmerRestrictionEventRepository, 'resolveAndResume'>;
  audit: IAuditLogRepository;
  log?: Pick<typeof logger, 'error'>;
}

export interface ResolveWarmerRestrictionInput {
  /** `tenantId` = conta dona do número. Na rota do super admin, a do próprio número. */
  actor: WarmerActor;
  numberId: string;
  now: Date;
}

/** `ADMIN` da conta ou super admin retoma um número com restrição: volta em meia-abertura e fecha o evento. */
export class ResolveWarmerRestrictionUseCase {
  constructor(private readonly deps: ResolveWarmerRestrictionDeps) {}

  async execute({ actor, numberId, now }: ResolveWarmerRestrictionInput): Promise<WarmerNumber> {
    assertCanWarmer(actor, 'manage');
    const { tenantId, userId } = actor;

    const limit = await loadWarmerSlotLimit(this.deps, tenantId);
    const number = await this.deps.restrictions.resolveAndResume({ tenantId, numberId, userId, now }, limit);
    if (!number) throw new WarmerNumberNotFoundError();

    try {
      await this.deps.audit.create({ tenantId, userId, action: 'WARMER_RESTRICTION_RESOLVED', meta: { numberId } });
    } catch (err) {
      (this.deps.log ?? logger).error({ err, numberId }, 'warmer: falha ao auditar retomada após restrição');
    }
    return number;
  }
}
