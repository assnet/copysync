import { NotFoundError } from '../../../../shared/errors/internal/ResourceErrors';
import { WarmerNumberNotFoundError } from '../../../../shared/errors/internal/WarmerErrors';
import type {
  IWarmerAdminReader,
  WarmerAdminNumberFilter,
  WarmerAdminOverview,
  WarmerExchangeFilter,
  WarmerExchangeRow,
} from '../../domain/contracts/IWarmerAdminReader';
import type { IWarmerDailyRepository } from '../../domain/contracts/IWarmerDailyRepository';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerPairRepository } from '../../domain/contracts/IWarmerPairRepository';
import type { IWarmerRestrictionEventRepository, WarmerRestrictionRow } from '../../domain/contracts/IWarmerRestrictionEventRepository';
import type { WarmerDailyCounters, WarmerMessage } from '../../domain/entities/WarmerEntities';
import { isWithinActiveWindow, warmerDayKey, warmerDayStart } from '../../domain/services/activeWindow';
import { buildExchangeMap, type ExchangeMap } from '../../domain/services/exchangeMap';
import { WARMER_PAGE_SIZE, readWarmerCursor, toWarmerPage, warmerCursorScope } from '../warmerCursor';
import { assertWarmerPlatform, type WarmerPlatformActor } from './warmerActor';
import { toWarmerAdminNumber, type WarmerAdminNumberDTO } from './warmerAdminView';
import { readEngineSettings } from './warmerSessionView';

/*
 * Leituras do painel do super admin (WARM-60..62), de todas as contas. Nunca usar em rota de conta.
 */
const DAY_MS = 86_400_000;
export const WARMER_TREND_DAYS = 14;
export const WARMER_COVERAGE_DAYS = 30;

export interface WarmerPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface WarmerAdminReadDeps {
  reader: IWarmerAdminReader;
  settings: Pick<IWarmerEngineSettingsRepository, 'get'>;
  daily: Pick<IWarmerDailyRepository, 'totalsByDay' | 'sumByNumber'>;
  pairs: Pick<IWarmerPairRepository, 'directionTotals'>;
  restrictions: Pick<IWarmerRestrictionEventRepository, 'listForPlatform'>;
  /** `WARMER_ENGINE_JOB_ENABLED` deste processo. */
  jobsEnabled: () => boolean;
  now?: () => Date;
}

export const ZERO_COUNTERS: Readonly<WarmerDailyCounters> = Object.freeze({
  sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0,
});

export interface WarmerAdminOverviewDTO {
  engine: { enabled: boolean; jobsEnabled: boolean; withinActiveHours: boolean };
  numbers: WarmerAdminOverview['numbers'];
  today: { dialogues: WarmerAdminOverview['dialoguesToday']; messages: WarmerDailyCounters; deliveryPercent: number | null };
  coverage: ExchangeMap<{ id: string }>['coverage'];
  trend: ({ day: string } & WarmerDailyCounters)[];
}

export class GetWarmerAdminOverviewUseCase {
  constructor(private readonly deps: WarmerAdminReadDeps) {}

  async execute(actor: WarmerPlatformActor): Promise<WarmerAdminOverviewDTO> {
    assertWarmerPlatform(actor);
    const { reader, daily, pairs } = this.deps;
    const now = this.deps.now?.() ?? new Date();
    const days = Array.from({ length: WARMER_TREND_DAYS }, (_, i) =>
      warmerDayKey(new Date(now.getTime() - (WARMER_TREND_DAYS - 1 - i) * DAY_MS)));
    const [settings, overview, totalsByDay, ids, totals] = await Promise.all([
      readEngineSettings(this.deps.settings),
      reader.overview({ dayKey: warmerDayKey(now), dayStart: warmerDayStart(now) }),
      daily.totalsByDay({ from: days[0]!, to: days[days.length - 1]! }),
      reader.listEnrolledIds(),
      pairs.directionTotals({ from: new Date(now.getTime() - WARMER_COVERAGE_DAYS * DAY_MS), to: now }),
    ]);
    const byDay = new Map(totalsByDay.map(({ dayKey, ...counters }) => [dayKey, counters]));
    const { sent, delivered } = overview.messagesToday;
    return {
      engine: {
        enabled: settings.enabled,
        jobsEnabled: this.deps.jobsEnabled(),
        withinActiveHours: isWithinActiveWindow(now, settings.activeHours),
      },
      numbers: overview.numbers,
      today: {
        dialogues: overview.dialoguesToday,
        messages: overview.messagesToday,
        // Entrega de mensagem enviada ontem conta hoje: o teto evita passar de 100 %.
        deliveryPercent: sent === 0 ? null : Math.min(100, Math.round((delivered / sent) * 1000) / 10),
      },
      coverage: buildExchangeMap({ numbers: ids.map((id) => ({ id })), totals, maxNodes: 0 }).coverage,
      trend: days.map((day) => ({ day, ...(byDay.get(day) ?? ZERO_COUNTERS) })),
    };
  }
}

