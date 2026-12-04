import type { NumericRange, WarmerEngineSettings } from './engineSettings';

/** Uniforme em [0, 1), como `Math.random`. */
export type Rng = () => number;

type Delays = WarmerEngineSettings['delays'];

/** Limites do "digitando": texto longo não segura o turno por minutos. */
export const MIN_TYPING_MS = 1_000;
export const MAX_TYPING_MS = 25_000;

export function drawBetween([min, max]: NumericRange, rng: Rng): number {
  return min + (max - min) * rng();
}

/** Inteiro com as duas pontas incluídas. */
export function drawInteger([min, max]: NumericRange, rng: Rng): number {
  return min + Math.floor((max - min + 1) * rng());
}

const drawMs = (range: NumericRange, unitMs: number, rng: Rng) => Math.round(drawBetween(range, rng) * unitMs);

/** Do recebimento até marcar como lida. */
export function drawReadDelayMs(delays: Delays, rng: Rng): number {
  return drawMs(delays.readSeconds, 1_000, rng);
}

/** Da leitura até começar a responder. */
export function drawReplyDelayMs(delays: Delays, rng: Rng): number {
  return drawMs(delays.replySeconds, 1_000, rng);
}

/** "Digitando" proporcional ao texto; turno sem texto (mídia) usa o mínimo. */
export function drawTypingMs(textLength: number, delays: Delays, rng: Rng): number {
  const ms = Math.round((textLength / drawBetween(delays.typingCharsPerSecond, rng)) * 1_000);
  return Math.min(MAX_TYPING_MS, Math.max(MIN_TYPING_MS, ms));
}

/** Descanso do número até poder entrar em outra conversa. */
export function drawDialogueGapMs(delays: Delays, rng: Rng): number {
  return drawMs(delays.betweenDialoguesMinutes, 60_000, rng);
}

export function drawTurns(settings: Pick<WarmerEngineSettings, 'turnsPerDialogue'>, rng: Rng): number {
  return drawInteger(settings.turnsPerDialogue, rng);
}
