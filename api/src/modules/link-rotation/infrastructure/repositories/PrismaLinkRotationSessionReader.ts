import type { PrismaClient } from '@prisma/client';
import type {
  ILinkRotationSessionReader,
  LinkRotationSessionRef,
} from '../../domain/contracts/ILinkRotationSessionReader';
import { PRODUCT_SESSION_WHERE } from '../../../sessions/infrastructure/productSessionFilter';
import { channelForEngine } from '../../domain/services/inviteUrl';

const SELECT = { id: true, name: true, status: true, engine: true, phone: true } as const;

type Row = { id: string; name: string; status: string; engine: string; phone: string | null };
const toRef = (r: Row): LinkRotationSessionRef => ({
  id: r.id, name: r.name, status: r.status, channel: channelForEngine(r.engine), phone: r.phone,
});

/** Sessões do tenant (sem as excluídas e as só de aquecimento) para o rodízio. Sempre com `tenantId`. */
export class PrismaLinkRotationSessionReader implements ILinkRotationSessionReader {
  constructor(private readonly prisma: PrismaClient) {}

  async listByTenant(tenantId: string): Promise<LinkRotationSessionRef[]> {
    const rows = await this.prisma.session.findMany({
      where: { tenantId, deletedAt: null, ...PRODUCT_SESSION_WHERE },
      select: SELECT,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toRef);
  }

  async findById(tenantId: string, sessionId: string): Promise<LinkRotationSessionRef | null> {
    const r = await this.prisma.session.findFirst({ where: { id: sessionId, tenantId, deletedAt: null, ...PRODUCT_SESSION_WHERE }, select: SELECT });
    return r ? toRef(r) : null;
  }
}
