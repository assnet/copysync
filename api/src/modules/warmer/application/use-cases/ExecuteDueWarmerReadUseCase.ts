import { logger } from '../../../../shared/logger/logger';
import type { IMessagingEngine } from '../../../messaging/domain/contracts/IMessagingEngine';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerMessageQueue } from '../../domain/contracts/IWarmerMessageQueue';
import { isWithinActiveWindow } from '../../domain/services/activeWindow';

const READS_PER_RUN = 20;

export interface ExecuteDueWarmerReadDeps {
  queue: Pick<IWarmerMessageQueue, 'claimDueRead'>;
  /** Engine local do worker. */
  engine: Pick<IMessagingEngine, 'markMessagesRead'>;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  log?: Pick<typeof logger, 'warn'>;
}

/** Marca como lidas as mensagens vencidas das sessões deste worker. */
export class ExecuteDueWarmerReadUseCase {
  constructor(private readonly deps: ExecuteDueWarmerReadDeps) {}

  /** Quantas foram marcadas. */
  async execute({ workerId, now }: { workerId: string; now: Date }): Promise<number> {
    const settings = this.deps.settings.current();
    if (!settings.enabled || !isWithinActiveWindow(now, settings.activeHours)) return 0;

    let marked = 0;
    for (const job of await this.deps.queue.claimDueRead(workerId, now, READS_PER_RUN)) {
      try {
        await this.deps.engine.markMessagesRead({
          sessionId: job.sessionId,
          tenantId: job.tenantId,
          remoteJid: job.senderPhone,
          messageIds: [job.externalMessageId],
        });
        marked += 1;
      } catch (err) {
        (this.deps.log ?? logger).warn({ err, sessionId: job.sessionId }, 'warmer: falha ao marcar como lida');
      }
    }
    return marked;
  }
}
