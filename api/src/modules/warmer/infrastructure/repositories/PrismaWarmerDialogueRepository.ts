import type { PrismaClient } from '@prisma/client';
import type { WarmerDialogue } from '../../domain/entities/WarmerEntities';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerDialogueSource,
  WarmerDialogueStatus,
  WarmerMessageStatus,
  WarmerNumberStatus,
} from '../../domain/enums/WarmerEnums';
import type {
  AbortTimedOutInput,
  CreateWarmerDialogueInput,
  IWarmerDialogueRepository,
  WarmerAbortedDialogue,
} from '../../domain/contracts/IWarmerDialogueRepository';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';
import { abortDialogues, abortRunningIn, bumpDaily, lockNumbers, lockNumbersWithPeers, ts } from './warmerTx';

/** Conversas vencidas tratadas por chamada: a manutenção volta no próximo ciclo. */
const TIMEOUT_BATCH = 200;

export class PrismaWarmerDialogueRepository implements IWarmerDialogueRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * A trava dos dois números é o que impede duas conversas para o mesmo número, inclusive um lado como iniciador e outro
   * como destinatário: quem chega depois só lê as conversas após o commit do primeiro.
   */
  async create(input: CreateWarmerDialogueInput): Promise<WarmerDialogue | null> {
    const { initiatorId, responderId, now, dayKey } = input;
    const ids = [initiatorId, responderId].sort();
    if (initiatorId === responderId || input.turns.length === 0) return null;
    return this.prisma.$transaction(async (tx) => {
      const numbers = await lockNumbers(tx, ids);
      const able = numbers.filter((n) => n.status === WarmerNumberStatus.ACTIVE && n.breakerState !== WarmerBreakerState.OPEN);
      const initiator = able.find((n) => n.id === initiatorId);
      const responder = able.find((n) => n.id === responderId);
      if (!initiator || !responder) return null;
      const busy = await tx.warmerDialogue.count({
        where: { status: WarmerDialogueStatus.RUNNING, OR: [{ initiatorId: { in: ids } }, { responderId: { in: ids } }] },
      });
      if (busy > 0) return null;

      const key = { lowNumberId: ids[0]!, highNumberId: ids[1]! };
      const pair = await tx.warmerPair.upsert({
        where: { lowNumberId_highNumberId: key },
        create: { ...key, dialogues: 1, lastDialogueAt: now },
        update: { dialogues: { increment: 1 }, lastDialogueAt: now },
      });
      const dialogue = await tx.warmerDialogue.create({
        data: {
          pairId: pair.id,
          initiatorId,
          responderId,
          strategy: input.strategy,
          source: input.source,
          scriptId: input.scriptId,
          turns: input.turns.length,
          startedAt: now,
        },
      });
      await tx.warmerMessage.createMany({
        data: input.turns.map((turn, i) => {
          const [sender, recipient] = i % 2 === 0 ? [initiator, responder] : [responder, initiator];
          return {
            ...turn,
            dialogueId: dialogue.id,
            turn: i,
            senderId: sender.id,
            recipientId: recipient.id,
            senderSessionId: sender.sessionId,
            recipientSessionId: recipient.sessionId,
            status: i === 0 ? WarmerMessageStatus.DUE : WarmerMessageStatus.PLANNED,
            dueAt: i === 0 ? input.firstDueAt : null,
            createdAt: now,
          };
        }),
      });
      await tx.warmerNumber.update({ where: { id: initiatorId }, data: { dialoguesInitiated: { increment: 1 } } });
      if (pair.dialogues === 1) for (const id of ids) await bumpDaily(tx, id, dayKey, { newPartners: 1 });
      return PrismaWarmerMapper.dialogue(dialogue);
    });
  }

  async abortRunning(input: Parameters<IWarmerDialogueRepository['abortRunning']>[0]): Promise<WarmerAbortedDialogue[]> {
    if (input.numberIds.length === 0) return [];
    return this.prisma.$transaction(async (tx) => {
      await lockNumbersWithPeers(tx, input.numberIds);
      return abortRunningIn(tx, input);
    });
  }

  async abortTimedOut(input: AbortTimedOutInput): Promise<WarmerAbortedDialogue[]> {
    const unanswered = input.unansweredBefore;
    const late = await this.prisma.$queryRaw<{ id: string; dialogueId: string; undelivered: boolean }[]>`
      SELECT m."id", m."dialogueId", (m."status" = 'SENT' AND m."deliveredAt" IS NULL) AS undelivered
      FROM "warmer_messages" m JOIN "warmer_dialogues" d ON d."id" = m."dialogueId" AND d."status" = 'RUNNING'
      WHERE (m."status" = 'SENT' AND m."receivedAt" IS NULL AND m."deliveredAt" IS NULL AND m."sentAt" <= ${ts(input.undeliveredSentBefore)})
         OR (${unanswered !== null} AND m."status" = 'SENT' AND m."receivedAt" IS NULL AND m."deliveredAt" IS NOT NULL
             AND m."sentAt" <= ${ts(unanswered ?? input.now)})
         OR (${unanswered !== null} AND m."status" = 'DUE' AND m."dueAt" <= ${ts(unanswered ?? input.now)})
      ORDER BY m."dialogueId"
      LIMIT ${TIMEOUT_BATCH}`;
    const aborted: WarmerAbortedDialogue[] = [];
    for (const message of late) {
      aborted.push(
        ...(await this.prisma.$transaction(async (tx) => {
          const dialogue = await tx.warmerDialogue.findUnique({
            where: { id: message.dialogueId },
            select: { id: true, initiatorId: true, responderId: true },
          });
          if (!dialogue) return [];
          await lockNumbers(tx, [dialogue.initiatorId, dialogue.responderId]);
          // Reconferido com a trava: pode ter sido recebida, enviada ou encerrada no meio.
          const still = await tx.warmerMessage.count({
            where: {
              id: message.id,
              dialogue: { status: WarmerDialogueStatus.RUNNING },
              receivedAt: null,
              status: { in: [WarmerMessageStatus.SENT, WarmerMessageStatus.DUE] },
              ...(message.undelivered ? { deliveredAt: null } : {}),
            },
          });
          if (still === 0) return [];
          const reason = message.undelivered ? WarmerAbortReason.DELIVERY_TIMEOUT : WarmerAbortReason.REPLY_TIMEOUT;
          return abortDialogues(tx, [dialogue], { reason, now: input.now, nextPlanAt: input.nextPlanAt });
        })),
      );
    }
    return aborted;
  }

  async recentScriptIds(input: { numberIds: readonly [string, string]; since: Date; lastOfPair: number }): Promise<string[]> {
    const ids = [...input.numberIds].sort();
    const [ofPair, ofNumbers] = await Promise.all([
      this.prisma.warmerDialogue.findMany({
        where: { pair: { lowNumberId: ids[0], highNumberId: ids[1] }, scriptId: { not: null } },
        orderBy: { startedAt: 'desc' },
        take: input.lastOfPair,
        select: { scriptId: true },
      }),
      this.prisma.warmerDialogue.findMany({
        where: {
          scriptId: { not: null },
          startedAt: { gte: input.since },
          OR: [{ initiatorId: { in: ids } }, { responderId: { in: ids } }],
        },
        select: { scriptId: true },
      }),
    ]);
    return [...new Set([...ofPair, ...ofNumbers].map((d) => d.scriptId!))];
  }

  countAiSince(since: Date): Promise<number> {
    return this.prisma.warmerDialogue.count({ where: { source: WarmerDialogueSource.AI, startedAt: { gte: since } } });
  }

  async purgeFinishedBefore(before: Date, limit: number): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM "warmer_dialogues" WHERE "id" IN (
        SELECT "id" FROM "warmer_dialogues" WHERE "startedAt" < ${ts(before)} AND "status" <> 'RUNNING'
        ORDER BY "startedAt" LIMIT ${limit})`;
  }
}
