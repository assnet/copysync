import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import type { WarmerSendJob } from '../../domain/contracts/IWarmerMessageQueue';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerDialogueSource,
  WarmerMessageKind,
  WarmerPauseReason,
  WarmerStrategy,
} from '../../domain/enums/WarmerEnums';
import { PrismaWarmerDailyRepository } from './PrismaWarmerDailyRepository';
import { PrismaWarmerDialogueRepository } from './PrismaWarmerDialogueRepository';
import { PrismaWarmerMessageQueue } from './PrismaWarmerMessageQueue';
import { PrismaWarmerPairRepository } from './PrismaWarmerPairRepository';
import { warmerFixtures } from './warmerIntFixtures';

const fx = warmerFixtures('queue');
const queue = new PrismaWarmerMessageQueue(prisma);
const dialogues = new PrismaWarmerDialogueRepository(prisma);
const pairs = new PrismaWarmerPairRepository(prisma);
const daily = new PrismaWarmerDailyRepository(prisma);

const now = new Date('2026-12-03T15:00:00.000Z');
const DAY = '2026-12-03';
const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const keep = <T>(x: T) => x;

const create = (a: WarmerNumber, b: WarmerNumber, turns = 3, when = now) =>
  dialogues.create({
    initiatorId: a.id, responderId: b.id, strategy: WarmerStrategy.COVERAGE, source: WarmerDialogueSource.SCRIPT, scriptId: null,
    turns: Array.from({ length: turns }, (_, i) => ({ kind: WarmerMessageKind.TEXT, body: `turno ${i}`, mediaAssetId: null, typingMs: 1500 })),
    firstDueAt: when, now: when, dayKey: DAY,
  });

/** Par A (worker 1) × B (worker 2) com conversa criada. */
async function pairOf(turns = 3) {
  const a = await fx.enrolled({ owner: fx.worker1 });
  const b = await fx.enrolled({ owner: fx.worker2 });
  const dialogue = (await create(a, b, turns))!;
  return { a, b, dialogue };
}

const messageOf = (dialogueId: string, turn: number) =>
  prisma.warmerMessage.findUniqueOrThrow({ where: { dialogueId_turn: { dialogueId, turn } } });

const sent = (job: WarmerSendJob, externalMessageId: string, sentAt = at(5)) =>
  queue.confirmSent({ messageId: job.message.id, claimToken: job.message.claimToken, externalMessageId, sentAt, dayKey: DAY, breaker: keep });

const received = (messageId: string, over: { receivedAt?: Date; nextDueAt?: Date } = {}) =>
  queue.confirmReceived({
    messageId, inboundExternalId: null, receivedAt: at(6), dayKey: DAY, readDueAt: at(10), nextDueAt: at(20),
    restUntil: { sender: at(600), recipient: at(900) }, ...over,
  });

const rejectInput = (a: WarmerNumber, externalMessageId: string) => ({
  senderSessionId: a.sessionId, externalMessageId, errorCode: 'ACCOUNT_RESTRICTED',
  abortReason: WarmerAbortReason.SEND_FAILED, nextPlanAt: at(600), now: at(8), dayKey: DAY,
});

const failInput = (job: WarmerSendJob) => ({
  messageId: job.message.id, claimToken: job.message.claimToken, outcome: 'FAILED' as const, errorCode: 'MESSAGE_SEND_FAILED', rateLimited: false,
  abortReason: WarmerAbortReason.SEND_FAILED, nextPlanAt: at(600), now: at(5), dayKey: DAY, breaker: keep,
});

