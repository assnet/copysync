import type { PrismaClient } from '@prisma/client';
import type { SuppressionSession } from '../../domain/services/suppressionPolicy';
import { WarmerNumberStatus } from '../../domain/enums/WarmerEnums';
import { SessionIngestionMode } from '../../../sessions/domain/enums/SessionIngestionMode';
import type { SuppressionSessionSource } from './CachedWarmerPeerSuppression';

/** Sem filtro de tenant de propósito: os pares são formados entre clientes. Nada daqui sai em resposta. */
export class PrismaSuppressionSessionSource implements SuppressionSessionSource {
  constructor(private readonly prisma: PrismaClient) {}

  async listSessions(): Promise<SuppressionSession[]> {
    const rows = await this.prisma.session.findMany({
      where: {
        OR: [
          { ingestionMode: SessionIngestionMode.WARMER },
          { warmerNumber: { is: { status: { not: WarmerNumberStatus.REMOVED } } } },
        ],
      },
      select: { id: true, phone: true, ingestionMode: true, warmerNumber: { select: { phone: true, status: true } } },
    });
    return rows.map((row) => {
      const enrolled = row.warmerNumber && row.warmerNumber.status !== WarmerNumberStatus.REMOVED;
      return {
        sessionId: row.id,
        dedicated: row.ingestionMode === SessionIngestionMode.WARMER,
        // Os dois: sessão pareada de novo com outro número diverge do telefone guardado ao habilitar.
        phones: enrolled ? [row.warmerNumber!.phone, row.phone].filter((p): p is string => Boolean(p)) : [],
      };
    });
  }
}
