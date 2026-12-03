import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import {
  WarmerActionNotAllowedError,
  WarmerNumberNotFoundError,
  WarmerSessionNotEligibleError,
} from '../../../../shared/errors/internal/WarmerErrors';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import type { IWarmerSessionReader, WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';
import type { IWarmerTermAcceptanceRepository } from '../../domain/contracts/IWarmerTermAcceptanceRepository';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerAbortReason, WarmerNumberStatus, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { requireWarmerTerm } from './AcceptWarmerTermUseCase';
import { assertCanWarmer, type WarmerActor } from './warmerActor';
import { readEngineSettings, toWarmerSessionItem, type WarmerSessionItemDTO } from './warmerSessionView';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

/** Cada classe usa só parte; a composição é uma só. */
export interface WarmerNumberDeps extends WarmerSlotSources {
  numbers: Pick<IWarmerNumberRepository, 'findById' | 'findBySession' | 'enableWithinLimit' | 'pause' | 'resume' | 'remove'>;
  sessions: Pick<IWarmerSessionReader, 'findById'>;
  terms: Pick<IWarmerTermAcceptanceRepository, 'find'>;
  settings: Pick<IWarmerEngineSettingsRepository, 'get'>;
  audit: IAuditLogRepository;
  /** Cache do chat neste processo: a conversa do número recém-habilitado precisa sumir já. */
  suppression?: { invalidate(): void };
  now?: () => Date;
}

/** Motivos que o próprio cliente desfaz; sem vaga, o repositório recusa. */
const USER_RESUMABLE = [WarmerPauseReason.USER, WarmerPauseReason.PROTECTION, WarmerPauseReason.PLAN_LIMIT] as const;

async function itemOf(deps: WarmerNumberDeps, session: WarmerSessionRef, number: WarmerNumber): Promise<WarmerSessionItemDTO> {
  return toWarmerSessionItem(session, number, await readEngineSettings(deps.settings), deps.now?.() ?? new Date());
}

/** Número da conta, não removido, com a sessão viva. */
async function requireNumber(deps: WarmerNumberDeps, tenantId: string, numberId: string) {
  const number = await deps.numbers.findById(tenantId, numberId);
  if (!number || number.status === WarmerNumberStatus.REMOVED) throw new WarmerNumberNotFoundError();
  const session = await deps.sessions.findById(tenantId, number.sessionId);
  if (!session) throw new WarmerNumberNotFoundError();
  return { number, session };
}

export class GetWarmerNumberItemUseCase {
  constructor(private readonly deps: WarmerNumberDeps) {}

  async execute(actor: WarmerActor, numberId: string): Promise<WarmerSessionItemDTO> {
    assertCanWarmer(actor, 'view');
    const { number, session } = await requireNumber(this.deps, actor.tenantId, numberId);
    return itemOf(this.deps, session, number);
  }
}

export class EnableWarmerNumberUseCase {
  constructor(private readonly deps: WarmerNumberDeps) {}

  /** Sessão já habilitada volta como está, sem retomar pausa nem auditar. */
  async execute(actor: WarmerActor, sessionId: string): Promise<WarmerSessionItemDTO> {
    assertCanWarmer(actor, 'manage');
    const { numbers, sessions, terms, audit, suppression } = this.deps;
    const { tenantId, userId } = actor;

    const session = await sessions.findById(tenantId, sessionId);
    if (!session) throw new WarmerSessionNotEligibleError('NOT_FOUND');
    const existing = await numbers.findBySession(sessionId);
    if (existing) return itemOf(this.deps, session, existing);
    if (session.engine !== 'baileys') throw new WarmerSessionNotEligibleError('UNSUPPORTED_CHANNEL');
    if (session.status !== 'CONNECTED' || !session.phone) throw new WarmerSessionNotEligibleError('NOT_CONNECTED');
    await requireWarmerTerm(terms, tenantId);

    const limit = await loadWarmerSlotLimit(this.deps, tenantId);
    const number = await numbers.enableWithinLimit({ tenantId, sessionId, now: this.deps.now?.() ?? new Date() }, limit);
    suppression?.invalidate();
    await audit.create({
      tenantId, userId, action: 'WARMER_NUMBER_ENABLED', meta: { numberId: number.id, sessionId, dedicated: number.dedicated },
    });
    return itemOf(this.deps, session, number);
  }
}

/** Liga/desliga do cliente. Pedir o estado em que já está não muda nada. */
export class SetWarmerNumberActiveUseCase {
  constructor(private readonly deps: WarmerNumberDeps) {}

  async execute(actor: WarmerActor, numberId: string, active: boolean): Promise<WarmerSessionItemDTO> {
    assertCanWarmer(actor, 'manage');
    const { number, session } = await requireNumber(this.deps, actor.tenantId, numberId);
    const isActive = number.status === WarmerNumberStatus.ACTIVE;
    if (isActive === active) return itemOf(this.deps, session, number);
    const changed = active ? await this.resume(actor, number) : await this.pause(actor, numberId);
    // null = outro pedido mudou o estado no meio: mostra o que ficou.
    return itemOf(this.deps, session, changed ?? (await requireNumber(this.deps, actor.tenantId, numberId)).number);
  }

  private async pause({ tenantId, userId }: WarmerActor, numberId: string): Promise<WarmerNumber | null> {
    const paused = await this.deps.numbers.pause({
      tenantId,
      numberId,
      reason: WarmerPauseReason.USER,
      abort: { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: null },
      now: this.deps.now?.() ?? new Date(),
    });
    if (paused) {
      await this.deps.audit.create({
        tenantId, userId, action: 'WARMER_NUMBER_PAUSED', meta: { numberId, reason: WarmerPauseReason.USER },
      });
    }
    return paused;
  }

  private async resume({ tenantId, userId }: WarmerActor, number: WarmerNumber): Promise<WarmerNumber | null> {
    const { pauseReason: from, id: numberId } = number;
    if (from === WarmerPauseReason.RESTRICTION || from === WarmerPauseReason.ADMIN) throw new WarmerActionNotAllowedError(from);
    const limit = await loadWarmerSlotLimit(this.deps, tenantId);
    const now = this.deps.now?.() ?? new Date();
    const resumed = await this.deps.numbers.resume({ tenantId, numberId, allowedReasons: USER_RESUMABLE, now }, limit);
    if (resumed) {
      this.deps.suppression?.invalidate();
      await this.deps.audit.create({
        tenantId, userId, action: 'WARMER_NUMBER_ENABLED', meta: { numberId, sessionId: number.sessionId, resumedFrom: from },
      });
    }
    return resumed;
  }
}

export class RemoveWarmerNumberUseCase {
  constructor(private readonly deps: WarmerNumberDeps) {}

  async execute(actor: WarmerActor, numberId: string): Promise<void> {
    assertCanWarmer(actor, 'manage');
    const { tenantId, userId } = actor;
    const now = this.deps.now?.() ?? new Date();
    const removed = await this.deps.numbers.remove({ tenantId, numberId, actorUserId: userId, now });
    if (!removed) throw new WarmerNumberNotFoundError();
    this.deps.suppression?.invalidate();
    await this.deps.audit.create({
      tenantId, userId, action: 'WARMER_NUMBER_REMOVED', meta: { numberId, sessionId: removed.sessionId },
    });
  }
}
