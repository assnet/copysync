import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerMessageQueue, WarmerReceivedOutcome } from '../../domain/contracts/IWarmerMessageQueue';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import { warmerDayKey } from '../../domain/services/activeWindow';
import { nextBreaker } from '../../domain/services/circuitBreaker';
import { drawReadDelayMs, drawReplyDelayMs, type Rng } from '../../domain/services/humanTiming';
import { drawRestUntil, intoActiveWindow } from './warmerSchedule';

export interface RecordWarmerInboundDeps {
  queue: Pick<IWarmerMessageQueue, 'findInbound' | 'confirmReceived'>;
  numbers: Pick<IWarmerNumberRepository, 'updateBreaker'>;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  rng?: Rng;
}

/** Campos do evento `MESSAGE_RECEIVED`. */
export interface RecordWarmerInboundInput {
  /** Sessão que recebeu. */
  sessionId: string;
  from: string;
  body: string | null;
  externalMessageId?: string | null;
  fromMe?: boolean;
  isGroup?: boolean;
  now: Date;
}

/** Mensagem chegou na sessão do destinatário: confirma o turno e agenda a resposta, ou conclui a conversa. */
export class RecordWarmerInboundUseCase {
  private readonly rng: Rng;

  constructor(private readonly deps: RecordWarmerInboundDeps) {
    this.rng = deps.rng ?? Math.random;
  }

  /** `IGNORED` = não é mensagem do motor. */
  async execute(input: RecordWarmerInboundInput): Promise<WarmerReceivedOutcome | 'IGNORED'> {
    if (input.fromMe || input.isGroup) return 'IGNORED';
    const { queue, numbers } = this.deps;
    const { now } = input;

    const match = await queue.findInbound({
      recipientSessionId: input.sessionId,
      senderPhone: input.from,
      externalMessageId: input.externalMessageId ?? null,
      body: input.body,
    });
    if (!match) return 'IGNORED';

    const settings = this.deps.settings.current();
    const readDueAt = intoActiveWindow(new Date(now.getTime() + drawReadDelayMs(settings.delays, this.rng)), settings, this.rng);
    const nextDueAt = intoActiveWindow(
      new Date(readDueAt.getTime() + drawReplyDelayMs(settings.delays, this.rng)),
      settings,
      this.rng,
    );
    const outcome = await queue.confirmReceived({
      messageId: match.message.id,
      inboundExternalId: input.externalMessageId ?? null,
      receivedAt: now,
      dayKey: warmerDayKey(now),
      readDueAt,
      nextDueAt,
      restUntil: { sender: drawRestUntil(now, settings, this.rng), recipient: drawRestUntil(now, settings, this.rng) },
    });

    if (outcome === 'FINISHED') {
      // Conversa completa é a prova que fecha a meia-abertura dos dois lados.
      for (const numberId of [match.message.senderId, match.message.recipientId]) {
        await numbers.updateBreaker(numberId, now, (b) => nextBreaker(b, { type: 'DIALOGUE_DONE' }, now, settings.breaker));
      }
    }
    return outcome;
  }
}
