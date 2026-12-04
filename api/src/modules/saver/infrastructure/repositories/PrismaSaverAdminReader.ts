import { Prisma, type PrismaClient } from '@prisma/client';
import { SaverAdminReadUnavailableError } from '../../../../shared/errors/internal/SaverExportErrors';
import type {
  ISaverAdminReader,
  SaverAdminAccountDetailRow,
  SaverAdminAccountFilter,
  SaverAdminAccountKey,
  SaverAdminAccountRow,
  SaverAdminDayCount,
  SaverAdminExtractionRow,
  SaverAdminOverviewInput,
  SaverAdminOverviewRead,
  SaverAdminProductCount,
} from '../../domain/contracts/ISaverAdminReader';
import { SAVER_LIMIT_KEYS } from '../../domain/services/saverLimits';

/** Tempo máximo de cada leitura do painel do super admin (`SET LOCAL`, vale só na transação). */
export const SAVER_ADMIN_STATEMENT_TIMEOUT = '3s';
const DAY_MS = 24 * 60 * 60_000;
const LIMIT_KEYS = Object.values(SAVER_LIMIT_KEYS);

/** Instante em `timestamp(3)` UTC, sem depender do `TimeZone` da conexão. */
const ts = (at: Date): Prisma.Sql => Prisma.sql`${at.toISOString()}::timestamp(3)`;

interface AccountSqlRow {
  tenantId: string;
  name: string;
  slug: string;
  tenantStatus: string;
  affiliatePlanSlug: string | null;
  productStatus: string | null;
  planSlug: string | null;
  source: string | null;
  expiresAt: Date | null;
  inactiveSince: Date | null;
  productUpdatedAt: Date | null;
  groupsUsed: number;
  scansLast24h: number;
  sessionsTotal: number;
  sessionsConnected: number;
  lastExtractionAt: Date | null;
}

/**
 * Leituras do painel do super admin do Saver. Nunca toca `saver_contacts` (a contagem da base vem do repositório
 * `Platform*`, o único que a lê sem tenant). Custo conhecido (docs/saver.md): contagens na tabela inteira de grupos e
 * itens pendentes, e subconsultas por conta na página (25), todas em índice por `tenantId` e de custo pequeno. Tudo
 * sob `statement_timeout` de 3 s; estourou = 503. A contagem de contatos distintos, que cresce com a conta, fica fora
 * da lista (só no detalhe, com falha tolerada). Sem índice novo: as séries de 14 dias leem `saver_extractions` (uma linha por pedido) e `audit_logs` pelo índice
 * de `action`.
 */
export class PrismaSaverAdminReader implements ISaverAdminReader {
  constructor(private readonly prisma: PrismaClient) {}

