import { MESSAGE_REJECTION_REASONS } from '../../../../shared/events/InternalMessagingEvent';
import { logger } from '../../../../shared/logger/logger';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerEvidenceReader } from '../../domain/contracts/IWarmerEvidenceReader';
import type { IWarmerMessageQueue } from '../../domain/contracts/IWarmerMessageQueue';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import { WarmerAbortReason, WarmerNumberStatus } from '../../domain/enums/WarmerEnums';
import { warmerDayKey } from '../../domain/services/activeWindow';
import { nextBreaker } from '../../domain/services/circuitBreaker';
import type { Rng } from '../../domain/services/humanTiming';
import type { IWarmerNotificationTrigger } from '../ports/IWarmerNotificationTrigger';
import type { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';
import { protectFailedSender } from './protectFailedSender';
import { drawRestUntil } from './warmerSchedule';

/** O id do texto só é gravado depois que o envio volta, e a recusa pode chegar antes disso. */
export const REJECTION_RETRY_MS = [1_000, 4_000] as const;
const FAILURE_LOOKBACK_MS = 24 * 60 * 60_000;

const { ACCOUNT_RESTRICTED, REJECTED } = MESSAGE_REJECTION_REASONS;

export interface RecordWarmerSendRejectedDeps {
  queue: Pick<IWarmerMessageQueue, 'rejectSent'>;
  numbers: Pick<IWarmerNumberRepository, 'findBySession' | 'updateBreaker'>;
  evidence: Pick<IWarmerEvidenceReader, 'consecutiveRejections'>;
  detectRestriction: Pick<DetectWarmerRestrictionUseCase, 'execute'>;
  notifications: IWarmerNotificationTrigger;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  sleep: (ms: number) => Promise<void>;
  rng?: Rng;
  log?: Pick<typeof logger, 'warn' | 'error'>;
}

/** Campos de `MESSAGE_FAILED` + a hora do evento. */
export interface RecordWarmerSendRejectedInput {
  sessionId: string;
  messageId?: string;
  reason: string;
  errorCode?: string;
  now: Date;
}

/**
 * O canal recusou uma mensagem que já tinha saído: o turno vira falha e o número é avaliado como em falha de envio.
 * Só a recusa que aponta para a conta alimenta o sinal de restrição; as demais contam no disjuntor.
 */
export class RecordWarmerSendRejectedUseCase {
  constructor(private readonly deps: RecordWarmerSendRejectedDeps) {}

  /** false = não é recusa de mensagem do motor. */
  async execute({ sessionId, messageId, reason, errorCode: channelCode, now }: RecordWarmerSendRejectedInput): Promise<boolean> {
    if (!messageId || (reason !== ACCOUNT_RESTRICTED && reason !== REJECTED)) return false;
    const { queue, numbers, evidence } = this.deps;
    if (!(await numbers.findBySession(sessionId))) return false;

    const errorCode = reason === ACCOUNT_RESTRICTED ? ACCOUNT_RESTRICTED : ['SEND_REJECTED', channelCode].filter(Boolean).join('_');
    const settings = this.deps.settings.current();
    const reject = () =>
      queue.rejectSent({
        senderSessionId: sessionId,
        externalMessageId: messageId,
        errorCode,
        abortReason: WarmerAbortReason.SEND_FAILED,
        nextPlanAt: drawRestUntil(now, settings, this.deps.rng ?? Math.random),
        now,
        dayKey: warmerDayKey(now),
      });
    let rejected = await reject();
    for (const ms of REJECTION_RETRY_MS) {
      if (rejected) break;
      await this.deps.sleep(ms);
      rejected = await reject();
    }
    if (!rejected) return false;

    const { senderId } = rejected;
    const log = this.deps.log ?? logger;
    log.warn({ numberId: senderId, errorCode }, 'warmer: mensagem recusada depois do envio');

    // O envio aceito zerou a sequência do disjuntor antes da recusa: ela é refeita pelas falhas gravadas.
    const since = new Date(now.getTime() - FAILURE_LOOKBACK_MS);
    const { errorCodes } = await evidence.consecutiveRejections(senderId, since, settings.breaker.consecutiveFailures);
    const outcome = await numbers.updateBreaker(senderId, now, (b) => {
      const before = { ...b, consecutiveFailures: Math.max(b.consecutiveFailures, errorCodes.length - 1) };
      const next = nextBreaker(before, { type: 'SEND_FAILED' }, now, settings.breaker);
      return next === before ? b : next;
    });
    if (outcome?.number.status !== WarmerNumberStatus.ACTIVE) return true;
    await protectFailedSender({ ...this.deps, log }, outcome.number, outcome.opened, { errorCode, rateLimited: false }, now);
    return true;
  }
}
