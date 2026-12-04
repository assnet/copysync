import { logger } from '../../../../shared/logger/logger';
import type { ExecuteDueWarmerReadUseCase } from '../../application/use-cases/ExecuteDueWarmerReadUseCase';
import type { ExecuteDueWarmerSendUseCase } from '../../application/use-cases/ExecuteDueWarmerSendUseCase';
import type { IWarmerMessageQueue } from '../../domain/contracts/IWarmerMessageQueue';
import { settledWithin } from './settledWithin';

export const WARMER_EXECUTOR_TICK_MS = 5_000;
/** Turnos ao mesmo tempo no processo: quase todo o tempo de um turno é espera do "digitando", sem usar conexão do banco. */
export const WARMER_EXECUTOR_CONCURRENCY = 10;
/** Só os envios já entregues à engine: o resto volta à fila na hora. */
const STOP_TIMEOUT_MS = 5_000;

export interface WarmerExecutorJobOptions {
  workerId: string;
  queue: Pick<IWarmerMessageQueue, 'countDue'>;
  send: Pick<ExecuteDueWarmerSendUseCase, 'execute'>;
  read: Pick<ExecuteDueWarmerReadUseCase, 'execute'>;
  /** Motor ligado e dentro da janela: fora disso o tick não consulta nada. */
  isOpen: (now: Date) => boolean;
  intervalMs?: number;
  concurrency?: number;
  stopTimeoutMs?: number;
  now?: () => Date;
}

/**
 * Executor das sessões deste processo. Cada tick faz uma leitura e, se houver turno vencido, abre vagas que drenam a fila
 * até acabar. Dois turnos do mesmo número nunca correm juntos (garantia do claim).
 */
export class WarmerExecutorJob {
  private timer: NodeJS.Timeout | null = null;
  private ticking: Promise<void> | null = null;
  private readonly slots = new Set<Promise<void>>();
  private stopped = false;

  constructor(private readonly options: WarmerExecutorJobOptions) {}

  get busySlots(): number {
    return this.slots.size;
  }

  start(): void {
    if (this.timer || this.stopped) return;
    this.timer = setInterval(() => void this.runTick(), this.options.intervalMs ?? WARMER_EXECUTOR_TICK_MS);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const pending = Promise.all([this.ticking, ...this.slots]);
    if (!(await settledWithin(pending, this.options.stopTimeoutMs ?? STOP_TIMEOUT_MS))) {
      logger.warn({ busySlots: this.slots.size }, 'warmer: envios ainda em curso na parada; a manutenção fecha sem reenviar');
    }
  }

  /** Exposto para teste; nunca lança e não espera os turnos que abriu. */
  runTick(): Promise<void> {
    this.ticking ??= this.tickOnce().finally(() => {
      this.ticking = null;
    });
    return this.ticking;
  }

  private async tickOnce(): Promise<void> {
    const { workerId, queue, read } = this.options;
    const now = this.options.now?.() ?? new Date();
    if (this.stopped || !this.options.isOpen(now)) return;
    try {
      const free = (this.options.concurrency ?? WARMER_EXECUTOR_CONCURRENCY) - this.slots.size;
      const due = await queue.countDue(workerId, now, Math.max(0, free));
      for (let i = 0; i < due.sends && !this.stopped; i += 1) this.openSlot();
      if (due.hasReads && !this.stopped) await read.execute({ workerId, now });
    } catch (err) {
      logger.error({ err }, 'warmer: tick do executor falhou');
    }
  }

  private openSlot(): void {
    const slot = this.drain().finally(() => this.slots.delete(slot));
    this.slots.add(slot);
  }

  /** Erro encerra a vaga: o próximo tick tenta de novo, sem laço apertado com o banco fora. */
  private async drain(): Promise<void> {
    try {
      while (!this.stopped && (await this.options.send.execute({ workerId: this.options.workerId })) !== 'IDLE');
    } catch (err) {
      logger.error({ err }, 'warmer: execução de turno falhou');
    }
  }
}
