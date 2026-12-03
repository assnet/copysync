import { startOfDayInZone } from '../../../assistants/domain/services/startOfDayInZone';
import type { WarmerEngineSettings } from './engineSettings';

/*
 * Mesma convenção do horário de postagem (`campaigns/domain/services/postingWindow`): bit 0 = domingo e,
 * na janela que cruza a meia-noite, o trecho após 00:00 pertence ao dia do início. Não importa de lá
 * porque este módulo não pode depender de `campaigns`.
 */
export const WARMER_TIME_ZONE = 'America/Sao_Paulo';

export type ActiveWindow = WarmerEngineSettings['activeHours'];

const MINUTES_PER_DAY = 1440;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const LOCAL_CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: WARMER_TIME_ZONE,
  hourCycle: 'h23',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function localClock(at: Date): { dayKey: string; weekday: number; minute: number } {
  const parts = Object.fromEntries(LOCAL_CLOCK.formatToParts(at).map((p) => [p.type, p.value]));
  return {
    dayKey: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAYS.indexOf(parts.weekday!),
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Dia do motor (`YYYY-MM-DD` em Brasília): chave dos totais, tetos e fases. */
export function warmerDayKey(at: Date): string {
  return localClock(at).dayKey;
}

/** Instante em que começa o dia do motor que contém `at`. */
export function warmerDayStart(at: Date): Date {
  return startOfDayInZone(at, WARMER_TIME_ZONE);
}

const hasWeekday = (mask: number, weekday: number) => (mask & (1 << weekday)) !== 0;

export function isWithinActiveWindow(at: Date, window: ActiveWindow): boolean {
  const { weekday, minute } = localClock(at);
  const { startMinute, endMinute, weekdaysMask } = window;
  if (startMinute < endMinute) return minute >= startMinute && minute < endMinute && hasWeekday(weekdaysMask, weekday);
  if (minute >= startMinute) return hasWeekday(weekdaysMask, weekday);
  return minute < endMinute && hasWeekday(weekdaysMask, (weekday + 6) % 7);
}

/** `at` se já está na janela; senão o início da próxima. `weekdaysMask` sem dia nenhum lança `RangeError`. */
export function nextActiveStart(at: Date, window: ActiveWindow): Date {
  if (isWithinActiveWindow(at, window)) return at;
  let midnight = warmerDayStart(at);
  for (let day = 0; day <= 7; day += 1) {
    const start = new Date(midnight.getTime() + window.startMinute * 60_000);
    if (start > at && hasWeekday(window.weekdaysMask, localClock(midnight).weekday)) return start;
    midnight = warmerDayStart(new Date(midnight.getTime() + (MINUTES_PER_DAY + 120) * 60_000));
  }
  throw new RangeError(`janela sem dia ativo: ${window.weekdaysMask}`);
}
