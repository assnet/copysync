import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerNumberAlreadyEnrolledError, WarmerSessionNotEligibleError } from '../../../../shared/errors/internal/WarmerErrors';
import { logger } from '../../../../shared/logger/logger';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

export interface EnrollConnectedDedicatedSessionsDeps extends WarmerSlotSources {
  numbers: Pick<IWarmerNumberRepository, 'listDedicatedAwaitingEnrollment' | 'enableWithinLimit'>;
  audit: IAuditLogRepository;
  suppression?: { invalidate(): void };
  now?: () => Date;
}

/**
 * Habilita as sessões só para aquecer que já conectaram (WARM-13). Lê o banco, não o evento: a conexão acontece no
 * worker dono e o painel fala com o `http`. Idempotente; chamado pelo overview (a conta vê na hora) e pela manutenção
 * do motor (cliente que fechou o painel). Termo e vaga já foram conferidos ao criar a sessão. Nunca lança: uma sessão
 * recusada (telefone em uso por outra, plano reduzido) não trava as demais e é tentada de novo na próxima passada.
 */
export class EnrollConnectedDedicatedSessionsUseCase {
  constructor(private readonly deps: EnrollConnectedDedicatedSessionsDeps) {}

  /** Sem `tenantId` = todas as contas. Devolve quantas entraram. */
  async execute(input: { tenantId?: string } = {}): Promise<number> {
    const { numbers, audit, suppression } = this.deps;
    let enrolled = 0;
    try {
      for (const { tenantId, sessionId } of await numbers.listDedicatedAwaitingEnrollment(input.tenantId)) {
        try {
          const limit = await loadWarmerSlotLimit(this.deps, tenantId);
          const now = this.deps.now?.() ?? new Date();
          const number = await numbers.enableWithinLimit({ tenantId, sessionId, now }, limit);
          enrolled += 1;
          suppression?.invalidate();
          await audit.create({
            tenantId,
            action: 'WARMER_NUMBER_ENABLED',
            meta: { numberId: number.id, sessionId, dedicated: true, automatic: true },
          });
        } catch (err) {
          const expected = err instanceof PlanLimitReachedError
            || err instanceof WarmerNumberAlreadyEnrolledError
            || err instanceof WarmerSessionNotEligibleError;
          logger[expected ? 'debug' : 'warn'](
            { err: (err as Error)?.message, tenantId, sessionId },
            'dedicated warm-up session not enrolled',
          );
        }
      }
    } catch (err) {
      logger.warn({ err: (err as Error)?.message }, 'failed to list dedicated warm-up sessions awaiting enrollment');
    }
    return enrolled;
  }
}
