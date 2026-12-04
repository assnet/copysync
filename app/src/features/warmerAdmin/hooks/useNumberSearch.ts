import { useEffect, useState } from 'react';
import { adminWarmerService } from '@/services/adminWarmer.service';
import type { WarmerAdminNumber } from '../types';

const MIN_CHARS = 3;
const DEBOUNCE_MS = 300;

/** Procura no servidor os números que ficaram fora do desenho; desligado quando todos já estão nele. */
export function useNumberSearch(text: string, enabled: boolean) {
  const query = text.trim();
  const active = enabled && query.length >= MIN_CHARS;
  const [result, setResult] = useState<{ query: string; items: WarmerAdminNumber[] }>({ query: '', items: [] });

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      adminWarmerService.listNumbers({ search: query })
        .then((page) => page.items, () => [])
        .then((items) => { if (alive) setResult({ query, items }); });
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [active, query]);

  return { items: active && result.query === query ? result.items : [], loading: active && result.query !== query };
}
