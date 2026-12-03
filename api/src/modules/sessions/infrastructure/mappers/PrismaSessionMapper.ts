import type { Session as PrismaSession } from '@prisma/client';
import { Session } from '../../domain/entities/Session';
import { parseSessionIngestionMode } from '../../domain/enums/SessionIngestionMode';
import type { SessionStatus } from '../../domain/enums/SessionStatus';

export class PrismaSessionMapper {
  static toDomain(raw: PrismaSession): Session {
    return new Session({
      id: raw.id,
      tenantId: raw.tenantId,
      name: raw.name,
      engine: raw.engine,
      phone: raw.phone,
      declaredPhone: raw.declaredPhone ?? null,
      externalRef: raw.externalRef,
      status: raw.status as SessionStatus,
      lastConnectedAt: raw.lastConnectedAt,
      lastDisconnectedAt: raw.lastDisconnectedAt,
      lastSeenAt: raw.lastSeenAt,
      deletedAt: raw.deletedAt,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      connectRequestedAt: raw.connectRequestedAt ?? null,
      leaseUntil: raw.leaseUntil ?? null,
      ingestionMode: parseSessionIngestionMode(raw.ingestionMode),
    });
  }
}