  async overview({ now, since, timeZone }: SaverAdminOverviewInput): Promise<SaverAdminOverviewRead> {
    const dayAgo = new Date(now.getTime() - DAY_MS);
    // Literal conferido: o fuso entra no SQL como texto e não vem de usuário.
    if (!/^[A-Za-z_]+\/[A-Za-z_]+$/.test(timeZone)) throw new Error('Invalid time zone');
    const day = (column: string): Prisma.Sql =>
      Prisma.raw(`to_char(${column} AT TIME ZONE 'UTC' AT TIME ZONE '${timeZone}', 'YYYY-MM-DD')`);
    const [, products, groups, queue, paused, extractions, exports] = await this.guarded(() =>
      this.prisma.$transaction([
        this.timeout(),
        this.prisma.$queryRaw<SaverAdminProductCount[]>`
          SELECT "status", "planSlug", "source", COUNT(*)::int AS count
          FROM "tenant_products" WHERE "product" = 'SAVER' GROUP BY 1, 2, 3`,
        this.prisma.$queryRaw<{ active: number; removed: number }[]>`
          SELECT COUNT(*) FILTER (WHERE "removedAt" IS NULL)::int AS active,
                 COUNT(*) FILTER (WHERE "removedAt" IS NOT NULL)::int AS removed
          FROM "saver_groups"`,
        this.prisma.$queryRaw<{ ready: number; waiting: number; running: number; failed: number }[]>`
          SELECT COUNT(*) FILTER (WHERE "status" = 'QUEUED' AND "nextAttemptAt" <= ${ts(now)})::int AS ready,
                 COUNT(*) FILTER (WHERE "status" = 'QUEUED' AND "nextAttemptAt" > ${ts(now)})::int AS waiting,
                 COUNT(*) FILTER (WHERE "status" = 'RUNNING')::int AS running,
                 COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS failed
          FROM "saver_extraction_items"
          WHERE "status" IN ('QUEUED', 'RUNNING') OR ("status" = 'FAILED' AND "finishedAt" >= ${ts(dayAgo)})`,
        this.prisma.$queryRaw<{ reason: string; count: number; next: Date }[]>`
          SELECT COALESCE("pauseReason", 'UNKNOWN') AS reason, COUNT(*)::int AS count, MIN("pausedUntil") AS next
          FROM "saver_session_states" WHERE "pausedUntil" > ${ts(now)} GROUP BY 1 ORDER BY 2 DESC, 1`,
        this.prisma.$queryRaw<SaverAdminDayCount[]>`
          SELECT ${day('"createdAt"')} AS day, "status" AS key, COUNT(*)::int AS count
          FROM "saver_extractions" WHERE "createdAt" >= ${ts(since)} GROUP BY 1, 2`,
        this.prisma.$queryRaw<SaverAdminDayCount[]>`
          SELECT ${day('"createdAt"')} AS day, "action"::text AS key, COUNT(*)::int AS count
          FROM "audit_logs"
          WHERE "action" IN ('SAVER_EXPORTED'::"AuditAction", 'SAVER_PLATFORM_EXPORTED'::"AuditAction") AND "createdAt" >= ${ts(since)}
          GROUP BY 1, 2`,
      ]),
    );
    const q = queue[0];
    return {
      products,
      groups: { active: groups[0]?.active ?? 0, removed: groups[0]?.removed ?? 0 },
      queue: { ready: q?.ready ?? 0, waiting: q?.waiting ?? 0, running: q?.running ?? 0, failedLast24h: q?.failed ?? 0 },
      pausedSessions: paused.map((p) => ({ reason: p.reason, count: p.count })),
      nextResumeAt: paused.reduce<Date | null>((min, p) => (!min || p.next < min ? p.next : min), null),
      extractionsByDay: extractions,
      exportsByDay: exports,
    };
  }

  async listAccounts(filter: SaverAdminAccountFilter, after: SaverAdminAccountKey | null, limit: number, now: Date): Promise<SaverAdminAccountRow[]> {
    // Mesma collation no WHERE e no ORDER BY (keyset estável).
    const [, rows] = await this.guarded(() =>
      this.prisma.$transaction([
        this.timeout(),
        this.prisma.$queryRaw<AccountSqlRow[]>`
          ${accountSelect(now)}
          FROM "tenant_products" p JOIN "tenants" t ON t."id" = p."tenantId"
          WHERE p."product" = 'SAVER'
            ${filter.planSlug ? Prisma.sql`AND p."planSlug" = ${filter.planSlug}` : Prisma.empty}
            ${filter.status ? Prisma.sql`AND p."status" = ${filter.status}` : Prisma.empty}
            ${searchSql(filter.search)}
            ${after ? Prisma.sql`AND (t."name", t."id") > (${after.name}, ${after.id})` : Prisma.empty}
          ORDER BY t."name", t."id"
          LIMIT ${limit}`,
      ]),
    );
    return this.withEntitlements(rows);
  }