describe('recusa do canal depois do envio', () => {
  it('turno enviado vira falha, a conversa termina e o envio sai do diário; repetida não conta de novo', async () => {
    const { a, b, dialogue } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, now))!;
    await sent(job, 'wa-rej-1');
    expect(await queue.rejectSent({ ...rejectInput(a, 'wa-rej-1'), senderSessionId: b.sessionId })).toBeNull();
    expect(await queue.rejectSent(rejectInput(a, 'wa-rej-1'))).toEqual({ senderId: a.id });
    expect(await queue.rejectSent(rejectInput(a, 'wa-rej-1'))).toBeNull();

    expect(await messageOf(dialogue.id, 0)).toMatchObject({ status: 'FAILED', errorCode: 'ACCOUNT_RESTRICTED', sentAt: null });
    expect(await messageOf(dialogue.id, 1)).toMatchObject({ status: 'SKIPPED' });
    expect(await prisma.warmerDialogue.findUniqueOrThrow({ where: { id: dialogue.id } })).toMatchObject({ status: 'ABORTED', abortReason: 'SEND_FAILED' });
    expect(await daily.find(a.id, DAY)).toMatchObject({ sent: 0, failed: 1 });
    expect((await fx.numbers.findByIdForPlatform(b.id))!.nextPlanAt).toEqual(at(600));
    await releaseAll();
  });

  it('mídia recusada antes da confirmação: falha sem mexer em sent, e a confirmação tardia não a ressuscita', async () => {
    const { a, dialogue } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, now))!;
    await queue.attachExternalId(job.message.id, job.message.claimToken, 'wa-rej-2');
    expect(await queue.rejectSent(rejectInput(a, 'wa-rej-2'))).toEqual({ senderId: a.id });
    expect(await sent(job, 'wa-rej-2')).toBeNull();
    expect(await messageOf(dialogue.id, 0)).toMatchObject({ status: 'FAILED' });
    expect(await daily.find(a.id, DAY)).toMatchObject({ sent: 0, failed: 1 });
    await releaseAll();
  });

  it('mensagem que chegou não vira recusada', async () => {
    const { a, dialogue } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, now))!;
    await sent(job, 'wa-rej-3');
    await received(job.message.id);
    expect(await queue.rejectSent(rejectInput(a, 'wa-rej-3'))).toBeNull();
    expect(await messageOf(dialogue.id, 0)).toMatchObject({ status: 'SENT' });
    await releaseAll();
  });
});

/** Cada teste drena só os próprios workers: os anteriores ficam sem lease. */
async function releaseAll() {
  await prisma.session.updateMany({ where: { ownerWorkerId: { in: [fx.worker1, fx.worker2] } }, data: { ownerWorkerId: null } });
}

afterAll(fx.cleanup);

