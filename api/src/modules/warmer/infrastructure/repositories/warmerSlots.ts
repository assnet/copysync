import type { Prisma, PrismaClient } from '@prisma/client';
import { SessionIngestionMode } from '../../../sessions/domain/enums/SessionIngestionMode';
import { WarmerNumberStatus } from '../../domain/enums/WarmerEnums';

type SlotDb = Pick<PrismaClient, 'session' | 'warmerNumber'>;

/**
 * Trava de vaga do tenant. Sempre a PRIMEIRA da transação: depois dela, números em ordem de id, conversa, mensagens e
 * diário (mesma ordem em todo o módulo, para não haver deadlock).
 */
export async function lockWarmerSlots(tx: Prisma.TransactionClient, tenantId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('warmer-limit:' || ${tenantId}, 0))`;
}

/**
 * Vagas ocupadas: sessões dedicadas não excluídas (conectadas ou não, com ou sem número) + números de sessão completa
 * não removidos. A sessão dedicada já ocupa a vaga ao ser criada, então o número dela não conta de novo.
 */
export async function countWarmerSlots(db: SlotDb, tenantId: string): Promise<number> {
  const dedicated = await db.session.count({
    where: { tenantId, deletedAt: null, ingestionMode: SessionIngestionMode.WARMER },
  });
  const shared = await db.warmerNumber.count({
    where: {
      tenantId,
      status: { not: WarmerNumberStatus.REMOVED },
      session: { deletedAt: null, ingestionMode: { not: SessionIngestionMode.WARMER } },
    },
  });
  return dedicated + shared;
}
