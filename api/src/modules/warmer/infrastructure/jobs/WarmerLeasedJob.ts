import { randomUUID } from 'node:crypto';
import { logger } from '../../../../shared/logger/logger';
import type { IJobLease, IJobLeaseRenewal } from '../../../../shared/jobs/IJobLease';
import { settledWithin } from './settledWithin';

/** Folga para o próximo tick do mesmo processo não chegar um instante antes de o lease vencer. */
const SLACK_MS = 5_000;

export interface WarmerLeasedJobOptions {
  /** Nome do lease em `job_leases`. */
  name: string;
  intervalMs: number;
  /** Posse enquanto roda; processo que morre no meio libera ao vencer. */
  holdMs: number;
  /** false = nem tenta o lease (custo zero). */
  shouldRun?: () => boolean;
  run: (now: Date) => Promise<unknown>;
  lease: IJobLease & IJobLeaseRenewal;
  stopTimeoutMs?: number;
  now?: () => Date;
}

/**
 * Passo periódico do motor: uma vez por intervalo no conjunto inteiro de processos. O lease não é solto ao terminar, é
 * encurtado até a próxima vez: a frequência fica no banco e não multiplica com o número de workers.
 */
export class WarmerLeasedJob {
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private readonly ownerId = randomUUID();

  constructor(private readonly options: WarmerLeasedJobOptions) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.runTick(), this.options.intervalMs);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.running && !(await settledWithin(this.running, this.options.stopTimeoutMs ?? 5_000))) {
      logger.warn({ job: this.options.name }, 'warmer: passo ainda em curso na parada');
    }
  }

  /** Exposto para teste; nunca lança. Passo em curso = devolve o mesmo. */
  runTick(): Promise<void> {
    this.running ??= this.tickOnce().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async tickOnce(): Promise<void> {
    const { name, intervalMs, holdMs, lease, run, shouldRun } = this.options;
    try {
      if (shouldRun && !shouldRun()) return;
      const now = this.options.now?.() ?? new Date();
      if (!(await lease.tryAcquire(name, this.ownerId, new Date(now.getTime() + holdMs), now))) return;
      try {
        await run(now);
      } finally {
        await lease.renew(name, this.ownerId, new Date(now.getTime() + intervalMs - SLACK_MS));
      }
    } catch (err) {
      logger.error({ err, job: name }, 'warmer: passo do motor falhou');
    }
  }
}
