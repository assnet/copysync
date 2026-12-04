import { Prisma } from '@prisma/client';
import { prisma } from '../../../../shared/database/prisma.client';
import { PrismaSessionMapper } from '../mappers/PrismaSessionMapper';
import { SessionNotFoundError } from '../../../../shared/errors/internal/SessionErrors';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { PRODUCT_SESSION_WHERE } from '../productSessionFilter';
import { SessionIngestionMode } from '../../domain/enums/SessionIngestionMode';
import type {
  DedicatedSessionCreateData,
  ISessionRepository,
  SessionCreateData,
  SessionLimit,
  SessionStatusUpdate,
} from '../../domain/contracts/ISessionRepository';
import type { Session } from '../../domain/entities/Session';

/** Status com socket aberto ou abrindo (sessão a restaurar no boot). */
const ACTIVE_STATUSES = ['CONNECTING', 'AWAITING_QR', 'AWAITING_PAIRING', 'AWAITING_CODE', 'AWAITING_PASSWORD', 'CONNECTED'] as const;

export class PrismaSessionRepository implements ISessionRepository {
  async create(data: SessionCreateData): Promise<Session> {
    const raw = await prisma.session.create({
      data: {
        tenantId: data.tenantId,
        name: data.name,
        engine: data.engine,
        declaredPhone: data.declaredPhone ?? null,
        status: 'PENDING',
      },
    });
    return PrismaSessionMapper.toDomain(raw);
  }

