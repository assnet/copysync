import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { IngestIncomingMessageUseCase } from '../modules/chat/application/use-cases/IngestIncomingMessageUseCase';
import { registerChatIncomingMessageListener } from '../modules/chat/infrastructure/listeners/ChatIncomingMessageListener';
import { PrismaChatContactRepository } from '../modules/chat/infrastructure/repositories/PrismaChatContactRepository';
import { PrismaChatConversationRepository } from '../modules/chat/infrastructure/repositories/PrismaChatConversationRepository';
import { PrismaChatMessageRepository } from '../modules/chat/infrastructure/repositories/PrismaChatMessageRepository';
import { chatIngestComposition } from '../modules/messaging/infrastructure/ingestGate/chatIngestComposition';
import { PrismaSessionRepository } from '../modules/sessions/infrastructure/repositories/PrismaSessionRepository';
import type { WarmerNotificationRequest } from '../modules/warmer/application/ports/IWarmerNotificationTrigger';
import type { WarmerNumber } from '../modules/warmer/domain/entities/WarmerEntities';
import { warmerDayKey } from '../modules/warmer/domain/services/activeWindow';
import { DEFAULT_ENGINE_SETTINGS, type WarmerEngineSettings } from '../modules/warmer/domain/services/engineSettings';
import { fixtureEngineSettings } from '../modules/warmer/domain/services/engineSettingsFixture';
import { seededRng } from '../modules/warmer/domain/services/rampPolicy';
import { WarmerExecutorJob } from '../modules/warmer/infrastructure/jobs/WarmerExecutorJob';
import { WarmerEngineListener } from '../modules/warmer/infrastructure/listeners/WarmerEngineListener';
import { warmerFixtures } from '../modules/warmer/infrastructure/repositories/warmerIntFixtures';
import { warmerPeerSuppression } from '../modules/warmer/infrastructure/suppression/warmerSuppressionContainer';
import { buildWarmerEngineUseCases } from '../modules/warmer/infrastructure/warmerEngineContainer';
import { warmerContainer } from '../modules/warmer/infrastructure/warmerContainer';
import { prisma } from '../shared/database/prisma.client';
import { internalEventBus } from '../shared/events/InternalEventBus';

/**
 * Motor do Aquecedor de ponta a ponta: Postgres real, repositórios, listener, executor e chat de produção; só a engine é
 * falsa e o relógio é virtual. Fica em `app/` porque o módulo do aquecedor não pode importar o chat.
 */
const fx = warmerFixtures('e2e');
const MINUTE = 60_000;
/** Segunda-feira, 08:00 em Brasília. */
const START = new Date('2026-12-07T11:00:00.000Z');
const DAY_MINUTES = 14 * 60;

interface Delivery {
  at: number;
  run: () => void;
}

