import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { WarmerTermRequiredError } from '../../../../shared/errors/internal/WarmerErrors';
import type { IWarmerTermAcceptanceRepository } from '../../domain/contracts/IWarmerTermAcceptanceRepository';
import { WARMER_TERM_VERSION } from '../../domain/services/warmerTerm';
import { assertCanWarmer, type WarmerActor } from './warmerActor';

/** Sem o aceite da versão atual nada é habilitado (WARM-12). */
export async function requireWarmerTerm(terms: Pick<IWarmerTermAcceptanceRepository, 'find'>, tenantId: string): Promise<void> {
  if (!(await terms.find(tenantId, WARMER_TERM_VERSION))) throw new WarmerTermRequiredError(WARMER_TERM_VERSION);
}

export class AcceptWarmerTermUseCase {
  constructor(
    private readonly terms: IWarmerTermAcceptanceRepository,
    private readonly audit: IAuditLogRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** `version` = a que o usuário leu: versão antiga não vale como aceite da atual. */
  async execute(actor: WarmerActor, version: string): Promise<{ version: string; accepted: true }> {
    assertCanWarmer(actor, 'manage');
    if (version !== WARMER_TERM_VERSION) throw new WarmerTermRequiredError(WARMER_TERM_VERSION);
    if (!(await this.terms.find(actor.tenantId, version))) {
      await this.terms.accept({
        tenantId: actor.tenantId,
        noticeVersion: version,
        acceptedByUserId: actor.userId,
        acceptedAt: this.now(),
      });
      await this.audit.create({ tenantId: actor.tenantId, userId: actor.userId, action: 'WARMER_TERM_ACCEPTED', meta: { version } });
    }
    return { version, accepted: true };
  }
}
