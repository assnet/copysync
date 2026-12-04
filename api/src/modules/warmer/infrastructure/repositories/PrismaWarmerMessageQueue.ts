import { Prisma, type PrismaClient, type WarmerMessage as PrismaWarmerMessage } from '@prisma/client';
import { WarmerAbortReason, WarmerDialogueStatus, WarmerMessageKind, WarmerMessageStatus } from '../../domain/enums/WarmerEnums';
import type {
  CloseStuckInput,
  CloseStuckResult,
  ConfirmWarmerReceivedInput,
  ConfirmWarmerSentInput,
  FailWarmerSendInput,
  FindWarmerInboundInput,
  IWarmerMessageQueue,
  RejectWarmerSentInput,
  WarmerInboundMatch,
  WarmerReadJob,
  WarmerReceiptInput,
  WarmerReceivedOutcome,
  WarmerSendJob,
} from '../../domain/contracts/IWarmerMessageQueue';
import type { WarmerBreakerOutcome } from '../../domain/contracts/IWarmerNumberRepository';
import { warmerDayKey } from '../../domain/services/activeWindow';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';
import { abortDialogues, applyBreaker, bumpDaily, liveSessionSql, lockNumbers, restUntil, ts, type Tx } from './warmerTx';

const { PLANNED, DUE, SENDING, SENT, FAILED } = WarmerMessageStatus;
const { RUNNING, DONE } = WarmerDialogueStatus;
const STUCK_ERROR_CODE = 'SEND_STUCK';

/** Turno `m` que o worker pode enviar agora: conversa em andamento, dois lados ativos e sessão do remetente minha. */
const sendableJoinsSql = (workerId: string): Prisma.Sql => Prisma.sql`
  JOIN "warmer_dialogues" d ON d."id" = m."dialogueId" AND d."status" = 'RUNNING'
  JOIN "warmer_numbers" n ON n."id" = m."senderId" AND n."status" = 'ACTIVE' AND n."breakerState" <> 'OPEN'
  JOIN "warmer_numbers" r ON r."id" = m."recipientId" AND r."status" = 'ACTIVE'
  JOIN "sessions" s ON s."id" = n."sessionId" AND s."phone" = n."phone" AND ${liveSessionSql('s', workerId)}`;

/** Vencido e sem outro envio do mesmo número em curso. */
const dueSql = (now: Date): Prisma.Sql => Prisma.sql`m."status" = 'DUE' AND m."dueAt" <= ${ts(now)}
  AND NOT EXISTS (SELECT 1 FROM "warmer_messages" x WHERE x."senderId" = m."senderId" AND x."status" = 'SENDING')`;

/** Lido vencido de sessão deste worker (`r` destinatário, `o` quem enviou). */
const readableSql = (workerId: string, now: Date): Prisma.Sql => Prisma.sql`
  JOIN "warmer_numbers" r ON r."id" = m."recipientId" AND r."status" = 'ACTIVE'
  JOIN "warmer_numbers" o ON o."id" = m."senderId"
  JOIN "sessions" s ON s."id" = m."recipientSessionId" AND ${liveSessionSql('s', workerId)}
  WHERE m."readDueAt" <= ${ts(now)} AND COALESCE(m."inboundExternalId", m."externalMessageId") IS NOT NULL`;

/** Corrida pela vaga única de envio do número (`warmer_messages_sender_sending_key`): outro claim venceu. */
function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2002' || err.meta?.['code'] === '23505');
}

export class PrismaWarmerMessageQueue implements IWarmerMessageQueue {
  constructor(private readonly prisma: PrismaClient) {}

  async countDue(workerId: string, now: Date, limit: number): Promise<{ sends: number; hasReads: boolean }> {
    const [row] = await this.prisma.$queryRaw<{ sends: number; hasReads: boolean }[]>`
      SELECT
        (SELECT COUNT(*)::int FROM (
          SELECT 1 FROM "warmer_messages" m ${sendableJoinsSql(workerId)} WHERE ${dueSql(now)} LIMIT ${limit}) due) AS sends,
        EXISTS (SELECT 1 FROM "warmer_messages" m ${readableSql(workerId, now)}) AS "hasReads"`;
    return row!;
  }

