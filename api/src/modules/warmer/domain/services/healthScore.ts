import type { WarmerEngineSettings } from './engineSettings';

/** Soma dos totais diários do número na janela da nota (7 dias). `sent` não inclui `failed`. */
export interface HealthTotals {
  sent: number;
  /** Chegaram: recebidas pela sessão do destinatário OU com recibo de entregue/lido, cada mensagem uma vez. */
  delivered: number;
  read: number;
  received: number;
  failed: number;
  rateLimited: number;
  disconnects: number;
}

/**
 * Pontos perdidos quando a taxa vai de perfeita a péssima (somam 100). Base: tentativas = enviadas + falhas.
 * `read` é quase simbólico: o recibo depende do aparelho do destinatário estar ativo, não da saúde do número.
 */
export const HEALTH_RATE_WEIGHTS = {
  delivered: 50,
  failed: 33,
  received: 15,
  read: 2,
} as const;

/** Pontos perdidos por ocorrência, até o máximo. */
export const HEALTH_EVENT_PENALTIES = {
  rateLimited: { each: 10, max: 30 },
  disconnects: { each: 4, max: 20 },
} as const;

/** Com menos tentativas que isto, uma mensagem ainda em trânsito distorceria as taxas. */
export const HEALTH_MIN_ATTEMPTS = 10;

/** Nota inteira 0–100, ou `null` (neutra: não reduz nem pausa) enquanto não há dado que sustente uma nota. */
export function computeHealthScore(totals: HealthTotals): number | null {
  const attempts = totals.sent + totals.failed;
  let lost = 0;
  for (const key of ['rateLimited', 'disconnects'] as const) {
    const { each, max } = HEALTH_EVENT_PENALTIES[key];
    lost += Math.min(max, totals[key] * each);
  }
  if (attempts >= HEALTH_MIN_ATTEMPTS) {
    const rate = (count: number) => Math.min(1, count / attempts);
    lost += HEALTH_RATE_WEIGHTS.failed * rate(totals.failed);
    for (const key of ['delivered', 'received', 'read'] as const) lost += HEALTH_RATE_WEIGHTS[key] * (1 - rate(totals[key]));
  } else if (lost === 0) {
    return null;
  }
  return Math.max(0, Math.round(100 - lost));
}

export type HealthLevel = 'OK' | 'REDUCED' | 'CRITICAL';

/** `REDUCED` reduz o teto diário; `CRITICAL` pausa o número (`PROTECTION`). */
export function healthLevel(score: number | null, health: WarmerEngineSettings['health']): HealthLevel {
  if (score === null) return 'OK';
  if (score < health.pauseBelow) return 'CRITICAL';
  return score < health.reduceBelow ? 'REDUCED' : 'OK';
}
