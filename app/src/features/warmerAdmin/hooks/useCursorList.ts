import { useCallback, useEffect, useRef, useState } from 'react';
import { isServiceUnavailable } from '@/services/apiClient';
import { isCursorInvalid, warmerErrorMessage } from '../errors';

interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface CursorList<T> {
  items: T[];
  hasMore: boolean;
  /** 1ª página em andamento; com itens na tela é só uma atualização. */
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  /** API fora do ar (deploy) na 1ª página. */
  unavailable: boolean;
  moreError: boolean;
  /** A API recusou o cursor e a lista recomeçou do início. */
  restarted: boolean;
  reload: () => Promise<void>;
  loadMore: () => void;
  /** Troca a linha pelo que a API devolveu depois de uma ação. */
  replace: (item: T) => void;
}

/** Como ler os erros da API do produto; o padrão é o do Aquecedor. */
export interface CursorListErrors {
  message: (err: unknown) => string;
  isCursorInvalid: (err: unknown) => boolean;
}

const WARMER_ERRORS: CursorListErrors = { message: warmerErrorMessage, isCursorInvalid };

/**
 * Lista por cursor assinado. `key` = filtros: trocar descarta a lista e busca a 1ª página; "carregar mais" manda só
 * o cursor devolvido. Dado do servidor: nunca persistido.
 */
export function useCursorList<T extends { id: string }>(
  key: string,
  load: (cursor: string | null) => Promise<CursorPage<T>>,
  errors: CursorListErrors = WARMER_ERRORS,
): CursorList<T> {
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [restarted, setRestarted] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const errorsRef = useRef(errors);
  errorsRef.current = errors;
  /** Resposta de uma busca antiga é descartada. */
  const seq = useRef(0);

  const loadFirst = useCallback(async (afterRestart = false) => {
    const mine = ++seq.current;
    setLoading(true);
    setLoadingMore(false);
    setMoreError(false);
    setRestarted(false);
    try {
      const page = await loadRef.current(null);
      if (mine !== seq.current) return;
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setError(null);
      setUnavailable(false);
      setRestarted(afterRestart);
    } catch (err) {
      if (mine !== seq.current) return;
      setError(errorsRef.current.message(err));
      setUnavailable(isServiceUnavailable(err));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setItems([]);
    setNextCursor(null);
    setError(null);
    void loadFirst();
    return () => { seq.current++; };
  }, [key, loadFirst]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loading || loadingMore) return;
    const mine = seq.current;
    setLoadingMore(true);
    setMoreError(false);
    setRestarted(false);
    try {
      const page = await loadRef.current(nextCursor);
      if (mine !== seq.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(page.nextCursor);
      setLoadingMore(false);
    } catch (err) {
      if (mine !== seq.current) return;
      if (errorsRef.current.isCursorInvalid(err)) {
        void loadFirst(true);
        return;
      }
      setLoadingMore(false);
      setMoreError(true);
    }
  }, [nextCursor, loading, loadingMore, loadFirst]);

  const replace = useCallback((item: T) => setItems((prev) => prev.map((it) => (it.id === item.id ? item : it))), []);

  return {
    items, hasMore: nextCursor !== null, loading, loadingMore, error, unavailable, moreError, restarted, replace,
    reload: () => loadFirst(),
    loadMore: () => void loadMore(),
  };
}
