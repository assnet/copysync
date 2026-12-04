import { Prisma, type PrismaClient, type WarmerNumber as PrismaWarmerNumber } from '@prisma/client';
import type { DedicatedSessionCreateData } from '../../../sessions/domain/contracts/ISessionRepository';
import type { Session } from '../../../sessions/domain/entities/Session';
import { parseSessionIngestionMode, SessionIngestionMode } from '../../../sessions/domain/enums/SessionIngestionMode';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerNumberAlreadyEnrolledError, WarmerSessionNotEligibleError } from '../../../../shared/errors/internal/WarmerErrors';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionResolution,
} from '../../domain/enums/WarmerEnums';
import { CLOSED_BREAKER, type BreakerSnapshot } from '../../domain/services/circuitBreaker';
import { WARMER_LIMIT_KEYS } from '../../domain/services/warmerLimits';
import { WARMER_ENTRY_REST_MS } from '../../domain/contracts/IWarmerNumberRepository';
import type {
  EnableWarmerNumberInput,
  IWarmerNumberRepository,
  PauseWarmerNumberInput,
  RemoveWarmerNumberInput,
  ResumeWarmerNumberInput,
  WarmerBreakerOutcome,
  WarmerBreakerTransition,
  WarmerDedicatedSession,
  WarmerDisconnectedNumber,
  WarmerGlobalBreakerStats,
  WarmerPlannableNumber,
  WarmerSlotUsage,
  WarmerSuppressionEntry,
} from '../../domain/contracts/IWarmerNumberRepository';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';
import { countWarmerSlots, lockWarmerSlots } from './warmerSlots';
import { abortRunningIn, applyBreaker, liveSessionSql, lockNumbers, lockNumbersWithPeers, restUntil, ts, type Tx } from './warmerTx';

const toNumber = PrismaWarmerMapper.number;
const { ACTIVE, PAUSED, REMOVED } = WarmerNumberStatus;

/** `prismaSessionRepository.createDedicated`: grava na transação recebida, sem checar vaga. */
export type CreateDedicatedSession = (data: DedicatedSessionCreateData, tx: Prisma.TransactionClient) => Promise<Session>;

