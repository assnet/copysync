import type { PrismaClient } from '@prisma/client';
import type { IWarmerNotificationRepository, ReserveWarmerNotificationInput } from '../../domain/contracts/IWarmerNotificationRepository';
import { lockNumbers } from './warmerTx';

export class PrismaWarmerNotificationRepository implements IWarmerNotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async tryReserve({ numberId, kind, audience, now, notSince }: ReserveWarmerNotificationInput): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if ((await lockNumbers(tx, [numberId])).length === 0) return false;
      const recent = await tx.warmerNotification.count({ where: { numberId, kind, audience, sentAt: { gt: notSince } } });
      if (recent > 0) return false;
      await tx.warmerNotification.create({ data: { numberId, kind, audience, sentAt: now } });
      return true;
    });
  }
}
