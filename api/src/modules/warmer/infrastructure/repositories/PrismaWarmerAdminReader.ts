import type { Prisma, PrismaClient } from '@prisma/client';
import type { WarmerDailyCounters, WarmerMessage } from '../../domain/entities/WarmerEntities';
import { WarmerBreakerState, WarmerDialogueStatus, WarmerNumberStatus, type WarmerRestrictionSignal } from '../../domain/enums/WarmerEnums';
import type {
  IWarmerAdminReader,
  WarmerAdminNumberFilter,
  WarmerAdminNumberKey,
  WarmerAdminNumberRow,
  WarmerAdminOverview,
  WarmerExchangeFilter,
  WarmerExchangeKey,
  WarmerExchangeParty,
  WarmerExchangeRow,
} from '../../domain/contracts/IWarmerAdminReader';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';
import { countersOfSum } from './PrismaWarmerDailyRepository';
import { liveSessionSql, ts } from './warmerTx';

const { ACTIVE, PAUSED, REMOVED } = WarmerNumberStatus;

const numberInclude = (dayKey: string) =>
  ({
    tenant: { select: { name: true } },
    session: { select: { name: true, status: true, phone: true, ownerWorkerId: true, leaseUntil: true } },
    daily: { where: { dayKey } },
    restrictionEvents: { where: { resolvedAt: null }, select: { signal: true, detectedAt: true }, take: 1 },
  }) satisfies Prisma.WarmerNumberInclude;

type NumberRow = Prisma.WarmerNumberGetPayload<{ include: ReturnType<typeof numberInclude> }>;

const PARTY = { select: { id: true, phone: true, tenant: { select: { name: true } }, session: { select: { name: true } } } } as const;
const EXCHANGE_INCLUDE = { initiator: PARTY, responder: PARTY } satisfies Prisma.WarmerDialogueInclude;
type ExchangeDbRow = Prisma.WarmerDialogueGetPayload<{ include: typeof EXCHANGE_INCLUDE }>;

const NO_COUNTERS: WarmerDailyCounters = {
  sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0,
};

export class PrismaWarmerAdminReader implements IWarmerAdminReader {
  constructor(private readonly prisma: PrismaClient) {}

  async overview({ dayKey, dayStart }: { dayKey: string; dayStart: Date }): Promise<WarmerAdminOverview> {
    const [numbers, restrictionsOpen, dialogues, messages] = await Promise.all([
      this.prisma.$queryRaw<{ active: number; paused: number; connected: number; breakers: number }[]>`
        SELECT COUNT(*) FILTER (WHERE n."status" = ${ACTIVE})::int AS active,
          COUNT(*) FILTER (WHERE n."status" = ${PAUSED})::int AS paused,
          COUNT(*) FILTER (WHERE n."status" = ${ACTIVE} AND ${liveSessionSql('s')})::int AS connected,
          COUNT(*) FILTER (WHERE n."status" = ${ACTIVE} AND n."breakerState" = ${WarmerBreakerState.OPEN})::int AS breakers
        FROM "warmer_numbers" n JOIN "sessions" s ON s."id" = n."sessionId"`,
      this.prisma.warmerRestrictionEvent.count({ where: { resolvedAt: null } }),
      this.prisma.$queryRaw<{ status: string; count: number }[]>`
        SELECT "status", COUNT(*)::int AS count FROM "warmer_dialogues" WHERE "startedAt" >= ${ts(dayStart)} GROUP BY "status"`,
      this.prisma.warmerNumberDaily.aggregate({
        where: { dayKey },
        _sum: {
          sent: true, received: true, delivered: true, read: true, failed: true, rateLimited: true, disconnects: true, newPartners: true,
        },
      }),
    ]);
    const n = numbers[0]!;
    const of = (status: WarmerDialogueStatus) => dialogues.find((d) => d.status === status)?.count ?? 0;
    return {
      numbers: { active: n.active, paused: n.paused, connected: n.connected, breakersOpen: n.breakers, restrictionsOpen },
      dialoguesToday: {
        running: of(WarmerDialogueStatus.RUNNING), done: of(WarmerDialogueStatus.DONE), aborted: of(WarmerDialogueStatus.ABORTED),
      },
      messagesToday: countersOfSum(messages._sum),
    };
  }