  async createWithinLimit(data: SessionCreateData, limit: SessionLimit): Promise<Session> {
    const raw = await prisma.$transaction(async (tx) => {
      // Chave própria: não disputa o lock da cota de ofertas do mesmo tenant
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'session-limit:' + data.tenantId}::text))`;
      const used = await tx.session.count({ where: { tenantId: data.tenantId, engine: limit.engine, deletedAt: null, ...PRODUCT_SESSION_WHERE } });
      if (used >= limit.limit) throw new PlanLimitReachedError(limit.key, limit.limit);
      return tx.session.create({
        data: {
          tenantId: data.tenantId,
          name: data.name,
          engine: data.engine,
          declaredPhone: data.declaredPhone ?? null,
          status: 'PENDING',
        },
      });
    });
    return PrismaSessionMapper.toDomain(raw);
  }

  /**
   * `db`: cliente da transação de quem chama. O módulo dono da vaga abre a transação, toma a própria
   * trava, conta as vagas e passa o `tx` aqui, para contagem e criação serem atômicas.
   */
  async createDedicated(data: DedicatedSessionCreateData, db: Pick<Prisma.TransactionClient, 'session'> = prisma): Promise<Session> {
    const raw = await db.session.create({
      data: {
        tenantId: data.tenantId,
        name: data.name,
        engine: 'baileys',
        declaredPhone: data.declaredPhone ?? null,
        status: 'PENDING',
        ingestionMode: SessionIngestionMode.WARMER,
      },
    });
    return PrismaSessionMapper.toDomain(raw);
  }

  async findById(id: string, tenantId: string): Promise<Session | null> {
    const raw = await prisma.session.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    return raw ? PrismaSessionMapper.toDomain(raw) : null;
  }

  async findAllByTenant(tenantId: string): Promise<Session[]> {
    const rows = await prisma.session.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(PrismaSessionMapper.toDomain);
  }

  async countByEngine(tenantId: string): Promise<Record<string, number>> {
    const rows = await prisma.session.groupBy({
      by: ['engine'],
      where: { tenantId, deletedAt: null, ...PRODUCT_SESSION_WHERE },
      _count: { _all: true },
    });
    return Object.fromEntries(rows.map((r) => [r.engine, r._count._all]));
  }

  async findEngineById(id: string): Promise<string | null> {
    const raw = await prisma.session.findUnique({ where: { id }, select: { engine: true } });
    return raw?.engine ?? null;
  }

  async findActiveSessionsForBootstrap(): Promise<Session[]> {
    const rows = await prisma.session.findMany({
      where: {
        deletedAt: null,
        OR: [
          { status: { in: [...ACTIVE_STATUSES] } },
          // Shutdown gracioso (`releaseAllOwned`) grava DISCONNECTED e mantém o pedido de conexão:
          // sem isto, todo deploy deixava todas as sessões desconectadas (incidente 2026-11-06).
          // Desconectar/sair/excluir/suspender limpam o pedido, então não religam aqui.
          { status: 'DISCONNECTED', connectRequestedAt: { not: null } },
        ],
      },
    });
    return rows.map(PrismaSessionMapper.toDomain);
  }

  async findActiveSessionsWithoutLiveLease(): Promise<Session[]> {
    // Relógio do banco em UTC (colunas `timestamp` sem fuso gravadas em UTC), como no lease.
    const ids = await prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "sessions"
      WHERE "deletedAt" IS NULL
        AND "status"::text IN (${Prisma.join([...ACTIVE_STATUSES])})
        AND ("leaseUntil" IS NULL OR "leaseUntil" < (now() AT TIME ZONE 'UTC'))`;
    if (ids.length === 0) return [];
    const rows = await prisma.session.findMany({ where: { id: { in: ids.map((r) => r.id) } } });
    return rows.map(PrismaSessionMapper.toDomain);
  }

  async markDisconnectedIfNoLiveLease(id: string, tenantId: string): Promise<boolean> {
    // Mesmo filtro do SELECT acima, reavaliado no UPDATE: lease tomado no meio vence.
    const n = await prisma.$executeRaw`
      UPDATE "sessions" SET "status" = 'DISCONNECTED'::"SessionStatus",
        "lastDisconnectedAt" = (now() AT TIME ZONE 'UTC'), "updatedAt" = (now() AT TIME ZONE 'UTC')
      WHERE "id" = ${id} AND "tenantId" = ${tenantId} AND "deletedAt" IS NULL
        AND "status"::text IN (${Prisma.join([...ACTIVE_STATUSES])})
        AND ("leaseUntil" IS NULL OR "leaseUntil" < (now() AT TIME ZONE 'UTC'))`;
    return n > 0;
  }

  async markDisconnectedUnlessLeasedElsewhere(id: string, tenantId: string, workerId: string): Promise<boolean> {
    // Mesmo relógio do lease; lease tomado por outro processo entre o SELECT e aqui vence.
    // Tenant reativado depois do SELECT não derruba o socket novo; já DISCONNECTED (listener
    // concluiu) não repete desconexão nem auditoria. Exceção: DISCONNECTED com lease vivo MEU é o
    // `http` que gravou o status e cujo comando de disconnect não chegou (o comando solta o lease);
    // o socket ainda está aqui e a varredura precisa derrubá-lo.
    const n = await prisma.$executeRaw`
      UPDATE "sessions" SET "status" = 'DISCONNECTED'::"SessionStatus", "connectRequestedAt" = NULL,
        "lastDisconnectedAt" = (now() AT TIME ZONE 'UTC'), "updatedAt" = (now() AT TIME ZONE 'UTC')
      WHERE "id" = ${id} AND "tenantId" = ${tenantId} AND "deletedAt" IS NULL
        AND ("status" <> 'DISCONNECTED'::"SessionStatus"
          OR ("ownerWorkerId" = ${workerId} AND "leaseUntil" >= (now() AT TIME ZONE 'UTC')))
        AND EXISTS (SELECT 1 FROM "tenants" t WHERE t."id" = "sessions"."tenantId" AND t."status"::text <> 'ACTIVE')
        AND ("leaseUntil" IS NULL OR "leaseUntil" < (now() AT TIME ZONE 'UTC') OR "ownerWorkerId" = ${workerId})`;
    return n > 0;
  }

  async findOrphanedWithInactiveTenant(limit = 100): Promise<Array<{ id: string; tenantId: string }>> {
    // Sem dono vivo (lease nulo/vencido, relógio do lease) e ainda em status ativo: ninguém mais varre.
    return prisma.$queryRaw<Array<{ id: string; tenantId: string }>>`
      SELECT s."id", s."tenantId" FROM "sessions" s
      JOIN "tenants" t ON t."id" = s."tenantId"
      WHERE s."deletedAt" IS NULL AND t."status"::text <> 'ACTIVE'
        AND s."status"::text IN (${Prisma.join([...ACTIVE_STATUSES])})
        AND (s."leaseUntil" IS NULL OR s."leaseUntil" < (now() AT TIME ZONE 'UTC'))
      ORDER BY s."id" LIMIT ${limit}`;
  }

  async findWithInactiveTenant(sessionIds: readonly string[]): Promise<Array<{ id: string; tenantId: string }>> {
    if (sessionIds.length === 0) return [];
    return prisma.$queryRaw<Array<{ id: string; tenantId: string }>>`
      SELECT s."id", s."tenantId" FROM "sessions" s
      JOIN "tenants" t ON t."id" = s."tenantId"
      WHERE s."id" = ANY(${[...sessionIds]}::text[]) AND s."deletedAt" IS NULL AND t."status"::text <> 'ACTIVE'`;
  }

  /**
   * Updates status and optional timestamps.
   * The caller (use case) must pre-validate tenantId ownership via findById.
   */
  async updateStatus(id: string, tenantId: string, update: SessionStatusUpdate): Promise<Session> {
    // updateMany filters by both id AND tenantId for defense-in-depth.
    const status = prisma.session.updateMany({
      where: { id, tenantId },
      data: {
        status: update.status,
        ...(update.lastConnectedAt !== undefined && { lastConnectedAt: update.lastConnectedAt }),
        ...(update.lastDisconnectedAt !== undefined && {
          lastDisconnectedAt: update.lastDisconnectedAt,
        }),
        ...(update.clearConnectRequest === true && { connectRequestedAt: null }),
      },
    });
    // Juntos: quem vê a sessão fora do ar já precisa ver a data desta queda, não a da anterior.
    const result = update.droppedAt
      ? (await prisma.$transaction([this.recordDrop(id, tenantId, update.droppedAt), status]))[1]
      : await status;

    if (result.count === 0) throw new SessionNotFoundError(id);

    const raw = await prisma.session.findUniqueOrThrow({ where: { id } });
    return PrismaSessionMapper.toDomain(raw);
  }

  private recordDrop(id: string, tenantId: string, at: Date) {
    return prisma.session.updateMany({
      where: {
        id,
        tenantId,
        lastConnectedAt: { lte: at },
        OR: [{ lastDisconnectedAt: null }, { lastDisconnectedAt: { lt: prisma.session.fields.lastConnectedAt } }],
      },
      data: { lastDisconnectedAt: at },
    });
  }

  async markConnectRequested(id: string, tenantId: string): Promise<void> {
    // COALESCE atômico: só grava quando ainda não há pedido (preserva o horário original).
    // Pedido novo zera o backoff de adoção (ADOPT-04); pedido vivo não mexe no contador.
    await prisma.session.updateMany({
      where: { id, tenantId, deletedAt: null, connectRequestedAt: null },
      data: { connectRequestedAt: new Date(), adoptFailures: 0, nextAdoptAt: null },
    });
  }

  async updatePhone(id: string, tenantId: string, phone: string): Promise<Session> {
    const result = await prisma.session.updateMany({
      where: { id, tenantId },
      data: { phone },
    });
    if (result.count === 0) throw new SessionNotFoundError(id);
    const raw = await prisma.session.findUniqueOrThrow({ where: { id } });
    return PrismaSessionMapper.toDomain(raw);
  }

  async updateExternalRef(id: string, tenantId: string, externalRef: string): Promise<Session> {
    const result = await prisma.session.updateMany({
      where: { id, tenantId },
      data: { externalRef },
    });
    if (result.count === 0) throw new SessionNotFoundError(id);
    const raw = await prisma.session.findUniqueOrThrow({ where: { id } });
    return PrismaSessionMapper.toDomain(raw);
  }

  async softDelete(id: string, tenantId: string): Promise<void> {
    await prisma.session.updateMany({
      where: { id, tenantId },
      data: { deletedAt: new Date() },
    });
  }
}
