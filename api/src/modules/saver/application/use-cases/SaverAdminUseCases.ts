import { NotFoundError, ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import { SaverCursorInvalidError } from '../../../../shared/errors/internal/SaverExportErrors';
import type {
  ISaverAdminReader,
  SaverAdminAccountFilter,
  SaverAdminAccountKey,
  SaverAdminAccountProduct,
  SaverAdminAccountRow,
  SaverAdminExtractionRow,
} from '../../domain/contracts/ISaverAdminReader';
import type { IPlatformSaverContactRepository } from '../../domain/contracts/IPlatformSaverContactRepository';
import type { ISaverEngineSettingsRepository } from '../../domain/contracts/ISaverEngineSettings';
import { SaverExtractionStatus } from '../../domain/enums/SaverEnums';
import { readSaverLimits, type SaverLimit } from '../../domain/services/saverLimits';
import { createSaverAdminAccountCursor, readSaverAdminAccountCursor, saverAdminAccountScope } from '../platformSaverContactCursor';
import { assertSaverPlatform, type SaverPlatformActor } from './saverPlatformActor';

/*
 * Painel do super admin do Saver: visão geral e contas. Só contagens e dados de conta; nenhum contato. Por isso sem
 * `AuditLog` (a auditoria `SAVER_PLATFORM_*` é da base de contatos). Só `SUPER_ADMIN`, checado aqui e na rota.
 */

export const SAVER_ADMIN_SERIES_DAYS = 14;
export const SAVER_ADMIN_TIME_ZONE = 'America/Sao_Paulo';
export const SAVER_ADMIN_ACCOUNTS_PAGE_SIZE = 25;
export const SAVER_ADMIN_RECENT_EXTRACTIONS = 10;
const SEARCH_MAX = 80;
const DAY_MS = 24 * 60 * 60_000;
const PLAN_ORDER = ['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX'];
const EXTRACTION_STATUSES = Object.values(SaverExtractionStatus);

type ExtractionStatusCounts = Record<SaverExtractionStatus, number>;

export interface SaverAdminOverviewDTO {
  generatedAt: Date;
  engine: { workerEnabled: boolean; extractionPaused: boolean; queueRunning: boolean };
  accounts: {
    total: number;
    active: number;
    inactive: number;
    byPlan: { planSlug: string | null; active: number; inactive: number }[];
    bySource: { source: string; active: number; inactive: number }[];
  };
  groups: { active: number; removed: number };
  contacts: { total: number };
  queue: { ready: number; waiting: number; running: number; failedLast24h: number };
  pausedSessions: { total: number; byReason: { reason: string; count: number }[]; nextResumeAt: Date | null };
  extractionsByDay: { day: string; total: number; byStatus: ExtractionStatusCounts }[];
  exportsByDay: { day: string; tenant: number; platform: number }[];
}

/** Os últimos `count` dias no fuso, do mais antigo para hoje (`YYYY-MM-DD`). */
export function lastDays(now: Date, count: number, timeZone: string): string[] {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const base = Date.UTC(y, m - 1, d);
  return Array.from({ length: count }, (_, i) => new Date(base - (count - 1 - i) * DAY_MS).toISOString().slice(0, 10));
}

export interface GetSaverAdminOverviewDeps {
  reader: Pick<ISaverAdminReader, 'overview'>;
  /** Só a contagem da base: nenhuma linha de contato é lida aqui. */
  platformContacts: Pick<IPlatformSaverContactRepository, 'countAll'>;
  settings: Pick<ISaverEngineSettingsRepository, 'get'>;
  /** Flag `SAVER_EXTRACTION_WORKER_ENABLED` deste ambiente, lida a cada chamada. */
  workerEnabled: () => boolean;
  now?: () => Date;
}

export class GetSaverAdminOverviewUseCase {
  constructor(private readonly deps: GetSaverAdminOverviewDeps) {}

  async execute(actor: SaverPlatformActor): Promise<SaverAdminOverviewDTO> {
    assertSaverPlatform(actor);
    const now = this.deps.now?.() ?? new Date();
    const days = lastDays(now, SAVER_ADMIN_SERIES_DAYS, SAVER_ADMIN_TIME_ZONE);
    // Um dia de folga: o corte exato por dia é feito aqui, pelo dia que o banco devolve.
    const since = new Date(now.getTime() - (SAVER_ADMIN_SERIES_DAYS + 1) * DAY_MS);
    const [read, contacts, record] = await Promise.all([
      this.deps.reader.overview({ now, since, timeZone: SAVER_ADMIN_TIME_ZONE }),
      this.deps.platformContacts.countAll(),
      this.deps.settings.get(),
    ]);

    const byPlan = new Map<string | null, { active: number; inactive: number }>();
    const bySource = new Map<string, { active: number; inactive: number }>();
    let active = 0;
    let inactive = 0;
    for (const row of read.products) {
      const isActive = row.status === 'ACTIVE';
      if (isActive) active += row.count;
      else inactive += row.count;
      for (const [map, key] of [[byPlan, row.planSlug], [bySource, row.source]] as const) {
        const entry = (map as Map<string | null, { active: number; inactive: number }>).get(key) ?? { active: 0, inactive: 0 };
        entry[isActive ? 'active' : 'inactive'] += row.count;
        (map as Map<string | null, { active: number; inactive: number }>).set(key, entry);
      }
    }
    const planRank = (slug: string | null): number => {
      const i = slug ? PLAN_ORDER.indexOf(slug) : -1;
      return i >= 0 ? i : PLAN_ORDER.length;
    };

    const workerEnabled = this.deps.workerEnabled();
    const extractionPaused = record?.settings.extractionPaused ?? false;
    return {
      generatedAt: now,
      engine: { workerEnabled, extractionPaused, queueRunning: workerEnabled && !extractionPaused },
      accounts: {
        total: active + inactive,
        active,
        inactive,
        byPlan: [...byPlan.entries()]
          .map(([planSlug, c]) => ({ planSlug, ...c }))
          .sort((a, b) => planRank(a.planSlug) - planRank(b.planSlug) || String(a.planSlug).localeCompare(String(b.planSlug))),
        bySource: [...bySource.entries()].map(([source, c]) => ({ source, ...c })).sort((a, b) => a.source.localeCompare(b.source)),
      },
      groups: read.groups,
      contacts: { total: contacts },
      queue: read.queue,
      pausedSessions: {
        total: read.pausedSessions.reduce((sum, p) => sum + p.count, 0),
        byReason: read.pausedSessions,
        nextResumeAt: read.nextResumeAt,
      },
      extractionsByDay: days.map((day) => {
        const byStatus = Object.fromEntries(EXTRACTION_STATUSES.map((s) => [s, 0])) as ExtractionStatusCounts;
        let total = 0;
        for (const row of read.extractionsByDay) {
          if (row.day !== day) continue;
          total += row.count;
          if (row.key in byStatus) byStatus[row.key as SaverExtractionStatus] += row.count;
        }
        return { day, total, byStatus };
      }),
      exportsByDay: days.map((day) => {
        const count = (action: string): number =>
          read.exportsByDay.filter((r) => r.day === day && r.key === action).reduce((sum, r) => sum + r.count, 0);
        return { day, tenant: count('SAVER_EXPORTED'), platform: count('SAVER_PLATFORM_EXPORTED') };
      }),
    };
  }
}

export interface SaverAdminUsageDTO<U = number> {
  used: U;
  /** `null` = ilimitado. */
  limit: SaverLimit;
}

export interface SaverAdminAccountDTO {
  tenantId: string;
  name: string;
  slug: string;
  tenantStatus: string;
  product: SaverAdminAccountProduct | null;
  /** `contacts.used` null = não calculado: sempre na lista; no detalhe, só com `contactsUnavailable`. */
  usage: { groups: SaverAdminUsageDTO; contacts: SaverAdminUsageDTO<number | null>; scansLast24h: SaverAdminUsageDTO };
  autoRefreshEnabled: boolean;
  sessions: { total: number; connected: number };
  lastExtractionAt: Date | null;
}

/** Limites que cada plano dá hoje (preset gravado, editável em `/admin/plan-entitlements`). */
export interface SaverAdminPlanLimitsDTO {
  planSlug: string;
  groups: SaverLimit;
  contacts: SaverLimit;
  groupScansPerDay: SaverLimit;
  autoRefreshEnabled: boolean;
}

export interface SaverAdminAccountDetailDTO extends SaverAdminAccountDTO {
  /** A contagem de contatos passou do tempo máximo (`usage.contacts.used` null); o resto da conta é válido. */
  contactsUnavailable: boolean;
  /** LITE, PRO, MAX: o que a conta passa a ter ao liberar ou trocar de plano. */
  planLimits: SaverAdminPlanLimitsDTO[];
  affiliatePlanSlug: string | null;
  queue: { pending: number; failedLast24h: number };
  pausedSessions: number;
  recentExtractions: SaverAdminExtractionRow[];
}

/** Limites pelo snapshot da conta (chave ausente = 0): produto inativo ou ausente mostra o que a conta tem de fato. */
function toAccountDTO(row: SaverAdminAccountRow): SaverAdminAccountDTO {
  const limits = readSaverLimits(row.entitlements);
  return {
    tenantId: row.tenantId,
    name: row.name,
    slug: row.slug,
    tenantStatus: row.tenantStatus,
    product: row.product,
    usage: {
      groups: { used: row.groupsUsed, limit: limits.groups },
      contacts: { used: row.contactsUsed, limit: limits.contacts },
      scansLast24h: { used: row.scansLast24h, limit: limits.groupScansPerDay },
    },
    autoRefreshEnabled: limits.autoRefreshEnabled,
    sessions: { total: row.sessionsTotal, connected: row.sessionsConnected },
    lastExtractionAt: row.lastExtractionAt,
  };
}

export interface ListSaverAdminAccountsInput {
  actor: SaverPlatformActor;
  plan?: string | null;
  status?: 'ACTIVE' | 'INACTIVE' | null;
  search?: string | null;
  cursor?: string | null;
}

export interface ListSaverAdminAccountsOutput {
  items: SaverAdminAccountDTO[];
  nextCursor: string | null;
}

export class ListSaverAdminAccountsUseCase {
  constructor(private readonly reader: Pick<ISaverAdminReader, 'listAccounts'>, private readonly now: () => Date = () => new Date()) {}

  async execute(input: ListSaverAdminAccountsInput): Promise<ListSaverAdminAccountsOutput> {
    assertSaverPlatform(input.actor);
    const search = input.search?.trim() || null;
    if (search && search.length > SEARCH_MAX) throw new ValidationError('Search is too long', { field: 'search' });
    const filter: SaverAdminAccountFilter = { planSlug: input.plan ?? null, status: input.status ?? null, search };
    const scope = saverAdminAccountScope(filter);
    let after: SaverAdminAccountKey | null = null;
    if (input.cursor) {
      after = readSaverAdminAccountCursor(input.cursor, scope);
      if (!after) throw new SaverCursorInvalidError();
    }
    const rows = await this.reader.listAccounts(filter, after, SAVER_ADMIN_ACCOUNTS_PAGE_SIZE + 1, this.now());
    const page = rows.slice(0, SAVER_ADMIN_ACCOUNTS_PAGE_SIZE);
    const last = page[page.length - 1];
    return {
      items: page.map(toAccountDTO),
      nextCursor:
        rows.length > SAVER_ADMIN_ACCOUNTS_PAGE_SIZE && last ? createSaverAdminAccountCursor(scope, { name: last.name, id: last.tenantId }) : null,
    };
  }
}

export class GetSaverAdminAccountUseCase {
  constructor(private readonly reader: Pick<ISaverAdminReader, 'findAccount' | 'planPresets'>, private readonly now: () => Date = () => new Date()) {}

  async execute(actor: SaverPlatformActor, tenantId: string): Promise<SaverAdminAccountDetailDTO> {
    assertSaverPlatform(actor);
    const [row, presets] = await Promise.all([
      this.reader.findAccount(tenantId, this.now(), SAVER_ADMIN_RECENT_EXTRACTIONS),
      this.reader.planPresets(PLAN_ORDER),
    ]);
    if (!row) throw new NotFoundError('Tenant', tenantId);
    return {
      ...toAccountDTO(row),
      contactsUnavailable: row.contactsUnavailable,
      // Chave ausente no preset = 0, como a conta receberia (`readSaverLimits`).
      planLimits: PLAN_ORDER.map((planSlug) => ({ planSlug, ...readSaverLimits(presets[planSlug] ?? {}) })),
      affiliatePlanSlug: row.affiliatePlanSlug,
      queue: { pending: row.queuePending, failedLast24h: row.queueFailedLast24h },
      pausedSessions: row.pausedSessions,
      recentExtractions: row.recentExtractions,
    };
  }
}
