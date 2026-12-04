import type { Prisma, PrismaClient } from '@prisma/client';
import { parseSessionIngestionMode, SessionIngestionMode } from '../../../sessions/domain/enums/SessionIngestionMode';
import type { IWarmerSessionReader, WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';

const SELECT = {
  id: true, name: true, phone: true, status: true, engine: true, ingestionMode: true, lastDisconnectedAt: true,
} satisfies Prisma.SessionSelect;

type Row = Prisma.SessionGetPayload<{ select: typeof SELECT }>;

const toRef = ({ ingestionMode, ...row }: Row): WarmerSessionRef => ({
  ...row,
  dedicated: parseSessionIngestionMode(ingestionMode) === SessionIngestionMode.WARMER,
});

/** Sempre com `tenantId`; excluída não aparece. */
export class PrismaWarmerSessionReader implements IWarmerSessionReader {
  constructor(private readonly prisma: Pick<PrismaClient, 'session'>) {}

  async listWhatsapp(tenantId: string): Promise<WarmerSessionRef[]> {
    const rows = await this.prisma.session.findMany({
      where: { tenantId, deletedAt: null, engine: 'baileys' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: SELECT,
    });
    return rows.map(toRef);
  }

  async findById(tenantId: string, sessionId: string): Promise<WarmerSessionRef | null> {
    const row = await this.prisma.session.findFirst({ where: { id: sessionId, tenantId, deletedAt: null }, select: SELECT });
    return row ? toRef(row) : null;
  }
}
