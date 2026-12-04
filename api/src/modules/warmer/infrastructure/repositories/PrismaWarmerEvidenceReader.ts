import type { PrismaClient } from '@prisma/client';
import { WarmerMessageStatus } from '../../domain/enums/WarmerEnums';
import type { DirectionDelivery } from '../../domain/services/restrictionDetector';
import type { IWarmerEvidenceReader, WarmerSendRejections } from '../../domain/contracts/IWarmerEvidenceReader';
import { liveSessionSql, ts } from './warmerTx';

/** Ids por sentido guardados como evidência. */
const MAX_MESSAGE_IDS = 10;

export class PrismaWarmerEvidenceReader implements IWarmerEvidenceReader {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * `deliveredAt` já cobre os três sinais de chegada (recibo de entrega, de leitura e recebimento na nossa sessão).
   * Destinatário desconectado agora, ou que reconectou/caiu depois do envio, não gera "sem entrega".
   */
  async deliveryStats({ from, undeliveredBefore }: { from: Date; undeliveredBefore: Date }): Promise<DirectionDelivery[]> {
    return this.prisma.$queryRaw<DirectionDelivery[]>`
      SELECT x."senderId", x."recipientId",
        COUNT(x."deliveredAt")::int AS delivered,
        (COUNT(*) FILTER (WHERE x.missing))::int AS undelivered,
        COALESCE((array_agg(x."id" ORDER BY x."sentAt" DESC) FILTER (WHERE x.missing))[1:${MAX_MESSAGE_IDS}::int], '{}') AS "undeliveredMessageIds"
      FROM (
        SELECT m."id", m."senderId", m."recipientId", m."sentAt", m."deliveredAt",
          (m."deliveredAt" IS NULL AND m."sentAt" <= ${ts(undeliveredBefore)} AND ${liveSessionSql('s')}
            AND s."lastConnectedAt" <= m."sentAt"
            AND (s."lastDisconnectedAt" IS NULL OR s."lastDisconnectedAt" <= m."sentAt")) AS missing
        FROM "warmer_messages" m
        JOIN "sessions" s ON s."id" = m."recipientSessionId"
        WHERE m."sentAt" >= ${ts(from)} AND m."status" = 'SENT'
      ) x
      WHERE x."deliveredAt" IS NOT NULL OR x.missing
      GROUP BY x."senderId", x."recipientId"`;
  }

  async connectedNumberIds(numberIds: readonly string[]): Promise<Set<string>> {
    if (numberIds.length === 0) return new Set();
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT n."id" FROM "warmer_numbers" n JOIN "sessions" s ON s."id" = n."sessionId" AND ${liveSessionSql('s')}
      WHERE n."id" = ANY(${[...numberIds]}::text[])`;
    return new Set(rows.map((r) => r.id));
  }

  async consecutiveRejections(numberId: string, since: Date, limit: number): Promise<WarmerSendRejections> {
    // Falha não tem `sentAt`: a ordem é a do claim, preenchido nos dois casos.
    const rows = await this.prisma.warmerMessage.findMany({
      where: {
        senderId: numberId,
        status: { in: [WarmerMessageStatus.SENT, WarmerMessageStatus.FAILED] },
        claimedAt: { gte: since },
      },
      orderBy: [{ claimedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: { id: true, status: true, errorCode: true },
    });
    const firstSent = rows.findIndex((r) => r.status === WarmerMessageStatus.SENT);
    const failed = firstSent < 0 ? rows : rows.slice(0, firstSent);
    return { errorCodes: failed.map((r) => r.errorCode ?? 'UNKNOWN'), messageIds: failed.map((r) => r.id) };
  }
}
