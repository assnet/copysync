import { WarmerBreakerState } from '../enums/WarmerEnums';
import type { WarmerEngineSettings } from './engineSettings';

export type BreakerReason = 'SEND_FAILURES' | 'RATE_LIMIT' | 'SESSION_LOGGED_OUT' | 'LOW_DELIVERY' | 'TRIAL_FAILED';

/** Mesmos nomes das colunas de `warmer_numbers`. */
export interface BreakerSnapshot {
  breakerState: WarmerBreakerState;
  breakerUntil: Date | null;
  /** Texto do banco; este módulo só grava `BreakerReason`. */
  breakerReason: string | null;
  consecutiveFailures: number;
}

export type BreakerSignal =
  /** Envio aceito pelo WhatsApp: zera a sequência de falhas, mas não prova que a mensagem chegou. */
  | { type: 'SEND_OK' }
  | { type: 'SEND_FAILED' }
  | { type: 'RATE_LIMITED' }
  | { type: 'SESSION_LOGGED_OUT' }
  /** `delivered` = chegou (recebida pelo destinatário ou com recibo). Só envios com prazo já vencido, em janela menor que `openMinutes` (senão a janela antiga reabre). */
  | { type: 'DELIVERY_MEASURED'; sent: number; delivered: number }
  /** Conversa terminou `DONE`: em meia-abertura é o sucesso que fecha. */
  | { type: 'DIALOGUE_DONE' }
  /** Conversa abortada por falta de entrega ou resposta: só conta em meia-abertura. */
  | { type: 'DIALOGUE_ABORTED' }
  /** Passagem do tempo: prazo vencido vira meia-abertura. */
  | { type: 'TICK' }
  /** Retomada após restrição: uma conversa de teste. */
  | { type: 'TRIAL_REQUESTED' }
  /** Super admin rearmou. */
  | { type: 'REARMED' };

/** Com menos envios que isto, a taxa de entrega não abre o disjuntor. */
export const MIN_DELIVERY_SAMPLE = 5;

export const CLOSED_BREAKER: Readonly<BreakerSnapshot> = {
  breakerState: WarmerBreakerState.CLOSED,
  breakerUntil: null,
  breakerReason: null,
  consecutiveFailures: 0,
};

/**
 * Estado + sinal + agora → novo estado. Sem mudança devolve o mesmo objeto (dá para comparar por `===`).
 * Em `HALF_OPEN` o planejador cria no máximo uma conversa, que fecha ou reabre o disjuntor.
 */
export function nextBreaker(
  current: BreakerSnapshot,
  signal: BreakerSignal,
  now: Date,
  settings: WarmerEngineSettings['breaker'],
): BreakerSnapshot {
  const { breakerState: state, consecutiveFailures } = current;
  const isOpen = state === WarmerBreakerState.OPEN;
  const isTrial = state === WarmerBreakerState.HALF_OPEN;

  const open = (reason: BreakerReason, minutes: number, failures = consecutiveFailures): BreakerSnapshot => {
    const until = new Date(now.getTime() + minutes * 60_000);
    // Já aberto por prazo maior: novo sinal nunca encurta.
    if (isOpen && current.breakerUntil && current.breakerUntil >= until) return current;
    return { breakerState: WarmerBreakerState.OPEN, breakerUntil: until, breakerReason: reason, consecutiveFailures: failures };
  };

  switch (signal.type) {
    case 'REARMED':
      return { ...CLOSED_BREAKER };
    case 'TRIAL_REQUESTED':
      return { ...CLOSED_BREAKER, breakerState: WarmerBreakerState.HALF_OPEN, breakerReason: current.breakerReason };
    case 'RATE_LIMITED':
      return open('RATE_LIMIT', settings.rateLimitOpenMinutes);
    case 'SESSION_LOGGED_OUT':
      return open('SESSION_LOGGED_OUT', settings.openMinutes);
    case 'TICK':
      if (!isOpen || (current.breakerUntil && current.breakerUntil > now)) return current;
      return { ...current, breakerState: WarmerBreakerState.HALF_OPEN, breakerUntil: null };
    case 'SEND_FAILED': {
      if (isOpen) return current;
      const failures = consecutiveFailures + 1;
      if (isTrial) return open('TRIAL_FAILED', settings.openMinutes, failures);
      if (failures >= settings.consecutiveFailures) return open('SEND_FAILURES', settings.openMinutes, failures);
      return { ...current, consecutiveFailures: failures };
    }
    case 'SEND_OK':
      return isOpen || consecutiveFailures === 0 ? current : { ...current, consecutiveFailures: 0 };
    case 'DIALOGUE_DONE':
      return isTrial ? { ...CLOSED_BREAKER } : current;
    case 'DIALOGUE_ABORTED':
      return isTrial ? open('TRIAL_FAILED', settings.openMinutes) : current;
    case 'DELIVERY_MEASURED': {
      if (state !== WarmerBreakerState.CLOSED || signal.sent < MIN_DELIVERY_SAMPLE) return current;
      const low = signal.delivered / signal.sent < settings.minDeliveryRate;
      return low ? open('LOW_DELIVERY', settings.openMinutes) : current;
    }
  }
}

/**
 * Disjuntor geral: a parcela dos números ativos cujo disjuntor abriu na última hora passou do limiar.
 * Quem chama desliga o motor; religar é sempre manual.
 */
export function shouldTripGlobalBreaker(
  input: { activeNumbers: number; openedInLastHour: number },
  settings: WarmerEngineSettings['globalBreaker'],
): boolean {
  if (input.activeNumbers === 0 || input.activeNumbers < settings.minNumbers) return false;
  return (input.openedInLastHour / input.activeNumbers) * 100 > settings.openSharePercent;
}