  async claimDueSend(workerId: string, now: Date): Promise<WarmerSendJob | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<PrismaWarmerMessage[]>`
          UPDATE "warmer_messages" SET "status" = 'SENDING', "claimToken" = gen_random_uuid()::text, "claimedAt" = ${ts(now)}
          WHERE "id" = (
            SELECT m."id" FROM "warmer_messages" m ${sendableJoinsSql(workerId)}
            WHERE ${dueSql(now)}
            ORDER BY m."dueAt", m."id"
            FOR UPDATE OF m SKIP LOCKED
            LIMIT 1)
          RETURNING *`;
        if (!row) return null;
        const [previous] = await tx.$queryRaw<{ externalId: string | null }[]>`
          UPDATE "warmer_messages" SET "readDueAt" = NULL
          WHERE "dialogueId" = ${row.dialogueId} AND "turn" = ${row.turn - 1} AND "readDueAt" IS NOT NULL
          RETURNING COALESCE("inboundExternalId", "externalMessageId") AS "externalId"`;
        const [sender, recipient, asset] = await Promise.all([
          tx.warmerNumber.findUniqueOrThrow({ where: { id: row.senderId } }),
          tx.warmerNumber.findUniqueOrThrow({ where: { id: row.recipientId } }),
          row.mediaAssetId ? tx.warmerMediaAsset.findUnique({ where: { id: row.mediaAssetId } }) : null,
        ]);
        return {
          message: { ...PrismaWarmerMapper.message(row), claimToken: row.claimToken! },
          sender: PrismaWarmerMapper.number(sender),
          recipient: PrismaWarmerMapper.number(recipient),
          asset: asset ? PrismaWarmerMapper.mediaAsset(asset) : null,
          pendingRead: previous?.externalId ? { externalMessageId: previous.externalId } : null,
        };
      });
    } catch (err) {
      if (isUniqueViolation(err)) return null;
      throw err;
    }
  }

  async canStillSend(messageId: string, claimToken: string, workerId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM "warmer_messages" m ${sendableJoinsSql(workerId)}
      WHERE m."id" = ${messageId} AND m."claimToken" = ${claimToken} AND m."status" = 'SENDING'`;
    return rows.length > 0;
  }

  async attachExternalId(messageId: string, claimToken: string, externalMessageId: string): Promise<boolean> {
    const { count } = await this.prisma.warmerMessage.updateMany({
      where: { id: messageId, claimToken, status: SENDING },
      data: { externalMessageId },
    });
    return count > 0;
  }

  async releaseSend(input: { messageId: string; claimToken: string; dueAt: Date }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockClaim(tx, input))) return false;
      const { count } = await tx.warmerMessage.updateMany({
        where: {
          id: input.messageId, claimToken: input.claimToken, status: SENDING, externalMessageId: null, deliveredAt: null,
          dialogue: { status: RUNNING },
        },
        data: { status: DUE, dueAt: input.dueAt, claimToken: null, claimedAt: null },
      });
      return count > 0;
    });
  }

  async confirmSent(input: ConfirmWarmerSentInput): Promise<WarmerBreakerOutcome | null> {
    const { messageId, claimToken, externalMessageId, sentAt, dayKey } = input;
    return this.prisma.$transaction(async (tx) => {
      const claim = await this.lockClaim(tx, input);
      if (!claim) return null;
      const { count } = await tx.warmerMessage.updateMany({
        where: { id: messageId, claimToken, status: SENDING },
        data: { status: SENT, externalMessageId, sentAt },
      });
      if (count === 0) return null;
      await countSent(tx, claim.senderId, dayKey);
      const sender = await tx.warmerNumber.findUniqueOrThrow({ where: { id: claim.senderId } });
      return applyBreaker(tx, sender, sentAt, input.breaker);
    });
  }

  async failSend(input: FailWarmerSendInput): Promise<WarmerBreakerOutcome | null> {
    const { messageId, claimToken, outcome, errorCode, rateLimited, now, dayKey } = input;
    return this.prisma.$transaction(async (tx) => {
      const claim = await this.lockClaim(tx, input);
      if (!claim) return null;
      const { count } = await tx.warmerMessage.updateMany({
        where: { id: messageId, claimToken, status: SENDING },
        data: { status: outcome, errorCode },
      });
      if (count === 0) return null;
      await this.abortIfRunning(tx, claim.dialogueId, { reason: input.abortReason, now, nextPlanAt: input.nextPlanAt });
      const delta = { failed: outcome === FAILED ? 1 : 0, rateLimited: rateLimited ? 1 : 0 };
      if (delta.failed || delta.rateLimited) await bumpDaily(tx, claim.senderId, dayKey, delta);
      const sender = await tx.warmerNumber.findUniqueOrThrow({ where: { id: claim.senderId } });
      return applyBreaker(tx, sender, now, input.breaker);
    });
  }

  async rejectSent(input: RejectWarmerSentInput): Promise<{ senderId: string } | null> {
    const { senderSessionId, externalMessageId, errorCode, abortReason, nextPlanAt, now, dayKey } = input;
    const where = { senderSessionId, externalMessageId, status: { in: [SENDING, SENT] }, deliveredAt: null };
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.warmerMessage.findFirst({ where, select: { senderId: true, recipientId: true } });
      if (!found) return null;
      await lockNumbers(tx, [found.senderId, found.recipientId]);
      // Relido com a trava: a confirmação do envio pode ter vencido no meio e já contado em `sent`.
      const message = await tx.warmerMessage.findFirst({ where });
      if (!message) return null;
      const { count } = await tx.warmerMessage.updateMany({
        where: { ...where, id: message.id },
        data: { status: FAILED, errorCode, sentAt: null },
      });
      if (count === 0) return null;
      await this.abortIfRunning(tx, message.dialogueId, { reason: abortReason, now, nextPlanAt });
      if (message.sentAt) await bumpDaily(tx, message.senderId, warmerDayKey(message.sentAt), { sent: -1 });
      await bumpDaily(tx, message.senderId, dayKey, { failed: 1 });
      return { senderId: message.senderId };
    });
  }

  async claimDueRead(workerId: string, now: Date, limit: number): Promise<WarmerReadJob[]> {
    return this.prisma.$queryRaw<WarmerReadJob[]>`
      WITH due AS (
        SELECT m."id", s."tenantId", s."id" AS "sessionId", o."phone"
        FROM "warmer_messages" m
        ${readableSql(workerId, now)}
        ORDER BY m."readDueAt", m."id"
        FOR UPDATE OF m SKIP LOCKED
        LIMIT ${limit})
      UPDATE "warmer_messages" m SET "readDueAt" = NULL FROM due WHERE m."id" = due."id"
      RETURNING m."id" AS "messageId", due."tenantId", due."sessionId", due."phone" AS "senderPhone",
        COALESCE(m."inboundExternalId", m."externalMessageId") AS "externalMessageId"`;
  }

  async findInbound(input: FindWarmerInboundInput): Promise<WarmerInboundMatch | null> {
    const { recipientSessionId, senderPhone, externalMessageId, body } = input;
    const from = { recipientSessionId, sender: { phone: senderPhone } };
    const byId = externalMessageId
      ? await this.prisma.warmerMessage.findFirst({
          where: { ...from, OR: [{ externalMessageId }, { inboundExternalId: externalMessageId }] },
        })
      : null;
    const row =
      byId ??
      (await this.prisma.warmerMessage.findFirst({
        where: {
          ...from,
          status: { in: [SENDING, SENT] },
          receivedAt: null,
          dialogue: { status: RUNNING },
          OR: [{ kind: { not: WarmerMessageKind.TEXT } }, { body }],
        },
        orderBy: { turn: 'asc' },
      }));
    if (!row) return null;
    const next = await this.prisma.warmerMessage.findUnique({
      where: { dialogueId_turn: { dialogueId: row.dialogueId, turn: row.turn + 1 } },
    });
    return { message: PrismaWarmerMapper.message(row), next: next ? PrismaWarmerMapper.message(next) : null };
  }

  async confirmReceived(input: ConfirmWarmerReceivedInput): Promise<WarmerReceivedOutcome> {
    const { messageId, receivedAt, dayKey } = input;
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.warmerMessage.findUniqueOrThrow({ where: { id: messageId } });
      await lockNumbers(tx, [message.senderId, message.recipientId]);
      const { count } = await tx.warmerMessage.updateMany({
        where: { id: messageId, receivedAt: null, status: { in: [SENDING, SENT] } },
        data: { receivedAt, readDueAt: input.readDueAt, inboundExternalId: input.inboundExternalId },
      });
      if (count === 0) return 'DUPLICATE';
      const reached = await markReached(tx, messageId, receivedAt);

      // Só um dos ramos muda a conversa; encerrada antes = só registra o recebimento.
      const dialogue = await tx.warmerDialogue.findUniqueOrThrow({ where: { id: message.dialogueId } });
      let outcome: WarmerReceivedOutcome = 'RECORDED';
      if (dialogue.status === RUNNING && message.turn + 1 >= dialogue.turns) {
        await tx.warmerDialogue.update({ where: { id: dialogue.id }, data: { status: DONE, finishedAt: receivedAt } });
        await restUntil(tx, [message.senderId], input.restUntil.sender);
        await restUntil(tx, [message.recipientId], input.restUntil.recipient);
        outcome = 'FINISHED';
      } else if (dialogue.status === RUNNING) {
        await tx.warmerMessage.updateMany({
          where: { dialogueId: dialogue.id, turn: message.turn + 1, status: PLANNED },
          data: { status: DUE, dueAt: input.nextDueAt },
        });
        outcome = 'SCHEDULED';
      }
      const daily = [
        { id: message.recipientId, delta: { received: 1 } },
        ...(reached ? [{ id: message.senderId, delta: { delivered: 1 } }] : []),
      ].sort((a, b) => (a.id < b.id ? -1 : 1));
      for (const { id, delta } of daily) await bumpDaily(tx, id, dayKey, delta);
      return outcome;
    });
  }

  async recordReceipt(input: WarmerReceiptInput): Promise<boolean> {
    const { senderSessionId, externalMessageId, kind, at, dayKey } = input;
    const message = await this.prisma.warmerMessage.findFirst({
      where: { externalMessageId, senderSessionId },
      select: { id: true, senderId: true, deliveredAt: true, readAt: true },
    });
    // Recibo repetido é comum (um por aparelho): sai sem abrir transação.
    if (!message || (message.deliveredAt && (kind === 'DELIVERED' || message.readAt))) return false;
    return this.prisma.$transaction(async (tx) => {
      const delivered = await markReached(tx, message.id, at);
      const read =
        kind === 'READ' &&
        (await tx.warmerMessage.updateMany({ where: { id: message.id, readAt: null }, data: { readAt: at } })).count > 0;
      if (!delivered && !read) return false;
      await bumpDaily(tx, message.senderId, dayKey, { delivered: delivered ? 1 : 0, read: read ? 1 : 0 });
      return true;
    });
  }

  async closeStuck(input: CloseStuckInput): Promise<CloseStuckResult> {
    const { claimedBefore, now, dayKey, nextPlanAt } = input;
    const stuck = await this.prisma.warmerMessage.findMany({
      where: { status: SENDING, claimedAt: { lte: claimedBefore } },
      select: { id: true, claimToken: true, claimedAt: true },
    });
    const result: CloseStuckResult = { failed: [], recovered: 0 };
    for (const { id, claimToken, claimedAt } of stuck) {
      await this.prisma.$transaction(async (tx) => {
        const claim = await this.lockClaim(tx, { messageId: id, claimToken: claimToken! });
        if (!claim) return;
        const mine = { id, claimToken, status: SENDING };
        // Chegou ao destinatário: só a confirmação do envio se perdeu.
        const sent = await tx.warmerMessage.updateMany({
          where: { ...mine, deliveredAt: { not: null } },
          data: { status: SENT, sentAt: claimedAt },
        });
        if (sent.count > 0) {
          await countSent(tx, claim.senderId, dayKey);
          result.recovered += 1;
          return;
        }
        const failed = await tx.warmerMessage.updateMany({ where: mine, data: { status: FAILED, errorCode: STUCK_ERROR_CODE } });
        if (failed.count === 0) return;
        await this.abortIfRunning(tx, claim.dialogueId, { reason: WarmerAbortReason.STUCK, now, nextPlanAt });
        await bumpDaily(tx, claim.senderId, dayKey, { failed: 1 });
        result.failed.push({ messageId: id, senderId: claim.senderId });
      });
    }
    return result;
  }

  /** Trava os dois números da mensagem do claim; null = o claim não é mais este. */
  private async lockClaim(tx: Tx, claim: { messageId: string; claimToken: string }) {
    const message = await tx.warmerMessage.findFirst({
      where: { id: claim.messageId, claimToken: claim.claimToken, status: SENDING },
      select: { senderId: true, recipientId: true, dialogueId: true },
    });
    if (message) await lockNumbers(tx, [message.senderId, message.recipientId]);
    return message;
  }

  private async abortIfRunning(tx: Tx, dialogueId: string, input: Parameters<typeof abortDialogues>[2]): Promise<void> {
    const dialogue = await tx.warmerDialogue.findFirst({
      where: { id: dialogueId, status: RUNNING },
      select: { id: true, initiatorId: true, responderId: true },
    });
    if (dialogue) await abortDialogues(tx, [dialogue], input);
  }
}

/** Primeiro sinal de chegada (recibo ou recebimento); true só para quem marcou. */
async function markReached(tx: Tx, messageId: string, at: Date): Promise<boolean> {
  const { count } = await tx.warmerMessage.updateMany({ where: { id: messageId, deliveredAt: null }, data: { deliveredAt: at } });
  return count > 0;
}

/** Envio no diário; o 1º do dia soma um dia ativo. Com o número travado. */
async function countSent(tx: Tx, numberId: string, dayKey: string): Promise<void> {
  await tx.warmerNumber.updateMany({
    where: { id: numberId, OR: [{ lastActiveDayKey: null }, { lastActiveDayKey: { lt: dayKey } }] },
    data: { activeDays: { increment: 1 }, lastActiveDayKey: dayKey },
  });
  await bumpDaily(tx, numberId, dayKey, { sent: 1 });
}
