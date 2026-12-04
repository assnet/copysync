import type { WarmerEngineSettings, WarmerPhaseSettings } from './engineSettings';
import { healthLevel } from './healthScore';
import { drawInteger, type Rng } from './humanTiming';

export interface RampPhase {
  /** 1 = primeira fase (o que o cliente vê como "Fase 1"). */
  number: number;
  settings: WarmerPhaseSettings;
}

/**
 * Dia do aquecimento (1 no dia da habilitação). `activeDays` só soma no 1º envio do dia: antes dele, hoje
 * ainda não está na conta, e a fase não pode mudar no meio do dia.
 */
export function rampDay(number: { activeDays: number; lastActiveDayKey: string | null }, todayKey: string): number {
  return number.lastActiveDayKey === todayKey ? Math.max(1, number.activeDays) : number.activeDays + 1;
}

/** `day` = `rampDay`; `phases` já validado: a última fase não tem fim. */
export function resolveRampPhase(day: number, phases: readonly WarmerPhaseSettings[]): RampPhase {
  const index = phases.findIndex((phase) => phase.untilDay === null || day <= phase.untilDay);
  return { number: index + 1, settings: phases[index]! };
}

export interface RampPlanPhase {
  phase: number;
  fromDay: number;
  /** null = última fase (manutenção), sem fim. */
  untilDay: number | null;
}

/** Faixa de dias de cada fase, sem volume: é o que o cliente pode ver do plano (WARM-16). */
export function rampPlan(phases: readonly WarmerPhaseSettings[]): RampPlanPhase[] {
  return phases.map((phase, i) => ({ phase: i + 1, fromDay: (phases[i - 1]?.untilDay ?? 0) + 1, untilDay: phase.untilDay }));
}

/** Gerador determinístico por texto (FNV-1a + mulberry32): mesma semente, mesma sequência em qualquer processo. */
export function seededRng(seed: string): Rng {
  let state = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) state = Math.imul(state ^ seed.charCodeAt(i), 0x01000193);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Teto de mensagens do número no dia. O sorteio usa número + dia como semente: o planejador roda muitas
 * vezes por dia e precisa do mesmo teto em todas, sem coluna para guardá-lo.
 */
export function dailyMessageCap(
  input: { numberId: string; dayKey: string; phase: WarmerPhaseSettings; healthScore: number | null },
  health: WarmerEngineSettings['health'],
): number {
  const drawn = drawInteger(input.phase.messagesPerDay, seededRng(`${input.numberId}:${input.dayKey}`));
  const factor = healthLevel(input.healthScore, health) === 'OK' ? 1 : health.reduceFactor;
  return Math.max(1, Math.floor(drawn * factor));
}
