import { Prisma, type WarmerNumber as PrismaWarmerNumber } from '@prisma/client';
import type { WarmerDailyCounters } from '../../domain/entities/WarmerEntities';
import type { WarmerAbortedDialogue } from '../../domain/contracts/IWarmerDialogueRepository';
import type { WarmerBreakerOutcome, WarmerBreakerTransition } from '../../domain/contracts/IWarmerNumberRepository';
import { WarmerAbortReason, WarmerBreakerState, WarmerDialogueStatus, WarmerMessageStatus } from '../../domain/enums/WarmerEnums';
import type { BreakerSnapshot } from '../../domain/services/circuitBreaker';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';

/**
 * Peças transacionais comuns aos repositórios do Aquecedor. Ordem de trava: vaga do tenant → números (ordem de id) →
 * conversa → mensagens → diário.
 */
export type Tx = Prisma.TransactionClient;

/** Instante em `timestamp(3)` UTC, sem depender do `TimeZone` da conexão. */
export const ts = (at: Date): Prisma.Sql => Prisma.sql`${at.toISOString()}::timestamp(3)`;

/**
 * Sessão `alias` conectada com lease vivo (relógio do banco); com `workerId`, só a deste processo. `alias` é sempre
 * literal interno.
 */
export function liveSessionSql(alias: string, workerId?: string): Prisma.Sql {
  const s = Prisma.raw(alias);
  const owner = workerId === undefined ? Prisma.sql`${s}."ownerWorkerId" IS NOT NULL` : Prisma.sql`${s}."ownerWorkerId" = ${workerId}`;
  return Prisma.sql`(${s}."deletedAt" IS NULL AND ${s}."status" = 'CONNECTED'::"SessionStatus"
    AND ${owner} AND ${s}."leaseUntil" > (now() AT TIME ZONE 'UTC'))`;
}

export async function lockNumbers(tx: Tx, numberIds: readonly string[]): Promise<PrismaWarmerNumber[]> {
  const ids = [...new Set(numberIds)];
  if (ids.length === 0) return [];
  return tx.$queryRaw<PrismaWarmerNumber[]>`
    SELECT * FROM "warmer_numbers" WHERE "id" = ANY(${ids}::text[]) ORDER BY "id" FOR NO KEY UPDATE`;
}

/** Trava os números e os parceiros das conversas em andamento deles. Devolve só os pedidos. */
export async function lockNumbersWithPeers(tx: Tx, numberIds: readonly string[]): Promise<PrismaWarmerNumber[]> {
  const running = await findRunning(tx, numberIds);
  const rows = await lockNumbers(tx, [...numberIds, ...running.flatMap((d) => [d.initiatorId, d.responderId])]);
  return rows.filter((r) => numberIds.includes(r.id));
}

const findRunning = (tx: Tx, numberIds: readonly string[]) =>
  tx.warmerDialogue.findMany({
    where: {
      status: WarmerDialogueStatus.RUNNING,
      OR: [{ initiatorId: { in: [...numberIds] } }, { responderId: { in: [...numberIds] } }],
    },
    select: { id: true, initiatorId: true, responderId: true },
  });

/** Com os números já travados. Turno em envio termina (o executor confirma depois); os demais viram `SKIPPED`. */
export async function abortRunningIn(
  tx: Tx,
  input: { numberIds: readonly string[]; reason: WarmerAbortReason; now: Date; nextPlanAt: Date | null },
): Promise<WarmerAbortedDialogue[]> {
  return abortDialogues(tx, await findRunning(tx, input.numberIds), input);
}

