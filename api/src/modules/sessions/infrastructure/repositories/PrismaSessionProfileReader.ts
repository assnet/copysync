import type { PrismaClient } from '@prisma/client';
import type { ISessionProfileReader } from '../../../messaging/domain/contracts/ISessionProfileReader';
import { parseSessionIngestionMode, type SessionIngestionMode } from '../../domain/enums/SessionIngestionMode';

/** Sem tenant de propósito: só a engine usa, com o id da sessão que ela mesma está abrindo. */
export class PrismaSessionProfileReader implements ISessionProfileReader {
  constructor(private readonly prisma: PrismaClient) {}

  async profileOf(sessionId: string): Promise<SessionIngestionMode> {
    const row = await this.prisma.session.findUnique({ where: { id: sessionId }, select: { ingestionMode: true } });
    return parseSessionIngestionMode(row?.ingestionMode);
  }
}
