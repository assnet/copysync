import { AppError } from '../../../../shared/errors/AppError';
import { EngineRateLimitedError } from '../../../../shared/errors/internal/MessagingErrors';
import { logger } from '../../../../shared/logger/logger';
import type { IMessagingEngine, SendMessageResult } from '../../../messaging/domain/contracts/IMessagingEngine';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerMessageQueue, WarmerSendJob } from '../../domain/contracts/IWarmerMessageQueue';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerMessageKind,
  WarmerNotificationKind,
  WarmerNumberStatus,
} from '../../domain/enums/WarmerEnums';
import { isWithinActiveWindow, warmerDayKey } from '../../domain/services/activeWindow';
import { nextBreaker } from '../../domain/services/circuitBreaker';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';
import { drawBetween, type Rng } from '../../domain/services/humanTiming';
import type { IWarmerNotificationTrigger } from '../ports/IWarmerNotificationTrigger';
import type { IWarmerOutboundMediaResolver, ResolvedWarmerMedia } from '../ports/IWarmerOutboundMediaResolver';
import type { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';
import { drawRestUntil, intoActiveWindow } from './warmerSchedule';

/** O WhatsApp apaga o "digitando" em ~10 s. */
export const TYPING_REFRESH_MS = 8_000;
/** Espera do envio: termina antes de `sendingSeconds`, senão a manutenção fecharia o turno no meio. */
export const SEND_TIMEOUT_MS = 60_000;
const MIN_SEND_TIMEOUT_MS = 5_000;
const STUCK_MARGIN_MS = 5_000;
/** Entre marcar a mensagem anterior como lida e começar a digitar. */
const AFTER_READ_SECONDS: [number, number] = [1, 4];

/** `errorCode` gravado quando não há código da engine. */
export const WARMER_SEND_ERRORS = {
  TIMEOUT: 'SEND_TIMEOUT',
  MEDIA_UNAVAILABLE: 'MEDIA_UNAVAILABLE',
  MEDIA_FAILED: 'MEDIA_SEND_FAILED',
  NUMBER_UNAVAILABLE: 'NUMBER_UNAVAILABLE',
  UNKNOWN: 'SEND_FAILED',
} as const;

/** A sessão não está (mais) aqui: o envio não chegou a sair. */
const SESSION_GONE_CODES: ReadonlySet<string> = new Set([
  'SESSION_NOT_CONNECTED',
  'SESSION_NOT_FOUND',
  'SESSION_NOT_OWNED',
  'SESSION_EXPIRED',
]);

class SendTimeoutError extends Error {}

export interface ExecuteDueWarmerSendDeps {
  queue: Pick<
    IWarmerMessageQueue,
    'claimDueSend' | 'canStillSend' | 'attachExternalId' | 'confirmSent' | 'failSend' | 'releaseSend'
  >;
  /** Engine local do worker. */
  engine: Pick<
    IMessagingEngine,
    'sendPresence' | 'markMessagesRead' | 'sendTextMessage' | 'createOutboundMessageId' | 'sendMediaMessage'
  >;
  media: IWarmerOutboundMediaResolver;
  detectRestriction: Pick<DetectWarmerRestrictionUseCase, 'execute'>;
  notifications: IWarmerNotificationTrigger;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  sleep: (ms: number) => Promise<void>;
  /** Relógio: o turno dura até ~1 min e precisa da hora depois do "digitando". */
  clock?: () => Date;
  rng?: Rng;
  log?: Pick<typeof logger, 'warn' | 'error'>;
}

/**
 * `IDLE` nada vencido (ou motor desligado/fora da janela) · `SENT` · `FAILED` tentou e não confirmou · `SKIPPED` nem
 * tentou · `RELEASED` devolvido para a próxima abertura · `LOST` o turno deixou de ser deste worker.
 */
export type WarmerSendOutcome = 'IDLE' | 'SENT' | 'FAILED' | 'SKIPPED' | 'RELEASED' | 'LOST';

const canTalk = (number: WarmerNumber) =>
  number.status === WarmerNumberStatus.ACTIVE && number.breakerState !== WarmerBreakerState.OPEN;

/**
 * Executa UM turno vencido de uma sessão deste worker: lido → digitando → envio. Pode rodar em paralelo (cada chamada
 * pega um turno diferente). Um envio tentado nunca é repetido, mesmo sem saber se saiu.
 */
export class ExecuteDueWarmerSendUseCase {
  private readonly clock: () => Date;
  private readonly rng: Rng;
  private readonly log: Pick<typeof logger, 'warn' | 'error'>;

  constructor(private readonly deps: ExecuteDueWarmerSendDeps) {
    this.clock = deps.clock ?? (() => new Date());
    this.rng = deps.rng ?? Math.random;
    this.log = deps.log ?? logger;
  }

  async execute({ workerId }: { workerId: string }): Promise<WarmerSendOutcome> {
    const now = this.clock();
    if (!this.engineOpen(now)) return 'IDLE';

    const job = await this.deps.queue.claimDueSend(workerId, now);
    if (!job) return 'IDLE';
    if (!canTalk(job.sender) || !canTalk(job.recipient)) return this.skipUnavailable(job);
    if (job.message.kind === WarmerMessageKind.TEXT) return this.run(job, workerId, now, null);

    const media = await this.resolveMedia(job);
    if (!media) return this.fail(job, 'SKIPPED', WARMER_SEND_ERRORS.MEDIA_UNAVAILABLE, WarmerAbortReason.SEND_FAILED);
    try {
      return await this.run(job, workerId, now, media);
    } finally {
      await media.dispose();
    }
  }

  private engineOpen(at: Date): boolean {
    const settings = this.deps.settings.current();
    return settings.enabled && isWithinActiveWindow(at, settings.activeHours);
  }

  private async run(job: WarmerSendJob, workerId: string, startedAt: Date, media: ResolvedWarmerMedia | null): Promise<WarmerSendOutcome> {
    const { queue } = this.deps;
    const { id: messageId, claimToken } = job.message;

    await this.readPending(job);
    await this.type(job);

    const beforeSend = this.clock();
    if (!this.engineOpen(beforeSend)) {
      const dueAt = intoActiveWindow(beforeSend, this.deps.settings.current(), this.rng);
      return (await queue.releaseSend({ messageId, claimToken, dueAt })) ? 'RELEASED' : 'LOST';
    }
    if (!(await queue.canStillSend(messageId, claimToken, workerId))) return this.skipUnavailable(job);

    const { sendingSeconds } = this.deps.settings.current().timeouts;
    const deadline = startedAt.getTime() + sendingSeconds * 1_000 - STUCK_MARGIN_MS;
    const timeoutMs = Math.max(MIN_SEND_TIMEOUT_MS, Math.min(SEND_TIMEOUT_MS, deadline - beforeSend.getTime()));

    let result: SendMessageResult | null;
    try {
      result = await withTimeout(media ? this.sendMedia(job, media) : this.sendText(job), timeoutMs);
    } catch (err) {
      return this.failFromError(job, err);
    }
    if (!result) return 'LOST';

    // Fora do try: falha ao gravar não é falha de envio. O turno fica em envio e a manutenção fecha, sem reenviar.
    const confirmedAt = this.clock();
    const { breaker } = this.deps.settings.current();
    const confirmed = await queue.confirmSent({
      messageId,
      claimToken,
      externalMessageId: result.messageId,
      sentAt: result.sentAt,
      dayKey: warmerDayKey(result.sentAt),
      breaker: (b) => nextBreaker(b, { type: 'SEND_OK' }, confirmedAt, breaker),
    });
    if (!confirmed) {
      this.log.warn({ messageId }, 'warmer: envio aceito, mas o turno já tinha sido fechado');
      return 'LOST';
    }
    return 'SENT';
  }

  /** Lido e "digitando" são encenação: falha aqui não derruba o turno. */
  private async readPending({ sender, recipient, pendingRead }: WarmerSendJob): Promise<void> {
    if (!pendingRead) return;
    try {
      await this.deps.engine.markMessagesRead({
        sessionId: sender.sessionId,
        tenantId: sender.tenantId,
        remoteJid: recipient.phone,
        messageIds: [pendingRead.externalMessageId],
      });
    } catch (err) {
      this.log.warn({ err, sessionId: sender.sessionId }, 'warmer: falha ao marcar como lida');
    }
    await this.deps.sleep(Math.round(drawBetween(AFTER_READ_SECONDS, this.rng) * 1_000));
  }

  private async type({ message, sender, recipient }: WarmerSendJob): Promise<void> {
    let left = message.typingMs;
    while (left > 0) {
      await this.presence(sender.sessionId, recipient.phone, 'composing');
      const slice = Math.min(left, TYPING_REFRESH_MS);
      await this.deps.sleep(slice);
      left -= slice;
    }
    await this.presence(sender.sessionId, recipient.phone, 'paused');
  }

  private async presence(sessionId: string, to: string, presence: 'composing' | 'paused'): Promise<void> {
    try {
      await this.deps.engine.sendPresence(sessionId, to, presence);
    } catch (err) {
      this.log.warn({ err, sessionId }, 'warmer: falha ao mostrar presença');
    }
  }

  private sendText({ message, sender, recipient }: WarmerSendJob): Promise<SendMessageResult> {
    return this.deps.engine.sendTextMessage({
      sessionId: sender.sessionId,
      tenantId: sender.tenantId,
      to: recipient.phone,
      body: message.body ?? '',
    });
  }

  /** null = o turno deixou de ser nosso antes do envio. */
  private async sendMedia({ message, sender, recipient }: WarmerSendJob, { media }: ResolvedWarmerMedia): Promise<SendMessageResult | null> {
    const { engine, queue } = this.deps;
    const messageId = await engine.createOutboundMessageId(sender.sessionId);
    if (!(await queue.attachExternalId(message.id, message.claimToken, messageId))) return null;
    return engine.sendMediaMessage({ sessionId: sender.sessionId, tenantId: sender.tenantId, to: recipient.phone, messageId, media });
  }

  private async resolveMedia({ message, asset }: WarmerSendJob): Promise<ResolvedWarmerMedia | null> {
    if (!asset) return null;
    try {
      return await this.deps.media.resolve(asset);
    } catch (err) {
      this.log.warn({ err, messageId: message.id, assetId: asset.id }, 'warmer: mídia do acervo indisponível');
      return null;
    }
  }

  private skipUnavailable(job: WarmerSendJob): Promise<WarmerSendOutcome> {
    return this.fail(job, 'SKIPPED', WARMER_SEND_ERRORS.NUMBER_UNAVAILABLE, WarmerAbortReason.NUMBER_UNAVAILABLE);
  }

  private failFromError(job: WarmerSendJob, err: unknown): Promise<WarmerSendOutcome> {
    const isMedia = job.message.kind !== WarmerMessageKind.TEXT;
    const code =
      err instanceof SendTimeoutError
        ? WARMER_SEND_ERRORS.TIMEOUT
        : err instanceof AppError
          ? err.code
          : WARMER_SEND_ERRORS.UNKNOWN;
    this.log.warn({ messageId: job.message.id, numberId: job.sender.id, code }, 'warmer: envio falhou');
    if (SESSION_GONE_CODES.has(code)) return this.fail(job, 'SKIPPED', code, WarmerAbortReason.SESSION_DOWN);
    // Na mídia a engine usa o mesmo código para upload que não subiu e para envio recusado: não serve de prova.
    const recorded = isMedia && code === 'MESSAGE_SEND_FAILED' ? WARMER_SEND_ERRORS.MEDIA_FAILED : code;
    return this.fail(job, 'FAILED', recorded, WarmerAbortReason.SEND_FAILED, err instanceof EngineRateLimitedError);
  }

  private async fail(
    job: WarmerSendJob,
    outcome: 'FAILED' | 'SKIPPED',
    errorCode: string,
    abortReason: WarmerAbortReason,
    rateLimited = false,
  ): Promise<WarmerSendOutcome> {
    const now = this.clock();
    const settings: WarmerEngineSettings = this.deps.settings.current();
    const closed = await this.deps.queue.failSend({
      messageId: job.message.id,
      claimToken: job.message.claimToken,
      outcome,
      errorCode,
      rateLimited,
      abortReason,
      nextPlanAt: drawRestUntil(now, settings, this.rng),
      now,
      dayKey: warmerDayKey(now),
      breaker: (b) =>
        outcome === 'SKIPPED' ? b : nextBreaker(b, { type: rateLimited ? 'RATE_LIMITED' : 'SEND_FAILED' }, now, settings.breaker),
    });
    if (!closed) return 'LOST';
    if (outcome === 'FAILED') await this.protect(job.sender, closed.opened, { errorCode, rateLimited }, now);
    return outcome;
  }

  /** Restrição tem aviso próprio: o de disjuntor só sai se ela não foi detectada. */
  private async protect(
    sender: WarmerNumber,
    breakerOpened: boolean,
    failure: { errorCode: string; rateLimited: boolean },
    now: Date,
  ): Promise<void> {
    let restricted = false;
    try {
      restricted = await this.deps.detectRestriction.execute({ numberId: sender.id, cause: { type: 'SEND_FAILED', ...failure }, now });
    } catch (err) {
      this.log.error({ err, numberId: sender.id }, 'warmer: falha ao avaliar restrição');
    }
    if (breakerOpened && !restricted) {
      this.deps.notifications.notify({
        kind: WarmerNotificationKind.PAUSED,
        numberId: sender.id,
        tenantId: sender.tenantId,
        sessionId: sender.sessionId,
        at: now,
      });
    }
  }
}

/** Desistir de esperar não cancela o envio: ele pode sair depois, e por isso o turno nunca é repetido. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SendTimeoutError()), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
