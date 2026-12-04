import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { prisma } from '../../../../shared/database/prisma.client';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import {
  WarmerDialogueSource,
  WarmerDialogueStatus,
  WarmerMessageKind,
  WarmerNumberStatus,
  WarmerRestrictionSignal,
  WarmerStrategy,
} from '../../domain/enums/WarmerEnums';
import { PrismaWarmerAdminReader } from './PrismaWarmerAdminReader';
import { PrismaWarmerDialogueRepository } from './PrismaWarmerDialogueRepository';
import { PrismaWarmerEvidenceReader } from './PrismaWarmerEvidenceReader';
import { PrismaWarmerPairRepository } from './PrismaWarmerPairRepository';
import { PrismaWarmerRestrictionEventRepository } from './PrismaWarmerRestrictionEventRepository';
import { warmerFixtures } from './warmerIntFixtures';
import { ts } from './warmerTx';

/** Restrição, evidência, totais por par e leituras do super admin (T43). */
const fx = warmerFixtures('restriction');
const events = new PrismaWarmerRestrictionEventRepository(prisma);
const evidence = new PrismaWarmerEvidenceReader(prisma);
const pairs = new PrismaWarmerPairRepository(prisma);
const dialogues = new PrismaWarmerDialogueRepository(prisma);
const admin = new PrismaWarmerAdminReader(prisma);

const now = new Date('2026-12-03T15:00:00.000Z');
const DAY = '2026-12-03';
const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);

const create = (a: WarmerNumber, b: WarmerNumber, when = now) =>
  dialogues.create({
    initiatorId: a.id, responderId: b.id, strategy: WarmerStrategy.RING, source: WarmerDialogueSource.AI, scriptId: null,
    turns: [0, 1].map((i) => ({ kind: WarmerMessageKind.TEXT, body: `t${i}`, mediaAssetId: null, typingMs: 0 })),
    firstDueAt: when, now: when, dayKey: DAY,
  });

/** Mensagens prontas de A para B, em conversa encerrada. */
async function exchange(a: WarmerNumber, b: WarmerNumber, messages: { sentAt?: Date; delivered?: boolean; claimedAt?: Date; errorCode?: string }[]) {
  const key = [a.id, b.id].sort() as [string, string];
  const pair = await prisma.warmerPair.upsert({
    where: { lowNumberId_highNumberId: { lowNumberId: key[0], highNumberId: key[1] } },
    create: { lowNumberId: key[0], highNumberId: key[1] }, update: {},
  });
  const dialogue = await prisma.warmerDialogue.create({
    data: {
      pairId: pair.id, initiatorId: a.id, responderId: b.id, strategy: 'RING', source: 'SCRIPT', turns: messages.length,
      status: 'DONE', startedAt: messages[0]?.sentAt ?? now,
    },
  });
  const rows = messages.map((m, turn) => ({
    id: randomUUID(), dialogueId: dialogue.id, turn, senderId: a.id, recipientId: b.id, senderSessionId: a.sessionId,
    recipientSessionId: b.sessionId, kind: 'TEXT', body: 'oi', status: m.errorCode ? 'FAILED' : 'SENT', errorCode: m.errorCode ?? null,
    sentAt: m.sentAt ?? null, claimedAt: m.claimedAt ?? m.sentAt ?? null, deliveredAt: m.delivered ? m.sentAt! : null,
  }));
  await prisma.warmerMessage.createMany({ data: rows });
  return rows.map((r) => r.id);
}

afterAll(fx.cleanup);

