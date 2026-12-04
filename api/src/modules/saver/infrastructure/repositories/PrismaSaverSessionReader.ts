import type { PrismaClient } from '@prisma/client';
import { PRODUCT_SESSION_WHERE } from '../../../sessions/infrastructure/productSessionFilter';
import type { ISaverSessionReader, SaverSessionRef } from '../../domain/contracts/ISaverSessionReader';

/** Sessão do tenant para o Saver. Sempre com `tenantId`; excluída (`deletedAt`) e só de aquecimento não aparecem. */
export class PrismaSaverSessionReader implements ISaverSessionReader {
  constructor(private readonly prisma: Pick<PrismaClient, 'session'>) {}

  async findById(tenantId: string, sessionId: string): Promise<SaverSessionRef | null> {
    const r = await this.prisma.session.findFirst({
      where: { id: sessionId, tenantId, deletedAt: null, ...PRODUCT_SESSION_WHERE },
      select: { id: true, status: true, engine: true },
    });
    return r ? { id: r.id, status: r.status, engine: r.engine } : null;
  }
}
