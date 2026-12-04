/** Passos de cor da matriz, do mais claro (1) ao mais forte (5). */
export const MATRIX_LEVELS = 5;

export interface MatrixStep {
  level: number;
  from: number;
  to: number;
}

/**
 * Raiz quadrada: volume baixo ainda muda de cor sem que um par muito ativo apague os demais. 0 = par vazio;
 * qualquer envio já pinta.
 */
export function matrixLevel(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(MATRIX_LEVELS, Math.max(1, Math.ceil(Math.sqrt(value / max) * MATRIX_LEVELS - 1e-9)));
}

/** Faixas inteiras da legenda; passo sem nenhum valor possível (máximo pequeno) não aparece. */
export function matrixSteps(max: number): MatrixStep[] {
  const steps: MatrixStep[] = [];
  let from = 1;
  for (let level = 1; level <= MATRIX_LEVELS && from <= max; level += 1) {
    const to = level === MATRIX_LEVELS ? max : Math.floor(max * (level / MATRIX_LEVELS) ** 2 + 1e-9);
    if (to < from) continue;
    steps.push({ level, from, to });
    from = to + 1;
  }
  return steps;
}

/** Opacidade da cor sobre o papel; os dois modos mantêm 4,5:1 com o texto principal no passo mais forte. */
export const MATRIX_ALPHA = {
  light: [0, 0.14, 0.28, 0.44, 0.62, 0.8],
  dark: [0, 0.16, 0.28, 0.42, 0.56, 0.7],
} as const;
