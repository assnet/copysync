import { useEffect, useRef, useState } from 'react';

/** Última leitura boa por chave: voltar à vitrine já abre com os números gravados, sem trocar depois. */
const lastGood = new Map<string, unknown>();

/** Só para testes. */
export function resetShowcaseLimitsCache(): void {
  lastGood.clear();
}

/**
 * Limites gravados dos planos de uma vitrine. `null` enquanto carrega, sem chave ou se a leitura falhar: a vitrine
 * segue com o catálogo fixo, sem erro para o cliente. Relê a cada montagem (o super admin pode ter editado o plano).
 */
export function useShowcaseLimits<T>(key: string | null, load: () => Promise<T>): T | null {
  const [state, setState] = useState<{ key: string; value: T } | null>(() =>
    key !== null && lastGood.has(key) ? { key, value: lastGood.get(key) as T } : null);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    loadRef.current()
      .then((value) => {
        lastGood.set(key, value);
        if (!cancelled) setState({ key, value });
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [key]);

  if (key === null) return null;
  if (state?.key === key) return state.value;
  return lastGood.has(key) ? (lastGood.get(key) as T) : null;
}
