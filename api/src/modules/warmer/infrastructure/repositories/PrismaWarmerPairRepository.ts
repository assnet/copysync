import type { PrismaClient } from '@prisma/client';
import type { ExchangeTotal } from '../../domain/services/exchangeMap';
import type { IWarmerPairRepository, WarmerPairHistory } from '../../domain/contracts/IWarmerPairRepository';
import { ts } from './warmerTx';

export class PrismaWarmerPairRepository implements IWarmerPairRepository {
  constructor(private readonly prisma: Pick<PrismaClient, '$queryRaw'>) {}

  async listHistory(numberIds: readonly string[], dayStart: Date): Promise<WarmerPairHistory[]> {
    if (numberIds.length < 2) return [];
    const ids = [...numberIds];
    return this.prisma.$queryRaw<WarmerPairHistory[]>`
      SELECT p."lowNumberId", p."highNumberId", p."dialogues", p."lastDialogueAt",
        (SELECT COUNT(*) FROM "warmer_dialogues" d WHERE d."pairId" = p."id" AND d."startedAt" >= ${ts(dayStart)})::int AS "dialoguesToday"
      FROM "warmer_pairs" p
      WHERE p."lowNumberId" = ANY(${ids}::text[]) AND p."highNumberId" = ANY(${ids}::text[])`;
  }

  async directionTotals({ from, to }: { from: Date; to: Date }): Promise<ExchangeTotal[]> {
    return this.prisma.$queryRaw<ExchangeTotal[]>`
      SELECT "senderId", "recipientId", COUNT(*)::int AS sent, COUNT("deliveredAt")::int AS delivered
      FROM "warmer_messages"
      WHERE "status" = 'SENT' AND "sentAt" >= ${ts(from)} AND "sentAt" < ${ts(to)}
      GROUP BY "senderId", "recipientId"`;
  }
}
