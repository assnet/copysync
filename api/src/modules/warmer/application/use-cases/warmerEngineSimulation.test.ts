import { describe, expect, it } from 'vitest';
import { WarmerDialogueStatus, WarmerStrategy } from '../../domain/enums/WarmerEnums';
import { isWithinActiveWindow, warmerDayKey } from '../../domain/services/activeWindow';
import { dailyMessageCap, resolveRampPhase, seededRng } from '../../domain/services/rampPolicy';
import { ExecuteDueWarmerReadUseCase } from './ExecuteDueWarmerReadUseCase';
import { ExecuteDueWarmerSendUseCase } from './ExecuteDueWarmerSendUseCase';
import { PlanWarmerDialoguesUseCase } from './PlanWarmerDialoguesUseCase';
import { RecordWarmerInboundUseCase } from './RecordWarmerInboundUseCase';
import { RecordWarmerReceiptUseCase } from './RecordWarmerReceiptUseCase';
import { RunWarmerMaintenanceUseCase } from './RunWarmerMaintenanceUseCase';
import { addSeconds, engineDeps, engineFake, WarmerWorld } from './warmerEngineFakes';

const DAYS = 7;
const IDS = ['1', '2', '3', '4', '5'];
/** 00:00 em Brasília. */
const START = new Date('2026-12-07T03:00:00.000Z');

/** Sete dias minuto a minuto: 5 números em 2 workers, com eventos duplicados e recibo às vezes antes do recebimento. */
async function simulate(strategy: WarmerStrategy) {
  const rng = seededRng(`simulacao:${strategy}`);
  const world = new WarmerWorld();
  world.now = START;
  world.settings.strategy = strategy;
  IDS.forEach((id, i) => world.addNumber(id, { worker: i % 2 === 0 ? 'w1' : 'w2' }));

  const pending: { at: Date; run: () => Promise<unknown> }[] = [];
  const later = (seconds: number, run: () => Promise<unknown>) => pending.push({ at: addSeconds(world.now, seconds), run });
  const deps = engineDeps(world, rng);
  const inbound = new RecordWarmerInboundUseCase(deps);
  const receipt = new RecordWarmerReceiptUseCase(deps);

  const { engine, sends } = engineFake(world, ({ sessionId, to, body, messageId }) => {
    const sender = IDS.map((id) => world.number(id)).find((n) => n.sessionId === sessionId)!;
    const recipient = IDS.map((id) => world.number(id)).find((n) => n.phone === to)!;
    const received = () =>
      inbound.execute({ sessionId: recipient.sessionId, from: sender.phone, body, externalMessageId: messageId, now: world.now });
    later(rng() * 60, received);
    if (rng() < 0.3) later(rng() * 120, received);
    later(rng() * 60, () => receipt.execute({ sessionId, messageId, kind: 'DELIVERED', now: world.now }));
  });
  const executorDeps = {
    ...deps, engine, media: { resolve: async () => null }, sleep: async () => undefined, clock: () => world.now,
  };
  const send = new ExecuteDueWarmerSendUseCase(executorDeps);
  const read = new ExecuteDueWarmerReadUseCase(executorDeps);
  const plan = new PlanWarmerDialoguesUseCase(deps);
  const maintenance = new RunWarmerMaintenanceUseCase(deps);
  const failedSteps: string[] = [];

  for (let minute = 0; minute < DAYS * 1_440; minute += 1) {
    world.now = addSeconds(START, minute * 60);
    for (const event of pending.filter((e) => e.at <= world.now)) {
      pending.splice(pending.indexOf(event), 1);
      await event.run();
    }
    await plan.execute({ now: world.now });
    for (const workerId of ['w1', 'w2']) {
      await read.execute({ workerId, now: world.now });
      await Promise.all(Array.from({ length: 4 }, () => send.execute({ workerId })));
    }
    if (minute % 5 === 0) failedSteps.push(...(await maintenance.execute({ now: world.now })).failedSteps);
  }
  return { world, sends, failedSteps };
}

describe.each([WarmerStrategy.COVERAGE, WarmerStrategy.RING])('simulação de 7 dias com %s', (strategy) => {
  it('todos enviam e recebem de todos, dentro da janela e dos tetos, sem envio duplicado', async () => {
    const { world, sends, failedSteps } = await simulate(strategy);
    expect(failedSteps).toEqual([]);

    const directions = new Set(world.messages.filter((m) => m.receivedAt).map((m) => `${m.senderId}>${m.recipientId}`));
    expect(directions.size).toBe(IDS.length * (IDS.length - 1));

    const sentIds = world.messages.flatMap((m) => (m.externalMessageId ? [m.externalMessageId] : []));
    expect(sends.map((s) => s.messageId).sort()).toEqual(sentIds.sort());
    expect(new Set(sentIds).size).toBe(sentIds.length);

    expect(sends.filter((s) => !isWithinActiveWindow(s.at, world.settings.activeHours))).toEqual([]);

    for (const id of IDS) {
      for (let day = 0; day < DAYS; day += 1) {
        const dayKey = warmerDayKey(addSeconds(START, day * 86_400));
        const counters = world.day(id, dayKey);
        const phase = resolveRampPhase(day + 1, world.settings.phases).settings;
        // Nenhuma nota cai abaixo do limiar nesta simulação: teto cheio.
        const cap = dailyMessageCap({ numberId: id, dayKey, phase, healthScore: null }, world.settings.health);
        expect(counters.sent).toBeGreaterThan(0);
        expect(counters.sent).toBeLessThanOrEqual(cap);
        expect(counters.newPartners).toBeLessThanOrEqual(phase.newPartnersPerDay);
        expect(counters.failed).toBe(0);
      }
      expect(world.number(id).activeDays).toBe(DAYS);
    }

    const perPairDay = new Map<string, number>();
    for (const d of world.dialogues) {
      const key = `${d.pairId}:${warmerDayKey(d.startedAt)}`;
      perPairDay.set(key, (perPairDay.get(key) ?? 0) + 1);
    }
    expect(Math.max(...perPairDay.values())).toBeLessThanOrEqual(world.settings.maxDialoguesPerPairPerDay);

    expect(world.dialogues.filter((d) => d.status === WarmerDialogueStatus.ABORTED)).toEqual([]);
    expect(world.events).toEqual([]);
    const delivered = world.messages.filter((m) => m.receivedAt).length;
    const counted = [...world.days.values()].reduce((sum, c) => sum + c.delivered, 0);
    expect(counted).toBe(delivered);
  }, 60_000);
});
