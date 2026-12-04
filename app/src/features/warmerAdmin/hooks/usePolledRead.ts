import { useCallback, useEffect, useRef, useState } from 'react';
import { isServiceUnavailable } from '@/services/apiClient';

export const WARMER_POLL_MS = 30_000;

interface Loaded<T> {
  key: string;
  data: T;
}

/**
 * Leitura que se repete a cada `intervalMs` sem apagar o que está na tela: o dado anterior fica até o novo chegar,
 * inclusive ao trocar `key` (aí `stale` avisa que ainda é o antigo). Resposta de chave velha é descartada. Aba
 * oculta não lê; ao voltar, lê na hora. Sem dado na tela não repete sozinha: quem tenta de novo é o estado de erro.
 */
export function usePolledRead<T>(key: string, read: () => Promise<T>, intervalMs = WARMER_POLL_MS) {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  /** Leituras concluídas: rearma o intervalo mesmo quando `loading` liga e desliga no mesmo render. */
  const [finished, setFinished] = useState(0);
  const readRef = useRef(read);
  readRef.current = read;
  const callRef = useRef(0);

  const reload = useCallback(async () => {
    const call = ++callRef.current;
    setLoading(true);
    try {
      const data = await readRef.current();
      if (call !== callRef.current) return;
      setLoaded({ key, data });
      setError(null);
    } catch (err) {
      if (call === callRef.current) setError(err);
    } finally {
      if (call === callRef.current) {
        setLoading(false);
        setFinished((n) => n + 1);
      }
    }
  }, [key]);

  useEffect(() => {
    void reload();
    return () => { callRef.current += 1; };
  }, [reload]);

  const hasData = loaded !== null;
  useEffect(() => {
    if (!hasData || loading) return undefined;
    const timer = setTimeout(() => { if (!document.hidden) void reload(); }, intervalMs);
    const onVisible = () => { if (!document.hidden) void reload(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [hasData, loading, finished, reload, intervalMs]);

  return {
    data: loaded?.data ?? null,
    /** O dado na tela é de outra `key` (a nova ainda está chegando ou falhou). */
    stale: loaded !== null && loaded.key !== key,
    loading,
    failed: error !== null,
    unavailable: isServiceUnavailable(error),
    reload,
  };
}
