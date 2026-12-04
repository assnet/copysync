import type { IWarmerMessageQueue, WarmerReceiptInput } from '../../domain/contracts/IWarmerMessageQueue';
import { warmerDayKey } from '../../domain/services/activeWindow';

export interface RecordWarmerReceiptInput {
  /** Sessão que enviou. */
  sessionId: string;
  messageId: string;
  kind: WarmerReceiptInput['kind'];
  now: Date;
}

/** Recibo de entregue/lido visto pelo remetente. */
export class RecordWarmerReceiptUseCase {
  constructor(private readonly deps: { queue: Pick<IWarmerMessageQueue, 'recordReceipt'> }) {}

  /** false = não é do motor ou já registrado. */
  execute(input: RecordWarmerReceiptInput): Promise<boolean> {
    return this.deps.queue.recordReceipt({
      senderSessionId: input.sessionId,
      externalMessageId: input.messageId,
      kind: input.kind,
      at: input.now,
      dayKey: warmerDayKey(input.now),
    });
  }
}
