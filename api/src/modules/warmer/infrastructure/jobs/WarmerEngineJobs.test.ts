import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { internalEventBus } from '../../../../shared/events/InternalEventBus';
import { logger } from '../../../../shared/logger/logger';
import { startWarmerEngine } from '../warmerEngineContainer';
import { WARMER_EXECUTOR_TICK_MS, WarmerExecutorJob, type WarmerExecutorJobOptions } from './WarmerExecutorJob';
import { WarmerLeasedJob } from './WarmerLeasedJob';

beforeEach(() => {
  vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

function executor(over: Partial<WarmerExecutorJobOptions> = {}) {
  const options = {
    workerId: 'w1',
    queue: { countDue: vi.fn(async () => ({ sends: 0, hasReads: false })) },
    send: { execute: vi.fn(async () => 'IDLE' as const) },
    read: { execute: vi.fn(async () => 0) },
    isOpen: () => true,
    ...over,
  };
  return { options, job: new WarmerExecutorJob(options) };
}

describe('WarmerExecutorJob', () => {
  it('motor desligado ou fora da janela: tick sem nenhuma consulta', async () => {
    const { options, job } = executor({ isOpen: () => false });
    await job.runTick();
    expect(options.queue.countDue).not.toHaveBeenCalled();
  });

  it('ocioso: uma leitura por tick e nenhum claim', async () => {
    const { options, job } = executor();
    await job.runTick();
    expect(options.queue.countDue).toHaveBeenCalledOnce();
    expect(options.send.execute).not.toHaveBeenCalled();
    expect(options.read.execute).not.toHaveBeenCalled();
  });

  it('abre só as vagas necessárias, até o limite, e cada uma drena até IDLE', async () => {
    const release: (() => void)[] = [];
    const queue = { countDue: vi.fn(async (_w: string, _n: Date, limit: number) => ({ sends: Math.min(5, limit), hasReads: true })) };
    const send = { execute: vi.fn(() => new Promise<'SENT' | 'IDLE'>((resolve) => release.push(() => resolve('SENT')))) };
    const { options, job } = executor({ concurrency: 3, queue, send });
    await job.runTick();
    expect(job.busySlots).toBe(3);
    expect(options.read.execute).toHaveBeenCalledOnce();

    await job.runTick();
    expect(queue.countDue).toHaveBeenLastCalledWith('w1', expect.any(Date), 0);
    expect(job.busySlots).toBe(3);

    send.execute.mockImplementation(async () => 'IDLE');
    release.forEach((r) => r());
    await flush();
    expect(send.execute).toHaveBeenCalledTimes(6);
    expect(job.busySlots).toBe(0);
  });

  it('erro não escapa, encerra a vaga e não vira laço', async () => {
    const send = { execute: vi.fn(async () => { throw new Error('banco'); }) };
    const { job } = executor({ queue: { countDue: async () => ({ sends: 1, hasReads: false }) }, send });
    await job.runTick();
    await flush();
    expect(send.execute).toHaveBeenCalledOnce();
    expect(job.busySlots).toBe(0);
    const broken = executor({ queue: { countDue: async () => { throw new Error('banco'); } } });
    await expect(broken.job.runTick()).resolves.toBeUndefined();
  });

  it('parada espera o turno em curso e não pega outro', async () => {
    let finish!: () => void;
    const send = { execute: vi.fn(() => new Promise<'SENT'>((resolve) => { finish = () => resolve('SENT'); })) };
    const { options, job } = executor({ queue: { countDue: vi.fn(async () => ({ sends: 1, hasReads: false })) }, send });
    await job.runTick();
    let stopped = false;
    const stopping = job.stop().then(() => { stopped = true; });
    await flush();
    expect(stopped).toBe(false);
    finish();
    await stopping;
    expect(send.execute).toHaveBeenCalledOnce();
    await job.runTick();
    expect(options.queue.countDue).toHaveBeenCalledOnce();
  });

  it('envio preso não segura a parada além do prazo', async () => {
    const { job } = executor({
      stopTimeoutMs: 10,
      queue: { countDue: async () => ({ sends: 1, hasReads: false }) },
      send: { execute: () => new Promise(() => undefined) },
    });
    await job.runTick();
    await job.stop();
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('timer dispara no intervalo e para', async () => {
    vi.useFakeTimers();
    const { options, job } = executor();
    job.start();
    await vi.advanceTimersByTimeAsync(WARMER_EXECUTOR_TICK_MS * 2);
    expect(options.queue.countDue).toHaveBeenCalledTimes(2);
    await job.stop();
    await vi.advanceTimersByTimeAsync(WARMER_EXECUTOR_TICK_MS * 2);
    expect(options.queue.countDue).toHaveBeenCalledTimes(2);
  });
});

describe('WarmerLeasedJob', () => {
  function cluster() {
    let clock = new Date('2026-12-07T15:00:00.000Z');
    let held: { owner: string; until: Date } | null = null;
    const lease = {
      tryAcquire: vi.fn(async (_name: string, owner: string, until: Date, now: Date) => {
        if (held && held.until >= now) return false;
        held = { owner, until };
        return true;
      }),
      renew: async (_name: string, owner: string, until: Date) => {
        if (held?.owner !== owner) return false;
        held = { owner, until };
        return true;
      },
      release: async () => undefined,
    };
    const run = vi.fn(async (_now: Date) => undefined as unknown);
    const make = (shouldRun?: () => boolean) =>
      new WarmerLeasedJob({ name: 'x', intervalMs: 60_000, holdMs: 300_000, run, lease, shouldRun, now: () => clock });
    return { lease, run, make, advance: (ms: number) => void (clock = new Date(clock.getTime() + ms)) };
  }

  it('roda uma vez por intervalo no conjunto de processos', async () => {
    const { run, make, advance } = cluster();
    const [a, b] = [make(), make()];
    await Promise.all([a.runTick(), b.runTick()]);
    advance(30_000);
    await b.runTick();
    expect(run).toHaveBeenCalledTimes(1);
    advance(30_000);
    await a.runTick();
    await b.runTick();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('sem necessidade de rodar não toca no lease', async () => {
    const { lease, make } = cluster();
    await make(() => false).runTick();
    expect(lease.tryAcquire).not.toHaveBeenCalled();
  });

  it('erro não escapa e o próximo intervalo roda de novo', async () => {
    const { run, make, advance } = cluster();
    run.mockRejectedValueOnce(new Error('banco'));
    const job = make();
    await expect(job.runTick()).resolves.toBeUndefined();
    advance(60_000);
    await job.runTick();
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe('startWarmerEngine', () => {
  it('flag desligada (ou papel http): nada é montado nem assina o barramento', () => {
    const before = internalEventBus.eventNames();
    const factory = vi.fn();
    expect(startWarmerEngine(false, factory)).toBeNull();
    expect(factory).not.toHaveBeenCalled();
    expect(internalEventBus.eventNames()).toEqual(before);
  });

  it('flag ligada monta e liga', () => {
    const runtime = { start: vi.fn(), stop: vi.fn(async () => undefined) };
    expect(startWarmerEngine(true, () => runtime)).toBe(runtime);
    expect(runtime.start).toHaveBeenCalledOnce();
  });
});