export class ListWarmerNumbersUseCase {
  constructor(private readonly deps: WarmerAdminReadDeps) {}

  async execute(actor: WarmerPlatformActor, filter: WarmerAdminNumberFilter, cursor?: string): Promise<WarmerPage<WarmerAdminNumberDTO>> {
    assertWarmerPlatform(actor);
    const clean = { ...filter, search: filter.search?.trim() || undefined };
    const scope = warmerCursorScope('numbers', clean);
    const after = readWarmerCursor(cursor, scope);
    const now = this.deps.now?.() ?? new Date();
    const [rows, settings] = await Promise.all([
      this.deps.reader.listNumbers(clean, after && { enrolledAt: after.at, id: after.id }, WARMER_PAGE_SIZE + 1, warmerDayKey(now)),
      readEngineSettings(this.deps.settings),
    ]);
    const page = toWarmerPage(rows, scope, ({ number }) => ({ at: number.enrolledAt, id: number.id }));
    return { ...page, items: page.items.map((row) => toWarmerAdminNumber(row, settings, now)) };
  }
}

export class GetWarmerAdminNumberUseCase {
  constructor(private readonly deps: WarmerAdminReadDeps) {}

  async execute(actor: WarmerPlatformActor, numberId: string): Promise<{ number: WarmerAdminNumberDTO; last7Days: WarmerDailyCounters }> {
    assertWarmerPlatform(actor);
    const now = this.deps.now?.() ?? new Date();
    const today = warmerDayKey(now);
    const [rows, sums, settings] = await Promise.all([
      this.deps.reader.findNumbers([numberId], today),
      this.deps.daily.sumByNumber({ from: warmerDayKey(new Date(now.getTime() - 6 * DAY_MS)), to: today }, [numberId]),
      readEngineSettings(this.deps.settings),
    ]);
    const row = rows[0];
    if (!row) throw new WarmerNumberNotFoundError();
    return { number: toWarmerAdminNumber(row, settings, now), last7Days: sums.get(numberId) ?? { ...ZERO_COUNTERS } };
  }
}

export class ListWarmerExchangesUseCase {
  constructor(private readonly deps: WarmerAdminReadDeps) {}

  async execute(actor: WarmerPlatformActor, filter: WarmerExchangeFilter, cursor?: string): Promise<WarmerPage<WarmerExchangeRow>> {
    assertWarmerPlatform(actor);
    const scope = warmerCursorScope('exchanges', filter);
    const after = readWarmerCursor(cursor, scope);
    const rows = await this.deps.reader.listExchanges(filter, after && { startedAt: after.at, id: after.id }, WARMER_PAGE_SIZE + 1);
    return toWarmerPage(rows, scope, ({ dialogue }) => ({ at: dialogue.startedAt, id: dialogue.id }));
  }
}

export class GetWarmerExchangeUseCase {
  constructor(private readonly deps: WarmerAdminReadDeps) {}

  async execute(actor: WarmerPlatformActor, dialogueId: string): Promise<WarmerExchangeRow & { messages: WarmerMessage[] }> {
    assertWarmerPlatform(actor);
    const exchange = await this.deps.reader.findExchange(dialogueId);
    if (!exchange) throw new NotFoundError('WarmerExchange', dialogueId);
    return exchange;
  }
}

export class ListWarmerRestrictionsUseCase {
  constructor(private readonly deps: WarmerAdminReadDeps) {}

  async execute(
    actor: WarmerPlatformActor,
    filter: { open?: boolean; numberId?: string },
    cursor?: string,
  ): Promise<WarmerPage<WarmerRestrictionRow>> {
    assertWarmerPlatform(actor);
    const scope = warmerCursorScope('restrictions', filter);
    const after = readWarmerCursor(cursor, scope);
    const rows = await this.deps.restrictions.listForPlatform(filter, after && { detectedAt: after.at, id: after.id }, WARMER_PAGE_SIZE + 1);
    return toWarmerPage(rows, scope, (event) => ({ at: event.detectedAt, id: event.id }));
  }
}