async function world(settings: Partial<WarmerEngineSettings>, seed: string) {
  let now = new Date(START);
  const rng = seededRng(seed);
  const numbers: WarmerNumber[] = [];
  const tenants = [await fx.tenant(), await fx.tenant(), await fx.tenant()];
  for (const tenantId of tenants) {
    await prisma.tenantProduct.create({ data: { tenantId, product: 'WARMER', status: 'ACTIVE', source: 'ADMIN' } });
    await prisma.tenantEntitlement.create({ data: { tenantId, key: 'warmer_numbers', value: 5 } });
  }
  // 4 números de 3 contas, alternando os workers; o 1º e o 2º são da mesma conta em workers diferentes.
  for (const [i, tenantId] of [tenants[0]!, tenants[0]!, tenants[1]!, tenants[2]!].entries()) {
    const owner = i % 2 === 0 ? fx.worker1 : fx.worker2;
    numbers.push(await fx.enrolled({ tenantId, owner, leaseMs: 60 * MINUTE, now: new Date(START.getTime() - 60 * MINUTE) }));
  }
  const previous = await warmerContainer.settings.get();
  await warmerContainer.settings.save(
    // Rampa e janela fixas: o dia simulado (08:00 + 14 h) e os volumes esperados dependem delas.
    { ...fixtureEngineSettings(), enabled: true, content: { ...DEFAULT_ENGINE_SETTINGS.content, aiPercent: 0 }, ...settings },
    null,
    previous?.updatedAt ?? null,
  );
  await warmerContainer.settingsProvider.refresh();
  warmerPeerSuppression().invalidate();

  const pending: Delivery[] = [];
  const later = (seconds: number, run: () => void) => pending.push({ at: now.getTime() + seconds * 1_000, run });
  const sends: { messageId: string; from: string; to: string }[] = [];
  const blocked = new Set<string>();
  const notices: WarmerNotificationRequest[] = [];

  const useCases = buildWarmerEngineUseCases({
    engine: {
      sendPresence: async () => undefined,
      markMessagesRead: async (input) => {
        const reader = numbers.find((n) => n.sessionId === input.sessionId)!;
        const author = numbers.find((n) => n.phone === input.remoteJid)!;
        if (blocked.has(reader.id)) return;
        later(1, () =>
          input.messageIds.forEach((messageId) =>
            internalEventBus.emit('MESSAGE_READ', { type: 'MESSAGE_READ', sessionId: author.sessionId, tenantId: author.tenantId, messageId }),
          ),
        );
      },
      sendTextMessage: async (input) => {
        const sender = numbers.find((n) => n.sessionId === input.sessionId)!;
        const recipient = numbers.find((n) => n.phone === input.to)!;
        const messageId = randomUUID();
        sends.push({ messageId, from: sender.id, to: recipient.id });
        if (!blocked.has(sender.id)) {
          const received = () =>
            internalEventBus.emit('MESSAGE_RECEIVED', {
              type: 'MESSAGE_RECEIVED', sessionId: recipient.sessionId, tenantId: recipient.tenantId, from: sender.phone,
              body: input.body, externalMessageId: messageId, isGroup: false,
            });
          later(rng() * 50, received);
          if (rng() < 0.3) later(rng() * 100, received);
          later(rng() * 50, () =>
            internalEventBus.emit('MESSAGE_DELIVERED', { type: 'MESSAGE_DELIVERED', sessionId: sender.sessionId, tenantId: sender.tenantId, messageId }),
          );
        }
        return { messageId, sentAt: now };
      },
      createOutboundMessageId: async () => randomUUID(),
      sendMediaMessage: async () => {
        throw new Error('sem mídia neste teste');
      },
    },
    notifications: { notify: (request) => void notices.push(request) },
    clock: () => now,
    sleep: async () => undefined,
    rng,
  });

  // Contador de eventos em curso: o barramento não espera os listeners.
  let inFlight = 0;
  const tracked = <I, O>(useCase: { execute(input: I): Promise<O> }) => ({
    execute: async (input: I): Promise<O> => {
      inFlight += 1;
      try {
        return await useCase.execute(input);
      } finally {
        inFlight -= 1;
      }
    },
  });
  const listener = new WarmerEngineListener({
    bus: internalEventBus,
    peers: warmerPeerSuppression(),
    inbound: tracked(useCases.inbound),
    receipt: tracked(useCases.receipt),
    rejected: tracked(useCases.rejected),
    sessionDown: tracked(useCases.sessionDown),
    enrollDedicated: { execute: async () => undefined },
    now: () => now,
  });
  listener.start();

  // Dois executores por worker: disputam a mesma fila.
  const executors = [fx.worker1, fx.worker1, fx.worker2, fx.worker2].map(
    (workerId) =>
      new WarmerExecutorJob({ workerId, queue: warmerContainer.queue, send: useCases.send, read: useCases.read, isOpen: () => true, concurrency: 3, now: () => now }),
  );
  const settle = async () => {
    do await new Promise((resolve) => setTimeout(resolve, 1));
    while (inFlight > 0 || executors.some((e) => e.busySlots > 0));
  };

  const failedSteps: string[] = [];
  /** Um dia de janela, minuto a minuto; a noite é pulada. */
  const liveDay = async (day: number, minutes = DAY_MINUTES) => {
    for (let minute = 0; minute < minutes; minute += 1) {
      now = new Date(START.getTime() + day * 24 * 60 * MINUTE + minute * MINUTE);
      for (const due of pending.filter((p) => p.at <= now.getTime())) {
        pending.splice(pending.indexOf(due), 1);
        due.run();
        await settle();
      }
      await useCases.plan.execute({ now });
      await Promise.all(executors.map((e) => e.runTick()));
      await settle();
      if (minute % 5 === 0) failedSteps.push(...(await useCases.maintenance.execute({ now })).failedSteps);
    }
  };
  return { numbers, sends, blocked, notices, failedSteps, liveDay, stop: () => listener.stop(), now: () => now };
}

let current: Awaited<ReturnType<typeof world>> | undefined;

beforeAll(() => {
  registerChatIncomingMessageListener(
    new IngestIncomingMessageUseCase(
      new PrismaChatContactRepository(prisma),
      new PrismaChatConversationRepository(prisma),
      new PrismaChatMessageRepository(prisma),
      new PrismaSessionRepository(),
      chatIngestComposition().gate,
      chatIngestComposition().suppression,
    ),
  );
});

afterEach(async () => {
  current?.stop();
  // O planejador é global: números de um cenário não podem entrar no outro.
  await prisma.warmerNumber.deleteMany({ where: { tenant: { slug: { startsWith: fx.run } } } });
});

afterAll(async () => {
  await prisma.platformSetting.deleteMany({ where: { key: 'warmer_engine' } });
  await prisma.chatMessage.deleteMany({ where: { tenant: { slug: { startsWith: fx.run } } } });
  await fx.cleanup();
});

