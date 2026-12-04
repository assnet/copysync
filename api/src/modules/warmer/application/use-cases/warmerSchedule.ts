import { isWithinActiveWindow, nextActiveStart } from '../../domain/services/activeWindow';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';
import { drawDialogueGapMs, type Rng } from '../../domain/services/humanTiming';

type ScheduleSettings = Pick<WarmerEngineSettings, 'activeHours' | 'delays'>;

/** `at`, ou a próxima abertura da janela mais uma espera sorteada: os números não podem acordar todos no mesmo minuto. */
export function intoActiveWindow(at: Date, settings: ScheduleSettings, rng: Rng): Date {
  if (isWithinActiveWindow(at, settings.activeHours)) return at;
  const start = nextActiveStart(at, settings.activeHours);
  const shifted = new Date(start.getTime() + drawDialogueGapMs(settings.delays, rng));
  return isWithinActiveWindow(shifted, settings.activeHours) ? shifted : start;
}

/** Até quando um número descansa antes de poder entrar em outra conversa. */
export function drawRestUntil(now: Date, settings: ScheduleSettings, rng: Rng): Date {
  return intoActiveWindow(new Date(now.getTime() + drawDialogueGapMs(settings.delays, rng)), settings, rng);
}
