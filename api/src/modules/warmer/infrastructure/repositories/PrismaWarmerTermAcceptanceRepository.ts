import type { PrismaClient } from '@prisma/client';
import type { WarmerTermAcceptance } from '../../domain/entities/WarmerEntities';
import type { IWarmerTermAcceptanceRepository } from '../../domain/contracts/IWarmerTermAcceptanceRepository';

const FIELDS = { tenantId: true, noticeVersion: true, acceptedByUserId: true, acceptedAt: true } as const;

/** Só inclusão: nunca altera nem apaga aceite. */
export class PrismaWarmerTermAcceptanceRepository implements IWarmerTermAcceptanceRepository {
  constructor(private readonly prisma: Pick<PrismaClient, 'warmerTermAcceptance'>) {}

  async find(tenantId: string, noticeVersion: string): Promise<WarmerTermAcceptance | null> {
    return this.prisma.warmerTermAcceptance.findUnique({
      where: { tenantId_noticeVersion: { tenantId, noticeVersion } },
      select: FIELDS,
    });
  }

  async accept(input: WarmerTermAcceptance): Promise<WarmerTermAcceptance> {
    const { tenantId, noticeVersion, acceptedByUserId, acceptedAt } = input;
    await this.prisma.warmerTermAcceptance.createMany({
      data: [{ tenantId, noticeVersion, acceptedByUserId, acceptedAt }],
      skipDuplicates: true,
    });
    return this.prisma.warmerTermAcceptance.findUniqueOrThrow({
      where: { tenantId_noticeVersion: { tenantId, noticeVersion } },
      select: FIELDS,
    });
  }
}