export class PrismaWarmerNumberRepository implements IWarmerNumberRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly createDedicated: CreateDedicatedSession,
  ) {}

  async listByTenant(tenantId: string): Promise<WarmerNumber[]> {
    const rows = await this.prisma.warmerNumber.findMany({
      where: { tenantId, status: { not: REMOVED } },
      orderBy: [{ enrolledAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toNumber);
  }

  async findById(tenantId: string, numberId: string): Promise<WarmerNumber | null> {
    const row = await this.prisma.warmerNumber.findFirst({ where: { id: numberId, tenantId } });
    return row ? toNumber(row) : null;
  }

  async findByIdForPlatform(numberId: string): Promise<WarmerNumber | null> {
    const row = await this.prisma.warmerNumber.findUnique({ where: { id: numberId } });
    return row ? toNumber(row) : null;
  }

  async findBySession(sessionId: string): Promise<WarmerNumber | null> {
    const row = await this.prisma.warmerNumber.findFirst({ where: { sessionId, status: { not: REMOVED } } });
    return row ? toNumber(row) : null;
  }

  async slotUsage(tenantId: string): Promise<WarmerSlotUsage> {
    const [used, active] = await Promise.all([countWarmerSlots(this.prisma, tenantId), this.countActive(this.prisma, tenantId)]);
    return { used, active };
  }

  async enableWithinLimit(input: EnableWarmerNumberInput, limit: number): Promise<WarmerNumber> {
    const { tenantId, sessionId, now } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockWarmerSlots(tx, tenantId);
        const session = await tx.session.findFirst({
          where: { id: sessionId, tenantId, deletedAt: null },
          select: { phone: true, status: true, engine: true, ingestionMode: true },
        });
        if (!session) throw new WarmerSessionNotEligibleError('NOT_FOUND');
        if (session.engine !== 'baileys') throw new WarmerSessionNotEligibleError('UNSUPPORTED_CHANNEL');

        const [existing] = await tx.$queryRaw<PrismaWarmerNumber[]>`
          SELECT * FROM "warmer_numbers" WHERE "sessionId" = ${sessionId} FOR NO KEY UPDATE`;
        if (existing && existing.status !== REMOVED) return toNumber(existing);
        if (session.status !== 'CONNECTED' || !session.phone) throw new WarmerSessionNotEligibleError('NOT_CONNECTED');

        const dedicated = parseSessionIngestionMode(session.ingestionMode) === SessionIngestionMode.WARMER;
        // A dedicada já está na contagem: basta caber no limite, não precisa de vaga livre.
        const used = await countWarmerSlots(tx, tenantId);
        if (dedicated ? used > limit : used >= limit) throw new PlanLimitReachedError(WARMER_LIMIT_KEYS.NUMBERS, limit);

        const [orphan] = await tx.warmerNumber.findMany({
          where: { phone: session.phone, status: { not: REMOVED }, session: { deletedAt: { not: null } } },
        });
        if (orphan) await removeIn(tx, { numberId: orphan.id, actorUserId: null, now });
        // O índice único parcial é a garantia; a leitura só evita o erro do banco no caso comum.
        const taken = await tx.warmerNumber.count({ where: { phone: session.phone, status: { not: REMOVED } } });
        if (taken > 0) throw new WarmerNumberAlreadyEnrolledError();

        // Pelo chip, não pela sessão: excluir a sessão e criar outra não pode apagar o histórico dele.
        const previous =
          orphan ??
          (await tx.warmerNumber.findFirst({ where: { phone: session.phone, status: REMOVED }, orderBy: { removedAt: 'desc' } })) ??
          undefined;
        const lockedByAdmin = previous?.pauseReason === WarmerPauseReason.ADMIN;
        const fresh = {
          phone: session.phone,
          dedicated,
          // Remover e habilitar de novo não tira a trava do super admin.
          status: lockedByAdmin ? PAUSED : ACTIVE,
          pauseReason: lockedByAdmin ? WarmerPauseReason.ADMIN : null,
          enrolledAt: now,
          activeDays: 0,
          lastActiveDayKey: null,
          nextPlanAt: entryRest(now),
          healthScore: null,
          healthAt: null,
          removedAt: null,
          ...inheritedBreaker(previous),
        };
        return toNumber(
          existing
            ? await tx.warmerNumber.update({ where: { id: existing.id }, data: fresh })
            : await tx.warmerNumber.create({ data: { ...fresh, tenantId, sessionId } }),
        );
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new WarmerNumberAlreadyEnrolledError();
      throw err;
    }
  }

  async createDedicatedSession(data: DedicatedSessionCreateData, limit: number): Promise<Session> {
    return this.prisma.$transaction(async (tx) => {
      await lockWarmerSlots(tx, data.tenantId);
      if ((await countWarmerSlots(tx, data.tenantId)) >= limit) throw new PlanLimitReachedError(WARMER_LIMIT_KEYS.NUMBERS, limit);
      return this.createDedicated(data, tx);
    });
  }

  async listDedicatedAwaitingEnrollment(tenantId?: string): Promise<WarmerDedicatedSession[]> {
    const rows = await this.prisma.session.findMany({
      where: {
        ...(tenantId === undefined ? {} : { tenantId }),
        deletedAt: null,
        ingestionMode: SessionIngestionMode.WARMER,
        status: 'CONNECTED',
        phone: { not: null },
        warmerNumber: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, tenantId: true, phone: true },
    });
    return rows.map((r) => ({ tenantId: r.tenantId, sessionId: r.id, phone: r.phone! }));
  }

  async pause(input: PauseWarmerNumberInput): Promise<WarmerNumber | null> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await lockNumbersWithPeers(tx, [input.numberId]);
      const number = row && toNumber(row);
      if (!number || number.tenantId !== input.tenantId) return null;
      const overrides = number.status === PAUSED && number.pauseReason !== null && input.overrideReasons?.includes(number.pauseReason);
      if (number.status !== ACTIVE && !overrides) return null;
      return this.pauseLocked(tx, number.id, input);
    });
  }

  async resume(input: ResumeWarmerNumberInput, limit: number): Promise<WarmerNumber | null> {
    const { tenantId, numberId, allowedReasons, now } = input;
    return this.prisma.$transaction(async (tx) => {
      await lockWarmerSlots(tx, tenantId);
      const [row] = await lockNumbers(tx, [numberId]);
      const number = row && toNumber(row);
      if (!number || number.tenantId !== tenantId || number.status !== PAUSED) return null;
      if (!number.pauseReason || !allowedReasons.includes(number.pauseReason)) return null;
      await assertActiveSlot(tx, tenantId, limit);
      return toNumber(await reactivateIn(tx, numberId, now));
    });
  }

  async remove(input: RemoveWarmerNumberInput): Promise<WarmerNumber | null> {
    const { tenantId, numberId, actorUserId, now } = input;
    return this.prisma.$transaction(async (tx) => {
      const [row] = await lockNumbersWithPeers(tx, [numberId]);
      if (!row || row.tenantId !== tenantId || row.status === REMOVED) return null;
      return toNumber(await removeIn(tx, { numberId, actorUserId, now }));
    });
  }

  async pauseExcess(tenantId: string, limit: number, now: Date): Promise<WarmerNumber[]> {
    return this.prisma.$transaction(async (tx) => {
      await lockWarmerSlots(tx, tenantId);
      const active = await tx.warmerNumber.findMany({
        where: { tenantId, status: ACTIVE },
        orderBy: [{ enrolledAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      const excess = active.slice(Math.max(0, limit)).map((n) => n.id);
      if (excess.length === 0) return [];
      const locked = await lockNumbersWithPeers(tx, excess);
      const paused: WarmerNumber[] = [];
      for (const row of locked.filter((r) => r.status === ACTIVE)) {
        paused.push(
          await this.pauseLocked(tx, row.id, {
            reason: WarmerPauseReason.PLAN_LIMIT,
            abort: { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: null },
            now,
          }),
        );
      }
      return paused;
    });
  }

  async removeForDeletedSessions(now: Date): Promise<WarmerNumber[]> {
    const orphans = await this.prisma.warmerNumber.findMany({
      where: { status: { not: REMOVED }, session: { deletedAt: { not: null } } },
      select: { id: true, tenantId: true },
    });
    const removed: WarmerNumber[] = [];
    for (const { id, tenantId } of orphans) {
      const number = await this.remove({ tenantId, numberId: id, actorUserId: null, now });
      if (number) removed.push(number);
    }
    return removed;
  }

  async listPausedByPlanLimit(): Promise<WarmerNumber[]> {
    const rows = await this.prisma.warmerNumber.findMany({
      where: { status: PAUSED, pauseReason: WarmerPauseReason.PLAN_LIMIT },
      orderBy: [{ enrolledAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toNumber);
  }

  async listTenantsWithActive(): Promise<string[]> {
    const rows = await this.prisma.warmerNumber.findMany({
      where: { status: ACTIVE },
      distinct: ['tenantId'],
      select: { tenantId: true },
    });
    return rows.map((r) => r.tenantId);
  }

  async updateBreaker(numberId: string, now: Date, transition: WarmerBreakerTransition): Promise<WarmerBreakerOutcome | null> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await lockNumbers(tx, [numberId]);
      return row && row.status !== REMOVED ? applyBreaker(tx, row, now, transition) : null;
    });
  }

  async saveHealth(numberId: string, dayKey: string, score: number | null, at: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.warmerNumber.update({ where: { id: numberId }, data: { healthScore: score, healthAt: at } }),
      this.prisma.warmerNumberDaily.upsert({
        where: { numberId_dayKey: { numberId, dayKey } },
        create: { numberId, dayKey, healthScore: score },
        update: { healthScore: score },
      }),
    ]);
  }

  async listPlannable(now: Date, dayKey: string): Promise<WarmerPlannableNumber[]> {
    const rows = await this.prisma.$queryRaw<(PrismaWarmerNumber & { owner: string; sent: number | null; partners: number | null })[]>`
      SELECT n.*, s."ownerWorkerId" AS owner, d."sent" AS sent, d."newPartners" AS partners
      FROM "warmer_numbers" n
      JOIN "sessions" s ON s."id" = n."sessionId" AND ${liveSessionSql('s')} AND s."phone" = n."phone"
      LEFT JOIN "warmer_number_daily" d ON d."numberId" = n."id" AND d."dayKey" = ${dayKey}
      WHERE n."status" = 'ACTIVE'
        AND (n."nextPlanAt" IS NULL OR n."nextPlanAt" <= ${ts(now)})
        AND (n."breakerState" IN ('CLOSED', 'HALF_OPEN') OR (n."breakerState" = 'OPEN' AND n."breakerUntil" <= ${ts(now)}))
        AND NOT EXISTS (SELECT 1 FROM "warmer_dialogues" x WHERE x."initiatorId" = n."id" AND x."status" = 'RUNNING')
        AND NOT EXISTS (SELECT 1 FROM "warmer_dialogues" x WHERE x."responderId" = n."id" AND x."status" = 'RUNNING')
      ORDER BY n."nextPlanAt" NULLS FIRST, n."id"`;
    return rows.map((r) => ({
      ...toNumber(r),
      ownerWorkerId: r.owner,
      today: { sent: r.sent ?? 0, newPartners: r.partners ?? 0 },
    }));
  }

  async listActive(): Promise<WarmerNumber[]> {
    const rows = await this.prisma.warmerNumber.findMany({ where: { status: ACTIVE }, orderBy: { id: 'asc' } });
    return rows.map(toNumber);
  }

  async globalBreakerStats(oneHourAgo: Date): Promise<WarmerGlobalBreakerStats> {
    const [row] = await this.prisma.$queryRaw<{ active: number; opened: number }[]>`
      SELECT COUNT(*) FILTER (WHERE x."status" = 'ACTIVE' OR x.restricted)::int AS active,
        COUNT(*) FILTER (WHERE x.restricted OR (x."status" = 'ACTIVE' AND x."breakerOpenedAt" >= ${ts(oneHourAgo)}))::int AS opened
      FROM (
        SELECT n."status", n."breakerOpenedAt", EXISTS (
          SELECT 1 FROM "warmer_restriction_events" e WHERE e."numberId" = n."id" AND e."detectedAt" >= ${ts(oneHourAgo)}
        ) AS restricted
        FROM "warmer_numbers" n
      ) x`;
    return { activeNumbers: row?.active ?? 0, openedInLastHour: row?.opened ?? 0 };
  }

  async listDisconnectedSince(before: Date): Promise<WarmerDisconnectedNumber[]> {
    // Queda anterior à última conexão é de outro episódio (worker que morreu sem gravar e está reabrindo). Episódio já
    // avisado sai da lista: número abandonado não recebe um e-mail por dia.
    const rows = await this.prisma.$queryRaw<(PrismaWarmerNumber & { sessionName: string; disconnectedAt: Date })[]>`
      SELECT n.*, s."name" AS "sessionName", s."lastDisconnectedAt" AS "disconnectedAt"
      FROM "warmer_numbers" n JOIN "sessions" s ON s."id" = n."sessionId"
      WHERE n."status" = 'ACTIVE' AND s."deletedAt" IS NULL AND s."status" <> 'CONNECTED'::"SessionStatus"
        AND s."lastDisconnectedAt" <= ${ts(before)}
        AND (s."lastConnectedAt" IS NULL OR s."lastDisconnectedAt" >= s."lastConnectedAt")
        AND NOT EXISTS (SELECT 1 FROM "warmer_notifications" w WHERE w."numberId" = n."id" AND w."kind" = 'DISCONNECTED'
          AND w."audience" = 'TENANT' AND w."sentAt" >= s."lastDisconnectedAt")
      ORDER BY n."id"`;
    return rows.map(({ sessionName, disconnectedAt, ...row }) => ({ number: toNumber(row), sessionName, disconnectedAt }));
  }

  async listSuppressionEntries(): Promise<WarmerSuppressionEntry[]> {
    return this.prisma.$queryRaw<WarmerSuppressionEntry[]>`
      SELECT s."id" AS "sessionId", n."phone", COALESCE(n."status" = 'ACTIVE', false) AS active,
        s."ingestionMode" = 'WARMER' AS dedicated
      FROM "sessions" s
      LEFT JOIN "warmer_numbers" n ON n."sessionId" = s."id" AND n."status" <> 'REMOVED'
      WHERE s."deletedAt" IS NULL AND (n."id" IS NOT NULL OR s."ingestionMode" = 'WARMER')`;
  }

  private countActive(db: Pick<PrismaClient, 'warmerNumber'>, tenantId: string): Promise<number> {
    return db.warmerNumber.count({ where: { tenantId, status: ACTIVE } });
  }

  private async pauseLocked(
    tx: Tx,
    numberId: string,
    input: Pick<PauseWarmerNumberInput, 'reason' | 'abort' | 'now'>,
  ): Promise<WarmerNumber> {
    await abortRunningIn(tx, { numberIds: [numberId], now: input.now, ...input.abort });
    return toNumber(await tx.warmerNumber.update({ where: { id: numberId }, data: { status: PAUSED, pauseReason: input.reason } }));
  }
}

/** Retomar exige `ativos < limite`: pausado por limite de plano continua ocupando vaga, então `used` não serve aqui. */
export async function assertActiveSlot(tx: Tx, tenantId: string, limit: number): Promise<void> {
  const active = await tx.warmerNumber.count({ where: { tenantId, status: ACTIVE } });
  if (active >= limit) throw new PlanLimitReachedError(WARMER_LIMIT_KEYS.NUMBERS, limit);
}

const entryRest = (now: Date): Date => new Date(now.getTime() + WARMER_ENTRY_REST_MS);

/** Número já travado: volta a `ACTIVE` com o descanso inicial. */
export async function reactivateIn(tx: Tx, numberId: string, now: Date): Promise<PrismaWarmerNumber> {
  await restUntil(tx, [numberId], entryRest(now));
  return tx.warmerNumber.update({ where: { id: numberId }, data: { status: ACTIVE, pauseReason: null } });
}

async function removeIn(
  tx: Tx,
  { numberId, actorUserId, now }: Pick<RemoveWarmerNumberInput, 'numberId' | 'actorUserId' | 'now'>,
): Promise<PrismaWarmerNumber> {
  await abortRunningIn(tx, { numberIds: [numberId], reason: WarmerAbortReason.NUMBER_UNAVAILABLE, now, nextPlanAt: null });
  await tx.warmerRestrictionEvent.updateMany({
    where: { numberId, resolvedAt: null },
    data: { resolvedAt: now, resolvedByUserId: actorUserId, resolution: WarmerRestrictionResolution.REMOVED },
  });
  return tx.warmerNumber.update({ where: { id: numberId }, data: { status: REMOVED, removedAt: now } });
}

/** Sair e voltar com o mesmo chip não limpa o disjuntor; quem saiu por restrição volta com uma conversa de teste. */
function inheritedBreaker(previous: PrismaWarmerNumber | undefined): BreakerSnapshot {
  if (!previous) return { ...CLOSED_BREAKER };
  if (previous.pauseReason === WarmerPauseReason.RESTRICTION) return { ...CLOSED_BREAKER, breakerState: WarmerBreakerState.HALF_OPEN };
  const { breakerState, breakerUntil, breakerReason, consecutiveFailures } = toNumber(previous);
  return { breakerState, breakerUntil, breakerReason, consecutiveFailures };
}
