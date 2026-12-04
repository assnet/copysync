import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import type { IWarmerAdminReader, WarmerAdminNumberRow } from '../../domain/contracts/IWarmerAdminReader';
import type { IWarmerDailyRepository } from '../../domain/contracts/IWarmerDailyRepository';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerPairRepository } from '../../domain/contracts/IWarmerPairRepository';
import { warmerDayKey } from '../../domain/services/activeWindow';
import { buildExchangeMap, type ExchangeMap, type ExchangeNodeStats } from '../../domain/services/exchangeMap';
import { assertWarmerPlatform, type WarmerPlatformActor } from './warmerActor';
import { toWarmerAdminNumber, type WarmerAdminNumberDTO } from './warmerAdminView';
import { readEngineSettings } from './warmerSessionView';

const HOUR_MS = 3_600_000;
const WINDOW_MS = { '24h': 24 * HOUR_MS, '7d': 7 * 24 * HOUR_MS, '30d': 30 * 24 * HOUR_MS } as const;
export type WarmerMapWindow = keyof typeof WINDOW_MS;
export const WARMER_MAP_WINDOWS = Object.keys(WINDOW_MS) as WarmerMapWindow[];

export interface WarmerMapNodeDTO extends WarmerAdminNumberDTO {
  stats: ExchangeNodeStats;
  /** Falhas de envio nos dias de calendário tocados pela janela. */
  failed: number;
}

export interface WarmerExchangeMapDTO extends Omit<ExchangeMap<{ id: string }>, 'nodes'> {
  window: WarmerMapWindow;
  from: Date;
  to: Date;
  focus: string | null;
  nodes: WarmerMapNodeDTO[];
}

export interface GetWarmerExchangeMapDeps {
  reader: Pick<IWarmerAdminReader, 'listEnrolledIds' | 'findNumbers'>;
  pairs: Pick<IWarmerPairRepository, 'directionTotals'>;
  daily: Pick<IWarmerDailyRepository, 'sumByNumber'>;
  settings: Pick<IWarmerEngineSettingsRepository, 'get'>;
  now?: () => Date;
}

/** Mapa de trocas (WARM-66): a regra corta o conjunto por ids e só os nós visíveis são detalhados. */
export class GetWarmerExchangeMapUseCase {
  constructor(private readonly deps: GetWarmerExchangeMapDeps) {}

  async execute(actor: WarmerPlatformActor, input: { window: string; focus?: string }): Promise<WarmerExchangeMapDTO> {
    assertWarmerPlatform(actor);
    if (!Object.hasOwn(WINDOW_MS, input.window)) {
      throw new ValidationError(`Window must be one of ${WARMER_MAP_WINDOWS.join(', ')}`, { field: 'window' });
    }
    const window = input.window as WarmerMapWindow;
    const focus = input.focus || null;
    const { reader, pairs, daily } = this.deps;
    const to = this.deps.now?.() ?? new Date();
    const from = new Date(to.getTime() - WINDOW_MS[window]);

    const [ids, totals, settings] = await Promise.all([
      reader.listEnrolledIds(), pairs.directionTotals({ from, to }), readEngineSettings(this.deps.settings),
    ]);
    const { nodes, ...map } = buildExchangeMap({ numbers: ids.map((id) => ({ id })), totals, focusId: focus });

    const visible = nodes.map((n) => n.id);
    const [rows, sums] = visible.length === 0
      ? [[], new Map()]
      : await Promise.all([
          reader.findNumbers(visible, warmerDayKey(to)),
          daily.sumByNumber({ from: warmerDayKey(from), to: warmerDayKey(to) }, visible),
        ]);
    const byId = new Map<string, WarmerAdminNumberRow>(rows.map((r) => [r.number.id, r]));
    return {
      ...map,
      window,
      from,
      to,
      focus,
      nodes: nodes.flatMap(({ id, ...stats }) => {
        const row = byId.get(id);
        return row ? [{ ...toWarmerAdminNumber(row, settings, to), stats, failed: sums.get(id)?.failed ?? 0 }] : [];
      }),
    };
  }
}