describe('evento de restrição', () => {
  const open = (numberId: string, signal = WarmerRestrictionSignal.SEND_REJECTED) =>
    events.openAndPause({ numberId, signal, evidence: { rejections: 3 }, now, partnersNextPlanAt: at(600) });

  it('sinais simultâneos abrem um evento só, pausam e encerram as conversas', async () => {
    const [a, b] = [await fx.enrolled(), await fx.enrolled()];
    const dialogue = (await create(a, b))!;
    const results = (await Promise.all(Object.values(WarmerRestrictionSignal).map((s) => open(a.id, s)))).filter(Boolean);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      number: { status: 'PAUSED', pauseReason: 'RESTRICTION' }, event: { tenantId: a.tenantId, evidence: { rejections: 3 }, resolvedAt: null },
    });
    expect(await prisma.warmerRestrictionEvent.count({ where: { numberId: a.id } })).toBe(1);
    expect(await prisma.warmerDialogue.findUnique({ where: { id: dialogue.id } })).toMatchObject({ status: 'ABORTED', abortReason: 'RESTRICTION' });
    expect((await fx.numbers.findByIdForPlatform(b.id))!.nextPlanAt).toEqual(at(600));
  });

  it('resolver volta em meia-abertura, só pela própria conta e com vaga; depois pode abrir outro', async () => {
    const a = await fx.enrolled();
    expect(await events.resolveAndResume({ tenantId: a.tenantId, numberId: a.id, userId: 'u', now }, 5)).toBeNull();
    const { event } = (await open(a.id))!;
    const resolve = (tenantId: string, limit: number) => events.resolveAndResume({ tenantId, numberId: a.id, userId: 'u9', now: at(60) }, limit);
    expect(await resolve(await fx.tenant(), 5)).toBeNull();
    await expect(resolve(a.tenantId, 0)).rejects.toBeInstanceOf(PlanLimitReachedError);
    expect((await prisma.warmerRestrictionEvent.findUnique({ where: { id: event.id } }))!.resolvedAt).toBeNull();
    expect(await resolve(a.tenantId, 1)).toMatchObject({ status: 'ACTIVE', pauseReason: null, breakerState: 'HALF_OPEN', nextPlanAt: at(180) });
    expect(await resolve(a.tenantId, 1)).toBeNull();
    expect(await events.resumedNumberIdsSince(at(60))).toContain(a.id);
    expect(await events.resumedNumberIdsSince(at(61))).not.toContain(a.id);
    expect(await open(a.id)).not.toBeNull();

    const rows = await events.listForPlatform({ numberId: a.id }, null, 10);
    expect(rows.map((r) => r.resolution).sort()).toEqual(['RESUMED', null].sort());
    expect(rows[0]).toMatchObject({ tenantName: fx.run, sessionName: 'sessão', phone: a.phone });
    const [first] = await events.listForPlatform({ numberId: a.id }, null, 1);
    const rest = await events.listForPlatform({ numberId: a.id }, { detectedAt: first!.detectedAt, id: first!.id }, 10);
    expect(rest.map((r) => r.id)).toEqual(rows.slice(1).map((r) => r.id));
    expect(await events.listForPlatform({ numberId: a.id, open: true }, null, 10)).toHaveLength(1);
  });
});

