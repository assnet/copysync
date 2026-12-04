import { logger } from '../../../../shared/logger/logger';
import type { IWarmerDailyRepository } from '../../domain/contracts/IWarmerDailyRepository';
import type { IWarmerDialogueRepository } from '../../domain/contracts/IWarmerDialogueRepository';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import type { IWarmerSessionReader, WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerAbortReason, WarmerNotificationKind, WarmerNumberStatus } from '../../domain/enums/WarmerEnums';
import { warmerDayKey } from '../../domain/services/activeWindow';
import { nextBreaker } from '../../domain/services/circuitBreaker';
import type { Rng } from '../../domain/services/humanTiming';
import type { IWarmerNotificationTrigger } from '../ports/IWarmerNotificationTrigger';
import type { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';
import { drawRestUntil } from './warmerSchedule';

/** Motivo do `SESSION_DISCONNECTED` quando o WhatsApp derruba o aparelho (401/403). */
const REVOKED_REASON = 'SESSION_EXPIRED';
/**
 * O pedido de logout grava `LOGGED_OUT` ANTES de falar com a engine, e a desconexão pedida não emite evento. Já a
 * queda vinda do WhatsApp parte de `CONNECTED` e passa por `CONNECTING`. Aguardando pareamento = já não aquecia.
 */
const NOT_WARMING_STATUSES: ReadonlySet<string> = new Set(['LOGGED_OUT', 'AWAITING_QR', 'AWAITING_PAIRING', 'PENDING']);

export interface HandleWarmerSessionDownDeps {
  numbers: Pick<IWarmerNumberRepository, 'findBySession' | 'updateBreaker'>;
  dialogues: Pick<IWarmerDialogueRepository, 'abortRunning'>;
  daily: Pick<IWarmerDailyRepository, 'increment'>;
  sessions: Pick<IWarmerSessionReader, 'findById'>;
  detectRestriction: Pick<DetectWarmerRestrictionUseCase, 'execute'>;
  notifications: IWarmerNotificationTrigger;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  rng?: Rng;
  log?: Pick<typeof logger, 'error'>;
}

export interface HandleWarmerSessionDownInput {
  event: 'SESSION_DISCONNECTED' | 'SESSION_LOGGED_OUT';
  sessionId: string;
  tenantId: string;
  reason?: string;
  /** Do evento. false = reconexão que falhou: a queda já foi contada. */
  wasConnected?: boolean;
  now: Date;
}

/**
 * Sessão de um número caiu: encerra as conversas em andamento. Derrubada pelo WhatsApp com "deslogado"/"proibido" é
 * sinal de restrição; logout pedido na plataforma, não.
 */
export class HandleWarmerSessionDownUseCase {
  constructor(private readonly deps: HandleWarmerSessionDownDeps) {}

  async execute({ event, sessionId, tenantId, reason, wasConnected = true, now }: HandleWarmerSessionDownInput): Promise<void> {
    const { numbers, dialogues, daily } = this.deps;
    // Em paralelo e antes de tudo: logo após o evento o adapter regrava o status da sessão.
    const [number, session] = await Promise.all([numbers.findBySession(sessionId), this.deps.sessions.findById(tenantId, sessionId)]);
    if (!number || number.tenantId !== tenantId || number.status !== WarmerNumberStatus.ACTIVE) return;

    const unexpected = event === 'SESSION_DISCONNECTED' && isUnexpected(session);
    if (unexpected && reason === REVOKED_REASON) await this.protect(number, now);

    await dialogues.abortRunning({
      numberIds: [number.id],
      reason: WarmerAbortReason.SESSION_DOWN,
      now,
      nextPlanAt: drawRestUntil(now, this.deps.settings.current(), this.deps.rng ?? Math.random),
    });
    if (unexpected && wasConnected) await daily.increment(number.id, warmerDayKey(now), { disconnects: 1 });
  }

  private async protect(number: WarmerNumber, now: Date): Promise<void> {
    try {
      const restricted = await this.deps.detectRestriction.execute({ numberId: number.id, cause: { type: 'SESSION_FORBIDDEN' }, now });
      if (restricted) return;
    } catch (err) {
      (this.deps.log ?? logger).error({ err, numberId: number.id }, 'warmer: falha ao avaliar restrição');
    }
    // Detector desligado ou com falha: o disjuntor segura o número.
    const { breaker } = this.deps.settings.current();
    const outcome = await this.deps.numbers.updateBreaker(number.id, now, (b) =>
      nextBreaker(b, { type: 'SESSION_LOGGED_OUT' }, now, breaker),
    );
    if (!outcome?.opened) return;
    this.deps.notifications.notify({
      kind: WarmerNotificationKind.PAUSED,
      numberId: number.id,
      tenantId: number.tenantId,
      sessionId: number.sessionId,
      at: now,
    });
  }
}

/** Sessão excluída também é pedido do usuário. */
function isUnexpected(session: WarmerSessionRef | null): boolean {
  return session !== null && !NOT_WARMING_STATUSES.has(session.status);
}
