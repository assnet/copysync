import type { PrismaClient } from '@prisma/client';
import type { WarmerDailyCounters, WarmerNumberDaily } from '../../domain/entities/WarmerEntities';
import type { IWarmerDailyRepository, WarmerDayRange } from '../../domain/contracts/IWarmerDailyRepository';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';
import { bumpDaily } from './warmerTx';

const SUM = {
  sent: true, received: true, delivered: true, read: true, failed: true, rateLimited: true, disconnects: true, newPartners: true,
} as const;

/** Soma do Prisma: coluna sem linha vem null. */
export function countersOfSum(sum: { [K in keyof WarmerDailyCounters]: number | null }): WarmerDailyCounters {
  return {
    sent: sum.sent ?? 0,
    received: sum.received ?? 0,
    delivered: sum.delivered ?? 0,
    read: sum.read ?? 0,
    failed: sum.failed ?? 0,
    rateLimited: sum.rateLimited ?? 0,
    disconnects: sum.disconnects ?? 0,
    newPartners: sum.newPartners ?? 0,
  };
}

export class PrismaWarmerDailyRepository implements IWarmerDailyRepository {
  constructor(private readonly prisma: PrismaClient) {}

  increment(numberId: string, dayKey: string, delta: Partial<WarmerDailyCounters>): Promise<void> {
    return bumpDaily(this.prisma, numberId, dayKey, delta);
  }

  async find(numberId: string, dayKey: string): Promise<WarmerNumberDaily | null> {
    const row = await this.prisma.warmerNumberDaily.findUnique({ where: { numberId_dayKey: { numberId, dayKey } } });
    return row ? PrismaWarmerMapper.daily(row) : null;
  }

  async sumByNumber({ from, to }: WarmerDayRange, numberIds: readonly string[]): Promise<Map<string, WarmerDailyCounters>> {
    if (numberIds.length === 0) return new Map();
    const rows = await this.prisma.warmerNumberDaily.groupBy({
      by: ['numberId'],
      where: { numberId: { in: [...numberIds] }, dayKey: { gte: from, lte: to } },
      _sum: SUM,
    });
    return new Map(rows.map((r) => [r.numberId, countersOfSum(r._sum)]));
  }

  async totalsByDay({ from, to }: WarmerDayRange): Promise<({ dayKey: string } & WarmerDailyCounters)[]> {
    const rows = await this.prisma.warmerNumberDaily.groupBy({
      by: ['dayKey'],
      where: { dayKey: { gte: from, lte: to } },
      _sum: SUM,
      orderBy: { dayKey: 'asc' },
    });
    return rows.map((r) => ({ dayKey: r.dayKey, ...countersOfSum(r._sum) }));
  }
}