describe('evidência e totais', () => {
  it('totais por sentido batem com as mensagens e respeitam a janela', async () => {
    const [a, b] = [await fx.enrolled(), await fx.enrolled()];
    await exchange(a, b, [{ sentAt: at(0), delivered: true }, { sentAt: at(10) }, { sentAt: at(100), delivered: true }]);
    await exchange(b, a, [{ sentAt: at(5), delivered: true }]);
    await exchange(b, a, [{ claimedAt: at(6), errorCode: 'X' }]);
    const totals = async (from: number, to: number) =>
      (await pairs.directionTotals({ from: at(from), to: at(to) })).filter((t) => t.senderId === a.id || t.senderId === b.id);
    expect(await totals(0, 100)).toEqual(expect.arrayContaining([
      { senderId: a.id, recipientId: b.id, sent: 2, delivered: 1 }, { senderId: b.id, recipientId: a.id, sent: 1, delivered: 1 },
    ]));
    expect(await totals(0, 100)).toHaveLength(2);
    expect(await totals(10, 101)).toEqual([{ senderId: a.id, recipientId: b.id, sent: 2, delivered: 1 }]);
  });

  it('sem entrega só conta com prazo vencido e destinatário conectado desde antes do envio', async () => {
    const a = await fx.enrolled();
    const ok = await fx.enrolled({ connectedAt: at(-1000) });
    const offline = await fx.enrolled({ connectedAt: at(-1000) });
    const noLease = await fx.enrolled({ connectedAt: at(-1000), leaseMs: -1000 });
    const reconnected = await fx.enrolled({ connectedAt: at(50) });
    const dropped = await fx.enrolled({ connectedAt: at(-1000) });
    await prisma.session.update({ where: { id: offline.sessionId }, data: { status: 'DISCONNECTED' } });
    await prisma.session.update({ where: { id: dropped.sessionId }, data: { lastDisconnectedAt: at(50) } });
    const [older, recent] = await exchange(a, ok, [{ sentAt: at(0) }, { sentAt: at(10) }, { sentAt: at(20), delivered: true }, { sentAt: at(500) }]);
    for (const n of [offline, noLease, reconnected, dropped]) await exchange(a, n, [{ sentAt: at(0) }]);
    const stats = (from: number) =>
      evidence.deliveryStats({ from: at(from), undeliveredBefore: at(100) }).then((rows) => rows.filter((r) => r.senderId === a.id));
    expect(await stats(0)).toEqual([
      { senderId: a.id, recipientId: ok.id, delivered: 1, undelivered: 2, undeliveredMessageIds: [recent, older] },
    ]);
    expect(await stats(5)).toMatchObject([{ undelivered: 1 }]);
    expect(await evidence.connectedNumberIds([a.id, ok.id, offline.id, noLease.id])).toEqual(new Set([a.id, ok.id]));
  });

  it('recusas seguidas param no último envio certo', async () => {
    const [a, b] = [await fx.enrolled(), await fx.enrolled()];
    const ids = await exchange(a, b, [
      { claimedAt: at(0), errorCode: 'VELHA' }, { sentAt: at(10) }, { claimedAt: at(20), errorCode: 'E1' }, { claimedAt: at(30), errorCode: 'E2' },
    ]);
    expect(await evidence.consecutiveRejections(a.id, at(0), 10)).toEqual({ errorCodes: ['E2', 'E1'], messageIds: [ids[3], ids[2]] });
    expect(await evidence.consecutiveRejections(a.id, at(25), 10)).toMatchObject({ errorCodes: ['E2'] });
    expect(await evidence.consecutiveRejections(b.id, at(0), 10)).toEqual({ errorCodes: [], messageIds: [] });
  });

  describe('índices com volume', () => {
    beforeAll(async () => {
      const [a, b] = [await fx.enrolled(), await fx.enrolled()];
      const [dialogueMsg] = await exchange(a, b, [{ sentAt: at(0) }]);
      const { dialogueId } = await prisma.warmerMessage.findUniqueOrThrow({ where: { id: dialogueMsg! } });
      await prisma.$executeRaw`
        INSERT INTO "warmer_messages" ("id", "dialogueId", "turn", "senderId", "recipientId", "senderSessionId", "recipientSessionId", "kind", "status", "sentAt", "deliveredAt")
        SELECT ${fx.run} || i, ${dialogueId}, i + 10, ${a.id}, ${b.id}, ${a.sessionId}, ${b.sessionId}, 'TEXT', 'SENT',
          ${ts(now)} - (i || ' minutes')::interval, ${ts(now)} - (i || ' minutes')::interval
        FROM generate_series(1, 40000) i`;
      await prisma.$executeRaw`ANALYZE "warmer_messages"`;
    });

    it('a janela do mapa e do detector usa o índice de envio, sem varrer a tabela', async () => {
      const plan = async (where: Prisma.Sql) => {
        const rows = await prisma.$queryRaw<{ 'QUERY PLAN': string }[]>`
          EXPLAIN SELECT "senderId", "recipientId", COUNT(*) FROM "warmer_messages" WHERE ${where} GROUP BY 1, 2`;
        return rows.map((r) => r['QUERY PLAN']).join('\n');
      };
      const day = await plan(Prisma.sql`"status" = 'SENT' AND "sentAt" >= ${ts(at(-86_400))} AND "sentAt" < ${ts(now)}`);
      const window = await plan(Prisma.sql`"sentAt" >= ${ts(at(-10_800))} AND "status" = 'SENT'`);
      for (const text of [day, window]) {
        expect(text).toContain('warmer_messages_sentAt_idx');
        expect(text).not.toContain('Seq Scan');
      }
    });
  });
});

