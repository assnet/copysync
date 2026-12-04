import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import { SessionPhoneInvalidError } from '../../../../shared/errors/internal/SessionErrors';
import { normalizeBrazilPhone } from '../../../sessions/domain/services/normalizeBrazilPhone';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import type { IWarmerTermAcceptanceRepository } from '../../domain/contracts/IWarmerTermAcceptanceRepository';
import { requireWarmerTerm } from './AcceptWarmerTermUseCase';
import { assertCanWarmer, type WarmerActor } from './warmerActor';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

export interface ConnectDedicatedSessionDeps extends WarmerSlotSources {
  numbers: Pick<IWarmerNumberRepository, 'createDedicatedSession'>;
  terms: Pick<IWarmerTermAcceptanceRepository, 'find'>;
  audit: IAuditLogRepository;
  suppression?: { invalidate(): void };
}

export interface DedicatedSessionDTO {
  sessionId: string;
  name: string;
  declaredPhone: string | null;
  status: string;
}

/**
 * Cria a sessão só para aquecer, já ocupando a vaga (WARM-13). Conectar é o fluxo comum de `/sessions/:id/connect`;
 * a habilitação vem sozinha depois (`EnrollConnectedDedicatedSessionsUseCase`).
 */
export class ConnectDedicatedSessionUseCase {
  constructor(private readonly deps: ConnectDedicatedSessionDeps) {}

  async execute(actor: WarmerActor, input: { name: string; declaredPhone?: string | null }): Promise<DedicatedSessionDTO> {
    assertCanWarmer(actor, 'manage');
    const { tenantId, userId } = actor;
    const name = input.name.trim();
    if (!name) throw new ValidationError('Session name is required', { field: 'name' });
    const rawPhone = input.declaredPhone?.trim();
    const declaredPhone = rawPhone ? normalizeBrazilPhone(rawPhone) : null;
    if (rawPhone && !declaredPhone) throw new SessionPhoneInvalidError('declaredPhone');
    await requireWarmerTerm(this.deps.terms, tenantId);

    const limit = await loadWarmerSlotLimit(this.deps, tenantId);
    const session = await this.deps.numbers.createDedicatedSession({ tenantId, name, declaredPhone }, limit);
    // Antes de conectar: o chat já precisa ignorar tudo que chegar nela.
    this.deps.suppression?.invalidate();
    await this.deps.audit.create({
      tenantId,
      userId,
      action: 'SESSION_CREATED',
      meta: { sessionId: session.id, name, engine: session.engine, hasDeclaredPhone: declaredPhone !== null, dedicated: true },
    });
    return { sessionId: session.id, name: session.name, declaredPhone: session.declaredPhone, status: session.status };
  }
}