describe('motor do aquecedor de ponta a ponta', () => {
  it('dois dias: todos trocam com todos, sem duplicar, com diário certo e nada no chat', async () => {
    current = await world({}, 'dois-dias');
    const { numbers, sends, failedSteps, liveDay } = current;
    await liveDay(0);
    await liveDay(1);
    expect(failedSteps).toEqual([]);

    const ids = numbers.map((n) => n.id);
    const messages = await prisma.warmerMessage.findMany({ where: { senderId: { in: ids } } });
    const dialogues = await prisma.warmerDialogue.findMany({ where: { initiatorId: { in: ids } } });

    const directions = new Set(messages.filter((m) => m.receivedAt).map((m) => `${m.senderId}>${m.recipientId}`));
    expect(directions.size).toBe(12);

    // Cada envio da engine é um turno gravado, e nenhum turno saiu duas vezes.
    const recorded = messages.flatMap((m) => (m.externalMessageId ? [m.externalMessageId] : []));
    expect(sends.map((s) => s.messageId).sort()).toEqual([...recorded].sort());
    expect(new Set(recorded).size).toBe(recorded.length);

    expect(dialogues.filter((d) => d.status === 'ABORTED')).toEqual([]);
    const done = dialogues.filter((d) => d.status === 'DONE');
    expect(done.length).toBeGreaterThan(6);
    for (const d of done) {
      const turns = messages.filter((m) => m.dialogueId === d.id);
      expect(turns).toHaveLength(d.turns);
      expect(turns.every((m) => m.status === 'SENT' && m.receivedAt && m.deliveredAt)).toBe(true);
    }

    const daily = await prisma.warmerNumberDaily.findMany({ where: { numberId: { in: ids } } });
    for (const id of ids) {
      const own = daily.filter((d) => d.numberId === id);
      const total = (key: 'sent' | 'received' | 'delivered' | 'read' | 'failed' | 'newPartners') => own.reduce((sum, d) => sum + d[key], 0);
      const outgoing = messages.filter((m) => m.senderId === id);
      expect(total('sent')).toBe(outgoing.filter((m) => m.status === 'SENT').length);
      expect(total('delivered')).toBe(outgoing.filter((m) => m.deliveredAt).length);
      expect(total('read')).toBe(outgoing.filter((m) => m.readAt).length);
      expect(total('read')).toBeGreaterThan(0);
      expect(total('received')).toBe(messages.filter((m) => m.recipientId === id && m.receivedAt).length);
      expect(total('failed')).toBe(0);
      expect(total('newPartners')).toBe(3);
      expect(own.map((d) => d.dayKey).sort()).toEqual(['2026-12-07', '2026-12-08']);
      const number = await warmerContainer.numbers.findByIdForPlatform(id);
      expect(number).toMatchObject({ status: 'ACTIVE', breakerState: 'CLOSED', activeDays: 2 });
    }
    expect(await prisma.warmerRestrictionEvent.count({ where: { numberId: { in: ids } } })).toBe(0);

    const tenantIds = numbers.map((n) => n.tenantId);
    const chat = { where: { tenantId: { in: tenantIds } } };
    const chatRows = async () => [await prisma.chatContact.count(chat), await prisma.chatConversation.count(chat), await prisma.chatMessage.count(chat)];
    expect(await chatRows()).toEqual([0, 0, 0]);
    // Sanidade: mensagem de cliente na mesma sessão entra no chat.
    const [first] = numbers;
    internalEventBus.emit('MESSAGE_RECEIVED', {
      type: 'MESSAGE_RECEIVED', sessionId: first!.sessionId, tenantId: first!.tenantId, from: '5511988880000', body: 'quero comprar',
      externalMessageId: randomUUID(), isGroup: false,
    });
    await expect.poll(chatRows, { timeout: 5_000 }).toEqual([1, 1, 1]);
  }, 240_000);

  it('número que não entrega a ninguém é pausado por restrição, com um evento e um aviso; os outros seguem', async () => {
    current = await world({ delays: { ...DEFAULT_ENGINE_SETTINGS.delays, betweenDialoguesMinutes: [12, 25] } }, 'bloqueado');
    const { numbers, blocked, notices, liveDay, sends } = current;
    await liveDay(0);
    const [suspect, ...healthy] = numbers;
    blocked.add(suspect!.id);
    await liveDay(1);
    const sentBySuspect = sends.filter((s) => s.from === suspect!.id).length;
    await liveDay(2, 180);

    const number = await warmerContainer.numbers.findByIdForPlatform(suspect!.id);
    expect(number).toMatchObject({ status: 'PAUSED', pauseReason: 'RESTRICTION' });
    const events = await prisma.warmerRestrictionEvent.findMany({ where: { numberId: { in: numbers.map((n) => n.id) } } });
    expect(events.map((e) => [e.numberId, e.signal, e.resolvedAt])).toEqual([[suspect!.id, 'UNDELIVERED_OUTBOUND', null]]);
    expect(notices.filter((n) => n.kind === 'RESTRICTION')).toHaveLength(1);
    expect(sends.filter((s) => s.from === suspect!.id)).toHaveLength(sentBySuspect);
    for (const { id } of healthy) {
      expect(await warmerContainer.numbers.findByIdForPlatform(id)).toMatchObject({ status: 'ACTIVE', breakerState: 'CLOSED' });
      expect((await warmerContainer.daily.find(id, warmerDayKey(current.now())))?.sent ?? 0).toBeGreaterThan(0);
    }
  }, 240_000);
});
