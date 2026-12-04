import { serverNow } from '@/services/serverClock';
import type { WarmerExchange, WarmerExchangeFilters, WarmerExchangeStatus } from './types';

/** Datas no formato de `<input type="datetime-local">`, no relógio de quem filtra. */
export interface ExchangeFilterState {
  status: WarmerExchangeStatus | '';
  from: string;
  to: string;
}

export const EMPTY_EXCHANGE_FILTERS: ExchangeFilterState = { status: '', from: '', to: '' };

export const isPeriodInvalid = ({ from, to }: ExchangeFilterState): boolean => Boolean(from && to && from > to);

function toIso(local: string): string {
  const ms = local ? Date.parse(local) : NaN;
  return Number.isNaN(ms) ? '' : new Date(ms).toISOString();
}

/** Filtros da API. Período invertido não vai: a tela avisa no campo e mostra sem período. */
export function toExchangeQuery(filters: ExchangeFilterState, numberId: string | null): WarmerExchangeFilters {
  const invalid = isPeriodInvalid(filters);
  return {
    status: filters.status,
    numberId: numberId ?? '',
    from: invalid ? '' : toIso(filters.from),
    to: invalid ? '' : toIso(filters.to),
  };
}

/** Duração; em andamento conta até agora, pelo relógio do servidor. */
export function exchangeSeconds({ startedAt, finishedAt }: Pick<WarmerExchange, 'startedAt' | 'finishedAt'>, now = serverNow()): number {
  return Math.max(0, ((finishedAt ? Date.parse(finishedAt) : now) - Date.parse(startedAt)) / 1000);
}