describe('leituras do super admin', () => {
  it('números por cursor, com dia, dono vivo e restrição; filtros e busca', async () => {
    const tenantId = await fx.tenant();
    const list: WarmerNumber[] = [];
    for (let i = 0; i < 3; i += 1) list.push(await fx.enrolled({ tenantId, now: at(i === 2 ? 1 : i) }));
    const [n0, n1, n2] = list as [WarmerNumber, WarmerNumber, WarmerNumber];
    await prisma.warmerNumberDaily.create({ data: { numberId: n0.id, dayKey: DAY, sent: 7 } });
    await prisma.session.update({ where: { id: n0.sessionId }, data: { leaseUntil: new Date(Date.now() - 1), phone: null } });
    await events.openAndPause({ numberId: n1.id, signal: WarmerRestrictionSignal.SESSION_FORBIDDEN, evidence: {}, now, partnersNextPlanAt: null });

    const page1 = await admin.listNumbers({ tenantId }, null, 2, DAY);
    const last = page1[1]!.number;
    const page2 = await admin.listNumbers({ tenantId }, { enrolledAt: last.enrolledAt, id: last.id }, 2, DAY);
    expect(page1.map((r) => r.number.id).sort()).toEqual([n1.id, n2.id].sort());
    expect(page2.map((r) => r.number.id)).toEqual([n0.id]);
    expect(page2[0]).toMatchObject({ tenantName: fx.run, sessionStatus: 'CONNECTED', sessionPhone: null, ownerWorkerId: null, today: { sent: 7, failed: 0 }, openRestriction: null });
    const restricted = [...page1].find((r) => r.number.id === n1.id)!;
    expect(restricted).toMatchObject({ ownerWorkerId: fx.worker1, sessionPhone: n1.phone, openRestriction: { signal: 'SESSION_FORBIDDEN', detectedAt: now } });

    const idsOf = async (filter: Parameters<typeof admin.listNumbers>[0]) =>
      (await admin.listNumbers({ tenantId, ...filter }, null, 10, DAY)).map((r) => r.number.id);
    expect(await idsOf({ status: WarmerNumberStatus.PAUSED })).toEqual([n1.id]);
    expect(await idsOf({ search: n2.phone.slice(-9) })).toEqual([n2.id]);
    expect(await idsOf({ search: fx.run.toUpperCase() })).toHaveLength(3);
    expect(await idsOf({ search: 'inexistente' })).toEqual([]);
    expect((await admin.findNumbers([n0.id], DAY)).map((r) => r.number.id)).toEqual([n0.id]);
    expect(await admin.listEnrolledIds()).toEqual(expect.arrayContaining([n0.id, n1.id, n2.id]));
  });

  it('trocas por cursor, dos dois lados do número, com totais e turnos; visão geral soma o dia', async () => {
    const [a, b, c] = [await fx.enrolled(), await fx.enrolled(), await fx.enrolled()];
    await exchange(a, b, [{ sentAt: at(0), delivered: true }, { sentAt: at(1) }]);
    await exchange(c, a, [{ sentAt: at(10) }]);
    await exchange(b, c, [{ sentAt: at(20) }]);
    const all = await admin.listExchanges({ numberId: a.id }, null, 10);
    expect(all.map((r) => [r.initiator.numberId, r.responder.numberId, r.sent])).toEqual([[c.id, a.id, 1], [a.id, b.id, 2]]);
    const cursor = { startedAt: all[0]!.dialogue.startedAt, id: all[0]!.dialogue.id };
    expect(await admin.listExchanges({ numberId: a.id }, cursor, 10)).toEqual([all[1]]);
    expect(await admin.listExchanges({ numberId: a.id, from: at(5), to: at(10) }, null, 10)).toEqual([]);
    expect(await admin.listExchanges({ numberId: a.id, status: WarmerDialogueStatus.ABORTED }, null, 10)).toEqual([]);
    expect(await admin.findExchange(all[1]!.dialogue.id)).toMatchObject({
      initiator: { phone: a.phone, tenantName: fx.run }, sent: 2, messages: [{ turn: 0 }, { turn: 1 }],
    });
    expect(await admin.findExchange('nada')).toBeNull();

    const before = await admin.overview({ dayKey: '1998-01-01', dayStart: at(0) });
    await prisma.warmerNumberDaily.create({ data: { numberId: a.id, dayKey: '1998-01-01', sent: 3, delivered: 2 } });
    await exchange(a, c, [{ sentAt: at(30) }]);
    const after = await admin.overview({ dayKey: '1998-01-01', dayStart: at(0) });
    expect(before.messagesToday.sent).toBe(0);
    expect(after.messagesToday).toMatchObject({ sent: 3, delivered: 2 });
    expect(after.dialoguesToday.done).toBe(before.dialoguesToday.done + 1);
    expect(after.numbers.connected).toBeLessThanOrEqual(after.numbers.active);
    expect(after.numbers.restrictionsOpen).toBeGreaterThanOrEqual(1);
  });

  it('disjuntor geral conta aberturas e restrições da última hora', async () => {
    const before = await fx.numbers.globalBreakerStats(at(-3600));
    const [a, b] = [await fx.enrolled(), await fx.enrolled(), await fx.enrolled()];
    await prisma.warmerNumber.update({ where: { id: a.id }, data: { breakerOpenedAt: now } });
    await events.openAndPause({ numberId: b.id, signal: WarmerRestrictionSignal.SEND_REJECTED, evidence: {}, now, partnersNextPlanAt: null });
    expect(await fx.numbers.globalBreakerStats(at(-3600))).toEqual({
      activeNumbers: before.activeNumbers + 3, openedInLastHour: before.openedInLastHour + 2,
    });
  });
});