describe('criação da conversa', () => {
  it('só o 1º turno nasce vencendo, remetentes alternam e o par conta uma vez', async () => {
    const { a, b, dialogue } = await pairOf(3);
    const rows = await prisma.warmerMessage.findMany({ where: { dialogueId: dialogue.id }, orderBy: { turn: 'asc' } });
    expect(rows.map((m) => [m.status, m.senderId, m.dueAt])).toEqual([['DUE', a.id, now], ['PLANNED', b.id, null], ['PLANNED', a.id, null]]);
    expect(rows[0]).toMatchObject({ senderSessionId: a.sessionId, recipientSessionId: b.sessionId });
    expect(await fx.numbers.findByIdForPlatform(a.id)).toMatchObject({ dialoguesInitiated: 1 });
    expect(await daily.find(a.id, DAY)).toMatchObject({ newPartners: 1 });

    await dialogues.abortRunning({ numberIds: [a.id], reason: WarmerAbortReason.SESSION_DOWN, now, nextPlanAt: null });
    // No outro sentido é o mesmo par: não é contato novo.
    expect(await create(b, a, 2, at(60))).not.toBeNull();
    expect(await daily.find(b.id, DAY)).toMatchObject({ newPartners: 1 });
    const [low, high] = [a.id, b.id].sort();
    expect(await pairs.listHistory([a.id, b.id], new Date('2026-12-03T03:00:00.000Z'))).toEqual([
      { lowNumberId: low, highNumberId: high, dialogues: 2, lastDialogueAt: at(60), dialoguesToday: 2 },
    ]);
    expect(await pairs.listHistory([a.id, b.id], at(30))).toMatchObject([{ dialoguesToday: 1 }]);
    await releaseAll();
  });

  it('criações simultâneas sobre os mesmos números, em qualquer papel: só uma vale e nada sobra', async () => {
    const [a, b, c] = [await fx.enrolled(), await fx.enrolled(), await fx.enrolled()];
    const results = await Promise.all([create(a, b), create(b, a), create(c, a), create(b, c), create(a, c)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await prisma.warmerDialogue.count({ where: { initiatorId: { in: [a.id, b.id, c.id] } } })).toBe(1);
    expect(await prisma.warmerPair.count({ where: { lowNumberId: { in: [a.id, b.id, c.id] } } })).toBe(1);
    const plannable = (await fx.numbers.listPlannable(now, DAY)).map((n) => n.id);
    expect([a, b, c].filter((n) => plannable.includes(n.id))).toHaveLength(1);
    await releaseAll();
  });

  it('não cria com lado pausado ou disjuntor aberto', async () => {
    const [a, b, c] = [await fx.enrolled(), await fx.enrolled(), await fx.enrolled()];
    await prisma.warmerNumber.update({ where: { id: b.id }, data: { status: 'PAUSED' } });
    await prisma.warmerNumber.update({ where: { id: c.id }, data: { breakerState: 'OPEN', breakerUntil: at(-60) } });
    expect(await create(a, b)).toBeNull();
    expect(await create(a, c)).toBeNull();
    expect(await create(a, a)).toBeNull();
    await releaseAll();
  });
});

describe('roteiros recentes', () => {
  it('últimos do par em qualquer sentido e os de cada número desde a data, sem repetir', async () => {
    const [a, b, c] = [await fx.enrolled(), await fx.enrolled(), await fx.enrolled()];
    const run = async (x: WarmerNumber, y: WarmerNumber, scriptId: string | null, when: Date) => {
      const d = (await create(x, y, 2, when))!;
      await prisma.warmerDialogue.update({ where: { id: d.id }, data: { scriptId } });
      await dialogues.abortRunning({ numberIds: [x.id], reason: WarmerAbortReason.SESSION_DOWN, now: when, nextPlanAt: null });
    };
    const id = (n: number) => `warmer-script-0${n}`;
    await run(a, b, id(1), at(-5000));
    await run(b, a, id(2), at(-4000));
    await run(a, b, id(3), at(-3000));
    await run(a, b, null, at(-2500));
    await run(c, a, id(4), at(-2000));
    await run(b, c, id(5), at(-100));
    await run(c, b, id(3), at(-50));
    const recent = (since: Date, lastOfPair: number) => dialogues.recentScriptIds({ numberIds: [b.id, a.id], since, lastOfPair });
    expect((await recent(at(-200), 2)).sort()).toEqual([id(2), id(3), id(5)]);
    expect((await recent(at(-2200), 1)).sort()).toEqual([id(3), id(4), id(5)]);
    await releaseAll();
  });
});

describe('envio', () => {
  it('só o dono da sessão com lease vivo pega o turno, e claims simultâneos pegam uma vez', async () => {
    const { a, b, dialogue } = await pairOf();
    expect(await queue.claimDueSend(fx.worker2, at(1))).toBeNull();
    expect(await queue.claimDueSend(fx.worker1, at(-1))).toBeNull();
    await prisma.session.update({ where: { id: a.sessionId }, data: { leaseUntil: new Date(Date.now() - 1000) } });
    expect(await queue.claimDueSend(fx.worker1, at(1))).toBeNull();
    await prisma.session.update({ where: { id: a.sessionId }, data: { leaseUntil: new Date(Date.now() + 600_000), status: 'DISCONNECTED' } });
    expect(await queue.claimDueSend(fx.worker1, at(1))).toBeNull();
    await prisma.session.update({ where: { id: a.sessionId }, data: { status: 'CONNECTED' } });

    const claims = (await Promise.all(Array.from({ length: 8 }, () => queue.claimDueSend(fx.worker1, at(1))))).filter(Boolean);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({
      message: { dialogueId: dialogue.id, turn: 0, status: 'SENDING', claimedAt: at(1) },
      sender: { id: a.id }, recipient: { id: b.id, phone: b.phone }, asset: null, pendingRead: null,
    });
    await releaseAll();
  });

  it('um turno em envio por número, mesmo com dois vencidos e claims simultâneos', async () => {
    const { a, dialogue } = await pairOf();
    await prisma.warmerMessage.update({ where: { dialogueId_turn: { dialogueId: dialogue.id, turn: 2 } }, data: { status: 'DUE', dueAt: now } });
    for (let round = 0; round < 10; round += 1) {
      const claims = (await Promise.all([1, 2, 3, 4].map(() => queue.claimDueSend(fx.worker1, at(1))))).filter(Boolean);
      expect(claims.length).toBe(1);
      expect(await prisma.warmerMessage.count({ where: { senderId: a.id, status: 'SENDING' } })).toBe(1);
      await prisma.warmerMessage.updateMany({ where: { senderId: a.id, status: 'SENDING' }, data: { status: 'DUE' } });
    }
    await releaseAll();
  });

  it('número pausado ou conversa encerrada não é pego, e o já pego descobre antes de enviar', async () => {
    const { a, b } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
    const still = () => queue.canStillSend(job.message.id, job.message.claimToken, fx.worker1);
    expect(await still()).toBe(true);
    expect(await queue.canStillSend(job.message.id, 'outro', fx.worker1)).toBe(false);
    expect(await queue.canStillSend(job.message.id, job.message.claimToken, fx.worker2)).toBe(false);
    await fx.numbers.pause({
      tenantId: b.tenantId, numberId: b.id, reason: WarmerPauseReason.USER, now: at(2),
      abort: { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: at(300) },
    });
    expect(await still()).toBe(false);
    expect((await fx.numbers.findByIdForPlatform(a.id))!.nextPlanAt!.getTime()).toBeGreaterThanOrEqual(at(300).getTime());
    expect(await queue.claimDueSend(fx.worker1, at(3))).toBeNull();
    await releaseAll();
  });

  it('devolve o turno só antes de qualquer envio', async () => {
    await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
    const claim = { messageId: job.message.id, claimToken: job.message.claimToken };
    expect(await queue.releaseSend({ ...claim, claimToken: 'outro', dueAt: at(50) })).toBe(false);
    expect(await queue.releaseSend({ ...claim, dueAt: at(50) })).toBe(true);
    expect(await queue.claimDueSend(fx.worker1, at(49))).toBeNull();
    const again = (await queue.claimDueSend(fx.worker1, at(50)))!;
    expect(again.message.claimToken).not.toBe(job.message.claimToken);
    expect(await sent(job, 'velho')).toBeNull();
    await queue.attachExternalId(again.message.id, again.message.claimToken, fx.uid());
    expect(await queue.releaseSend({ messageId: again.message.id, claimToken: again.message.claimToken, dueAt: at(90) })).toBe(false);
    await releaseAll();
  });

  it('confirmação e falha só com o claim; o 1º envio do dia soma um dia ativo', async () => {
    const { a, b, dialogue } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
    expect(await queue.failSend({ ...failInput(job), claimToken: 'outro' })).toBeNull();
    expect(await sent(job, fx.uid())).toMatchObject({ opened: false, number: { id: a.id, activeDays: 1, lastActiveDayKey: DAY } });
    expect(await sent(job, fx.uid())).toBeNull();
    expect(await queue.failSend(failInput(job))).toBeNull();
    expect(await daily.find(a.id, DAY)).toMatchObject({ sent: 1, failed: 0 });

    await received(job.message.id, { nextDueAt: at(7) });
    const reply = (await queue.claimDueSend(fx.worker2, at(8)))!;
    const outcome = await queue.failSend({
      ...failInput(reply), rateLimited: true,
      breaker: (x) => ({ ...x, breakerState: WarmerBreakerState.OPEN, breakerUntil: at(999), consecutiveFailures: 1 }),
    });
    expect(outcome).toMatchObject({ opened: true, number: { id: b.id, breakerState: 'OPEN', breakerOpenedAt: at(5), nextPlanAt: expect.any(Date) } });
    expect(await daily.find(b.id, DAY)).toMatchObject({ sent: 0, failed: 1, rateLimited: 1, received: 1 });
    expect(await prisma.warmerDialogue.findUnique({ where: { id: dialogue.id } })).toMatchObject({ status: 'ABORTED', abortReason: 'SEND_FAILED' });
    expect((await messageOf(dialogue.id, 2)).status).toBe('SKIPPED');
    await releaseAll();
  });
});

describe('recebimento e recibos', () => {
  it('conversa completa: lido pendente vai junto do próximo turno e o fim aplica o descanso de cada lado', async () => {
    const { a, b, dialogue } = await pairOf(2);
    const first = (await queue.claimDueSend(fx.worker1, at(1)))!;
    const ext = fx.uid();
    await sent(first, ext);
    const match = (await queue.findInbound({ recipientSessionId: b.sessionId, senderPhone: a.phone, externalMessageId: ext, body: 'x' }))!;
    expect(match).toMatchObject({ message: { id: first.message.id }, next: { turn: 1, senderId: b.id, status: 'PLANNED' } });
    expect(await received(match.message.id)).toBe('SCHEDULED');
    expect(await received(match.message.id, { nextDueAt: at(1) })).toBe('DUPLICATE');
    expect(await messageOf(dialogue.id, 1)).toMatchObject({ status: 'DUE', dueAt: at(20) });

    const reply = (await queue.claimDueSend(fx.worker2, at(20)))!;
    expect(reply.pendingRead).toEqual({ externalMessageId: ext });
    expect(await queue.claimDueRead(fx.worker2, at(60), 10)).toEqual([]);
    const replyExt = fx.uid();
    await sent(reply, replyExt, at(21));
    expect(await received(reply.message.id)).toBe('FINISHED');
    expect(await prisma.warmerDialogue.findUnique({ where: { id: dialogue.id } })).toMatchObject({ status: 'DONE', finishedAt: at(6) });
    // Remetente do último turno = B.
    expect((await fx.numbers.findByIdForPlatform(b.id))!.nextPlanAt).toEqual(at(600));
    expect((await fx.numbers.findByIdForPlatform(a.id))!.nextPlanAt).toEqual(at(900));

    expect(await queue.claimDueRead(fx.worker2, at(60), 10)).toEqual([]);
    const reads = (await Promise.all([1, 2, 3].map(() => queue.claimDueRead(fx.worker1, at(60), 10)))).flat();
    expect(reads).toEqual([
      { messageId: reply.message.id, tenantId: a.tenantId, sessionId: a.sessionId, senderPhone: b.phone, externalMessageId: replyExt },
    ]);
    await releaseAll();
  });

  it('recebida antes de confirmar o envio casa pelo texto do turno em aberto; mensagem de pessoa real não casa', async () => {
    const { a, b } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
    const find = (over: object) =>
      queue.findInbound({ recipientSessionId: b.sessionId, senderPhone: a.phone, externalMessageId: fx.uid(), body: 'turno 0', ...over });
    expect(await find({ body: 'oi, é o fulano' })).toBeNull();
    expect(await find({ senderPhone: '5511900000000' })).toBeNull();
    expect(await find({ recipientSessionId: a.sessionId })).toBeNull();
    expect((await find({}))!.message.id).toBe(job.message.id);
    expect(await received(job.message.id)).toBe('SCHEDULED');
    await sent(job, 'ext-tardio');
    expect(await prisma.warmerMessage.findUnique({ where: { id: job.message.id } })).toMatchObject({ status: 'SENT', receivedAt: at(6), deliveredAt: at(6) });
    await releaseAll();
  });

  it('entregue conta uma vez no remetente, com recibo e recebimento em qualquer ordem e em corrida', async () => {
    for (const order of ['receipt-first', 'inbound-first', 'together'] as const) {
      const { a, b } = await pairOf();
      const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
      const ext = fx.uid();
      await sent(job, ext);
      const receipt = (kind: 'DELIVERED' | 'READ') =>
        queue.recordReceipt({ senderSessionId: a.sessionId, externalMessageId: ext, kind, at: at(7), dayKey: DAY });
      if (order === 'receipt-first') { await receipt('READ'); await received(job.message.id); await receipt('DELIVERED'); }
      if (order === 'inbound-first') { await received(job.message.id); await receipt('DELIVERED'); await receipt('READ'); }
      if (order === 'together') await Promise.all([receipt('DELIVERED'), received(job.message.id), receipt('READ'), received(job.message.id), receipt('READ')]);
      expect(await receipt('READ')).toBe(false);
      expect(await daily.find(a.id, DAY)).toMatchObject({ sent: 1, delivered: 1, read: 1, received: 0 });
      expect(await daily.find(b.id, DAY)).toMatchObject({ received: 1, delivered: 0 });
      expect(await queue.recordReceipt({ senderSessionId: b.sessionId, externalMessageId: ext, kind: 'READ', at: now, dayKey: DAY })).toBe(false);
      await releaseAll();
    }
  });

  it('recebida depois de a conversa ser encerrada só registra', async () => {
    const { a, dialogue } = await pairOf();
    const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
    await sent(job, fx.uid());
    const [aborted] = await dialogues.abortRunning({ numberIds: [a.id], reason: WarmerAbortReason.SESSION_DOWN, now, nextPlanAt: null });
    expect(aborted).toMatchObject({ dialogueId: dialogue.id, stoppedAt: { messageId: job.message.id, senderId: a.id, status: 'SENT' } });
    expect(await received(job.message.id)).toBe('RECORDED');
    expect((await messageOf(dialogue.id, 1)).status).toBe('SKIPPED');
    await releaseAll();
  });

  it('encerrar e receber ao mesmo tempo nunca deixa turno vivo em conversa encerrada', async () => {
    for (let i = 0; i < 10; i += 1) {
      const { a, b, dialogue } = await pairOf();
      const job = (await queue.claimDueSend(fx.worker1, at(1)))!;
      await Promise.all([
        sent(job, fx.uid()),
        received(job.message.id),
        fx.numbers.pause({
          tenantId: b.tenantId, numberId: b.id, reason: WarmerPauseReason.USER, now,
          abort: { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: at(60) },
        }),
        dialogues.abortRunning({ numberIds: [a.id], reason: WarmerAbortReason.SESSION_DOWN, now, nextPlanAt: at(60) }),
      ]);
      const live = await prisma.warmerMessage.count({ where: { dialogueId: dialogue.id, status: { in: ['DUE', 'PLANNED', 'SENDING'] } } });
      expect(live).toBe(0);
      expect(await prisma.warmerDialogue.count({ where: { id: dialogue.id, status: 'RUNNING' } })).toBe(0);
      await releaseAll();
    }
  });
});

describe('prazos e retenção', () => {
  it('turno preso em envio fecha como falho uma vez; se o destinatário recebeu, a conversa segue', async () => {
    const lost = await pairOf();
    const lostJob = (await queue.claimDueSend(fx.worker1, at(1)))!;
    const arrived = await pairOf();
    const arrivedJob = (await queue.claimDueSend(fx.worker1, at(1)))!;
    await received(arrivedJob.message.id);
    const close = (claimedBefore: Date) => queue.closeStuck({ claimedBefore, now: at(200), dayKey: DAY, nextPlanAt: at(900) });
    expect(await close(at(0))).toEqual({ failed: [], recovered: 0 });
    const results = await Promise.all([close(at(1)), close(at(1))]);
    const ours = [lost.a.id, arrived.a.id];
    expect(results.flatMap((r) => r.failed).filter((f) => ours.includes(f.senderId))).toEqual([{ messageId: lostJob.message.id, senderId: lost.a.id }]);
    expect(results.reduce((n, r) => n + r.recovered, 0)).toBe(1);
    expect(await messageOf(lost.dialogue.id, 0)).toMatchObject({ status: 'FAILED', errorCode: 'SEND_STUCK' });
    expect(await messageOf(arrived.dialogue.id, 0)).toMatchObject({ status: 'SENT', sentAt: at(1) });
    expect(await prisma.warmerDialogue.findUnique({ where: { id: lost.dialogue.id } })).toMatchObject({ status: 'ABORTED', abortReason: 'STUCK' });
    expect(await prisma.warmerDialogue.findUnique({ where: { id: arrived.dialogue.id } })).toMatchObject({ status: 'RUNNING' });
    await releaseAll();
  });

  it('sem entrega e sem resposta encerram com o motivo certo; null não avalia resposta', async () => {
    const undelivered = await pairOf();
    await sent((await queue.claimDueSend(fx.worker1, at(1)))!, fx.uid(), at(5));
    const silent = await pairOf();
    const silentJob = (await queue.claimDueSend(fx.worker1, at(1)))!;
    const ext = fx.uid();
    await sent(silentJob, ext, at(5));
    await queue.recordReceipt({ senderSessionId: silent.a.sessionId, externalMessageId: ext, kind: 'DELIVERED', at: at(6), dayKey: DAY });
    const overdue = await pairOf();
    const mine = (rows: { dialogueId: string; reason: string }[]) =>
      rows
        .filter((r) => [undelivered, silent, overdue].some((p) => p.dialogue.id === r.dialogueId))
        .map((r) => [r.dialogueId, r.reason]);
    const run = (undeliveredSentBefore: Date, unansweredBefore: Date | null) =>
      dialogues.abortTimedOut({ now: at(700), undeliveredSentBefore, unansweredBefore, nextPlanAt: at(900) });

    expect(mine(await run(at(4), null))).toEqual([]);
    expect(mine(await run(at(5), null))).toEqual([[undelivered.dialogue.id, 'DELIVERY_TIMEOUT']]);
    expect(mine(await run(at(5), at(5))).sort()).toEqual(
      [[silent.dialogue.id, 'REPLY_TIMEOUT'], [overdue.dialogue.id, 'REPLY_TIMEOUT']].sort(),
    );
    expect(mine(await run(at(5), at(5)))).toEqual([]);
    await releaseAll();
  });

  it('retenção apaga conversas antigas encerradas em lotes; a em andamento, o par e o diário ficam', async () => {
    const old = new Date('2020-01-01T12:00:00.000Z');
    const [a, b, c, d] = [await fx.enrolled(), await fx.enrolled(), await fx.enrolled(), await fx.enrolled()];
    for (let i = 0; i < 3; i += 1) {
      await create(a, b, 2, old);
      await dialogues.abortRunning({ numberIds: [a.id], reason: WarmerAbortReason.SESSION_DOWN, now: old, nextPlanAt: null });
    }
    const running = (await create(c, d, 2, old))!;
    const before = new Date('2020-02-01T00:00:00.000Z');
    expect(await dialogues.purgeFinishedBefore(before, 2)).toBe(2);
    expect(await dialogues.purgeFinishedBefore(before, 2)).toBe(1);
    expect(await dialogues.purgeFinishedBefore(before, 2)).toBe(0);
    expect(await prisma.warmerMessage.count({ where: { senderId: { in: [a.id, b.id] } } })).toBe(0);
    expect(await prisma.warmerMessage.count({ where: { dialogueId: running.id } })).toBe(2);
    expect(await prisma.warmerPair.count({ where: { OR: [{ lowNumberId: a.id }, { highNumberId: a.id }] } })).toBe(1);
    expect(await daily.find(a.id, DAY)).toMatchObject({ newPartners: 1 });
    await releaseAll();
  });
});
