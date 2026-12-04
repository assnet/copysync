/**
 * Vagas do Aquecedor lidas do snapshot de entitlements (WARM-03). Diferente do resto do projeto: nunca é ilimitado;
 * chave ausente, `null` ou inválida = 0. Chaves idênticas às de `entitlementKeys.ts`.
 */
export const WARMER_LIMIT_KEYS = {
  NUMBERS: 'warmer_numbers',
  EXTRA_NUMBERS: 'warmer_extra_numbers',
} as const;

/** Aceita string numérica, como `GET /subscription`: a tela e a trava nunca divergem. */
function positiveInt(value: unknown): number {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Números que o plano dá, sem os extras da conta. */
export function readWarmerPlanNumbers(snapshot: Readonly<Record<string, unknown>>): number {
  return positiveInt(snapshot[WARMER_LIMIT_KEYS.NUMBERS]);
}

/** Vagas = números do plano + números extras da conta. */
export function readWarmerSlotLimit(snapshot: Readonly<Record<string, unknown>>): number {
  return readWarmerPlanNumbers(snapshot) + positiveInt(snapshot[WARMER_LIMIT_KEYS.EXTRA_NUMBERS]);
}