  async listNumbers(
    filter: WarmerAdminNumberFilter,
    after: WarmerAdminNumberKey | null,
    limit: number,
    dayKey: string,
  ): Promise<WarmerAdminNumberRow[]> {
    const search = filter.search?.trim();
    const digits = search?.replace(/\D/g, '');
    const text = { contains: search, mode: 'insensitive' } as const;
    const rows = await this.prisma.warmerNumber.findMany({
      where: {
        status: filter.status ?? { not: REMOVED },
        ...(filter.tenantId ? { tenantId: filter.tenantId } : {}),
        ...(filter.pauseReason ? { pauseReason: filter.pauseReason } : {}),
        ...(filter.breakerState ? { breakerState: filter.breakerState } : {}),
        AND: [
          search
            ? { OR: [{ tenant: { name: text } }, { session: { name: text } }, ...(digits ? [{ phone: { contains: digits } }] : [])] }
            : {},
          after ? { OR: [{ enrolledAt: { lt: after.enrolledAt } }, { enrolledAt: after.enrolledAt, id: { lt: after.id } }] } : {},
        ],
      },
      orderBy: [{ enrolledAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: numberInclude(dayKey),
    });
    return rows.map(toNumberRow);
  }

  async findNumbers(numberIds: readonly string[], dayKey: string): Promise<WarmerAdminNumberRow[]> {
    if (numberIds.length === 0) return [];
    const rows = await this.prisma.warmerNumber.findMany({ where: { id: { in: [...numberIds] } }, include: numberInclude(dayKey) });
    return rows.map(toNumberRow);
  }

  async listEnrolledIds(): Promise<string[]> {
    const rows = await this.prisma.warmerNumber.findMany({
      where: { status: { not: REMOVED } }, select: { id: true }, orderBy: { id: 'asc' },
    });
    return rows.map((r) => r.id);
  }

  async listExchanges(filter: WarmerExchangeFilter, after: WarmerExchangeKey | null, limit: number): Promise<WarmerExchangeRow[]> {
    const rows = await this.prisma.warmerDialogue.findMany({
      where: {
        ...(filter.status ? { status: filter.status } : {}),
        startedAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lt: filter.to } : {}) },
        AND: [
          filter.numberId ? { OR: [{ initiatorId: filter.numberId }, { responderId: filter.numberId }] } : {},
          after ? { OR: [{ startedAt: { lt: after.startedAt } }, { startedAt: after.startedAt, id: { lt: after.id } }] } : {},
        ],
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: EXCHANGE_INCLUDE,
    });
    if (rows.length === 0) return [];
    const totals = await this.prisma.$queryRaw<{ dialogueId: string; sent: number; received: number }[]>`
      SELECT "dialogueId", COUNT("sentAt")::int AS sent, COUNT("receivedAt")::int AS received
      FROM "warmer_messages" WHERE "dialogueId" = ANY(${rows.map((r) => r.id)}::text[]) GROUP BY "dialogueId"`;
    const byId = new Map(totals.map((t) => [t.dialogueId, t]));
    return rows.map((r) => toExchangeRow(r, byId.get(r.id) ?? { sent: 0, received: 0 }));
  }

  async findExchange(dialogueId: string): Promise<(WarmerExchangeRow & { messages: WarmerMessage[] }) | null> {
    const row = await this.prisma.warmerDialogue.findUnique({
      where: { id: dialogueId },
      include: { ...EXCHANGE_INCLUDE, messages: { orderBy: { turn: 'asc' } } },
    });
    if (!row) return null;
    const messages = row.messages.map(PrismaWarmerMapper.message);
    const totals = { sent: messages.filter((m) => m.sentAt).length, received: messages.filter((m) => m.receivedAt).length };
    return { ...toExchangeRow(row, totals), messages };
  }
}

function toNumberRow({ tenant, session, daily, restrictionEvents, ...row }: NumberRow): WarmerAdminNumberRow {
  const restriction = restrictionEvents[0];
  return {
    number: PrismaWarmerMapper.number(row),
    tenantName: tenant.name,
    sessionName: session.name,
    sessionStatus: session.status,
    sessionPhone: session.phone,
    ownerWorkerId: session.leaseUntil && session.leaseUntil.getTime() > Date.now() ? session.ownerWorkerId : null,
    today: daily[0] ? PrismaWarmerMapper.counters(daily[0]) : { ...NO_COUNTERS },
    openRestriction: restriction
      ? { signal: restriction.signal as WarmerRestrictionSignal, detectedAt: restriction.detectedAt }
      : null,
  };
}

function toExchangeRow(row: ExchangeDbRow, totals: { sent: number; received: number }): WarmerExchangeRow {
  const party = (n: ExchangeDbRow['initiator']): WarmerExchangeParty => ({
    numberId: n.id, tenantName: n.tenant.name, sessionName: n.session.name, phone: n.phone,
  });
  return {
    dialogue: PrismaWarmerMapper.dialogue(row),
    initiator: party(row.initiator),
    responder: party(row.responder),
    sent: totals.sent,
    received: totals.received,
  };
}