export async function abortDialogues(
  tx: Tx,
  dialogues: readonly { id: string; initiatorId: string; responderId: string }[],
  input: { reason: WarmerAbortReason; now: Date; nextPlanAt: Date | null },
): Promise<WarmerAbortedDialogue[]> {
  if (dialogues.length === 0) return [];
  const ids = dialogues.map((d) => d.id);
  const open = await tx.warmerMessage.findMany({
    where: { dialogueId: { in: ids }, status: { not: WarmerMessageStatus.PLANNED } },
    orderBy: { turn: 'desc' },
    distinct: ['dialogueId'],
  });
  await tx.warmerDialogue.updateMany({
    where: { id: { in: ids }, status: WarmerDialogueStatus.RUNNING },
    data: { status: WarmerDialogueStatus.ABORTED, abortReason: input.reason, finishedAt: input.now },
  });
  await tx.warmerMessage.updateMany({
    where: { dialogueId: { in: ids }, status: { in: [WarmerMessageStatus.PLANNED, WarmerMessageStatus.DUE] } },
    data: { status: WarmerMessageStatus.SKIPPED },
  });
  if (input.nextPlanAt) await restUntil(tx, dialogues.flatMap((d) => [d.initiatorId, d.responderId]), input.nextPlanAt);
  return dialogues.map((d) => {
    const stopped = open.find((m) => m.dialogueId === d.id);
    const message = stopped && PrismaWarmerMapper.message(stopped);
    return {
      dialogueId: d.id,
      reason: input.reason,
      initiatorId: d.initiatorId,
      responderId: d.responderId,
      stoppedAt: message
        ? { senderId: message.senderId, recipientId: message.recipientId, messageId: message.id, status: message.status }
        : null,
    };
  });
}

/** Descanso mínimo: nunca encurta o que já estava marcado. */
export async function restUntil(tx: Tx, numberIds: readonly string[], at: Date): Promise<void> {
  await tx.$executeRaw`
    UPDATE "warmer_numbers" SET "nextPlanAt" = GREATEST(COALESCE("nextPlanAt", ${ts(at)}), ${ts(at)})
    WHERE "id" = ANY(${[...new Set(numberIds)]}::text[])`;
}

/** Com a linha travada (`row` recém-lida). */
export async function applyBreaker(
  tx: Tx,
  row: PrismaWarmerNumber,
  now: Date,
  transition: WarmerBreakerTransition,
): Promise<WarmerBreakerOutcome> {
  const number = PrismaWarmerMapper.number(row);
  const { breakerState, breakerUntil, breakerReason, consecutiveFailures } = number;
  const current: BreakerSnapshot = { breakerState, breakerUntil, breakerReason, consecutiveFailures };
  const next = transition(current);
  if (next === current) return { number, opened: false };
  const opened = next.breakerState === WarmerBreakerState.OPEN && breakerState !== WarmerBreakerState.OPEN;
  const updated = await tx.warmerNumber.update({
    where: { id: row.id },
    data: {
      breakerState: next.breakerState,
      breakerUntil: next.breakerUntil,
      breakerReason: next.breakerReason,
      consecutiveFailures: next.consecutiveFailures,
      ...(opened ? { breakerOpenedAt: now } : {}),
    },
  });
  return { number: PrismaWarmerMapper.number(updated), opened };
}

/** Soma no diário em uma instrução; cria o dia se preciso. */
export async function bumpDaily(
  tx: Pick<Tx, '$executeRaw'>,
  numberId: string,
  dayKey: string,
  delta: Partial<WarmerDailyCounters>,
): Promise<void> {
  const d: WarmerDailyCounters = {
    sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0, ...delta,
  };
  await tx.$executeRaw`
    INSERT INTO "warmer_number_daily" AS t
      ("numberId", "dayKey", "sent", "received", "delivered", "read", "failed", "rateLimited", "disconnects", "newPartners")
    VALUES (${numberId}, ${dayKey}, ${d.sent}, ${d.received}, ${d.delivered}, ${d.read}, ${d.failed}, ${d.rateLimited},
      ${d.disconnects}, ${d.newPartners})
    ON CONFLICT ("numberId", "dayKey") DO UPDATE SET
      "sent" = t."sent" + EXCLUDED."sent", "received" = t."received" + EXCLUDED."received",
      "delivered" = t."delivered" + EXCLUDED."delivered", "read" = t."read" + EXCLUDED."read",
      "failed" = t."failed" + EXCLUDED."failed", "rateLimited" = t."rateLimited" + EXCLUDED."rateLimited",
      "disconnects" = t."disconnects" + EXCLUDED."disconnects", "newPartners" = t."newPartners" + EXCLUDED."newPartners"`;
}