  async findAccount(tenantId: string, now: Date, recentExtractions: number): Promise<SaverAdminAccountDetailRow | null> {
    const dayAgo = new Date(now.getTime() - DAY_MS);
    const [contacts, [, rows, queue, paused, extractions]] = await Promise.all([this.countContacts(tenantId), this.guarded(() =>
      this.prisma.$transaction([
        this.timeout(),
        this.prisma.$queryRaw<AccountSqlRow[]>`
          ${accountSelect(now)}
          FROM "tenants" t LEFT JOIN "tenant_products" p ON p."tenantId" = t."id" AND p."product" = 'SAVER'
          WHERE t."id" = ${tenantId}`,
        this.prisma.$queryRaw<{ pending: number; failed: number }[]>`
          SELECT COUNT(*) FILTER (WHERE "status" IN ('QUEUED', 'RUNNING'))::int AS pending,
                 COUNT(*) FILTER (WHERE "status" = 'FAILED' AND "finishedAt" >= ${ts(dayAgo)})::int AS failed
          FROM "saver_extraction_items" WHERE "tenantId" = ${tenantId}`,
        this.prisma.$queryRaw<{ n: number }[]>`
          SELECT COUNT(*)::int AS n FROM "saver_session_states" WHERE "tenantId" = ${tenantId} AND "pausedUntil" > ${ts(now)}`,
        this.prisma.saverExtraction.findMany({
          where: { tenantId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: recentExtractions,
          select: {
            id: true, status: true, trigger: true, totalGroups: true, doneGroups: true, failedGroups: true,
            membersFound: true, newContacts: true, createdAt: true, finishedAt: true,
          },
        }),
      ]),
    )]);
    const [account] = await this.withEntitlements(rows);
    if (!account) return null;
    return {
      ...account,
      contactsUsed: contacts,
      contactsUnavailable: contacts === null,
      queuePending: queue[0]?.pending ?? 0,
      queueFailedLast24h: queue[0]?.failed ?? 0,
      pausedSessions: paused[0]?.n ?? 0,
      recentExtractions: extractions satisfies SaverAdminExtractionRow[],
    };
  }

  async planPresets(planSlugs: readonly string[]): Promise<Record<string, Record<string, unknown>>> {
    const rows = await this.prisma.planEntitlementPreset.findMany({
      where: { planSlug: { in: [...planSlugs] }, key: { in: LIMIT_KEYS } },
      select: { planSlug: true, key: true, value: true },
    });
    const out: Record<string, Record<string, unknown>> = {};
    for (const r of rows) (out[r.planSlug] ??= {})[r.key] = r.value;
    return out;
  }

  /**
   * Contatos distintos em grupo ativo, como o tenant vê (`countDistinctContacts`). Só no detalhe e em transação
   * própria: é a leitura que cresce com a conta, e estourar o tempo aqui devolve null sem derrubar o resto.
   */
  private async countContacts(tenantId: string): Promise<number | null> {
    try {
      const [, rows] = await this.guarded(() =>
        this.prisma.$transaction([
          this.timeout(),
          this.prisma.$queryRaw<{ n: number }[]>`
            SELECT COUNT(DISTINCT m."contactId")::int AS n FROM "saver_group_memberships" m
            JOIN "saver_groups" g ON g."id" = m."groupId" AND g."tenantId" = ${tenantId} AND g."removedAt" IS NULL
            WHERE m."tenantId" = ${tenantId}`,
        ]),
      );
      return rows[0]?.n ?? 0;
    } catch (err) {
      if (err instanceof SaverAdminReadUnavailableError) return null;
      throw err;
    }
  }

  private timeout() {
    return this.prisma.$executeRawUnsafe(`SET LOCAL statement_timeout = '${SAVER_ADMIN_STATEMENT_TIMEOUT}'`);
  }

  private async guarded<T>(read: () => Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (err) {
      if (isStatementTimeout(err)) throw new SaverAdminReadUnavailableError();
      throw err;
    }
  }

  /** Chaves `saver_*` das contas da página numa consulta só. */
  private async withEntitlements(rows: AccountSqlRow[]): Promise<SaverAdminAccountRow[]> {
    if (rows.length === 0) return [];
    const values = await this.prisma.tenantEntitlement.findMany({
      where: { tenantId: { in: rows.map((r) => r.tenantId) }, key: { in: LIMIT_KEYS } },
      select: { tenantId: true, key: true, value: true },
    });
    const byTenant = new Map<string, Record<string, unknown>>();
    for (const v of values) {
      const snapshot = byTenant.get(v.tenantId) ?? {};
      snapshot[v.key] = v.value;
      byTenant.set(v.tenantId, snapshot);
    }
    return rows.map((r) => ({
      tenantId: r.tenantId,
      name: r.name,
      slug: r.slug,
      tenantStatus: r.tenantStatus,
      affiliatePlanSlug: r.affiliatePlanSlug,
      product: r.productStatus === null || r.source === null || r.productUpdatedAt === null
        ? null
        : {
            status: r.productStatus, planSlug: r.planSlug, source: r.source,
            expiresAt: r.expiresAt, inactiveSince: r.inactiveSince, updatedAt: r.productUpdatedAt,
          },
      groupsUsed: r.groupsUsed,
      contactsUsed: null,
      scansLast24h: r.scansLast24h,
      sessionsTotal: r.sessionsTotal,
      sessionsConnected: r.sessionsConnected,
      lastExtractionAt: r.lastExtractionAt,
      entitlements: byTenant.get(r.tenantId) ?? {},
    }));
  }
}

/**
 * Colunas da conta. Uso contado como o tenant vê: grupos ativos e leituras não canceladas em 24 h
 * (`countScansSince`); contatos distintos ficam em `countContacts` (só no detalhe). Sessões = as que o Saver lê
 * (WhatsApp, fora as só de aquecimento).
 */
function accountSelect(now: Date): Prisma.Sql {
  const dayAgo = ts(new Date(now.getTime() - DAY_MS));
  return Prisma.sql`
    SELECT t."id" AS "tenantId", t."name", t."slug", t."status"::text AS "tenantStatus", t."planSlug" AS "affiliatePlanSlug",
      p."status" AS "productStatus", p."planSlug", p."source", p."expiresAt", p."inactiveSince", p."updatedAt" AS "productUpdatedAt",
      (SELECT COUNT(*)::int FROM "saver_groups" g WHERE g."tenantId" = t."id" AND g."removedAt" IS NULL) AS "groupsUsed",
      (SELECT COUNT(*)::int FROM "saver_extraction_items" i
         WHERE i."tenantId" = t."id" AND i."createdAt" >= ${dayAgo} AND i."status" <> 'CANCELLED') AS "scansLast24h",
      (SELECT COUNT(*)::int FROM "sessions" s
         WHERE s."tenantId" = t."id" AND s."deletedAt" IS NULL AND s."engine" = 'baileys' AND s."ingestionMode" = 'FULL') AS "sessionsTotal",
      (SELECT COUNT(*)::int FROM "sessions" s
         WHERE s."tenantId" = t."id" AND s."deletedAt" IS NULL AND s."engine" = 'baileys' AND s."ingestionMode" = 'FULL'
           AND s."status" = 'CONNECTED'::"SessionStatus") AS "sessionsConnected",
      (SELECT MAX(e."createdAt") FROM "saver_extractions" e WHERE e."tenantId" = t."id") AS "lastExtractionAt"`;
}

function searchSql(search: string | null): Prisma.Sql {
  if (!search) return Prisma.empty;
  const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  return Prisma.sql`AND (t."name" ILIKE ${pattern} OR t."slug" ILIKE ${pattern})`;
}

/** `statement_timeout` estourado: `P2010` com SQLSTATE 57014 no `$queryRaw`; fora disso, só a mensagem do Postgres. */
function isStatementTimeout(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && (err.meta as { code?: unknown } | undefined)?.code === '57014') return true;
  return err instanceof Error && /57014|canceling statement due to statement timeout/i.test(err.message);
}
