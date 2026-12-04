import { useEffect, useState } from 'react';

const DEBOUNCE_MS = 300;

/** Procura no servidor depois que a digitação para; resposta de texto antigo é descartada. `search` = função estável. */
export function useServerSearch<T>(text: string, minChars: number, search: (query: string) => Promise<T[]>) {
  const query = text.trim();
  const active = query.length >= minChars;
  const [result, setResult] = useState<{ query: string; items: T[]; failed: boolean }>({ query: '', items: [], failed: false });

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      search(query)
        .then((items) => ({ items, failed: false }), () => ({ items: [], failed: true }))
        .then((next) => { if (alive) setResult({ query, ...next }); });
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [active, query, search]);

  const current = active && result.query === query;
  return { active, items: current ? result.items : [], loading: active && !current, failed: current && result.failed };
}
