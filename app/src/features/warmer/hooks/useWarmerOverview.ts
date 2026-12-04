import { useCallback, useEffect, useRef, useState } from 'react';
import { warmerService } from '@/services/warmer.service';
import { describeWarmerError, type WarmerError } from '../errors';
import type { WarmerOverview, WarmerSessionItem } from '../types';

/** O estado muda devagar: um pedido a cada 30 s, só com a aba visível. */
export const WARMER_POLL_MS = 30_000;

export interface WarmerOverviewState {
  data: WarmerOverview | null;
  /** Última leitura que falhou; com `data`, a tela segue com a leitura anterior. */
  error: WarmerError | null;
  reload: () => Promise<void>;
  /** Resposta de uma ação: troca a linha já e descarta leitura que tenha começado antes dela. */
  applyItem: (item: WarmerSessionItem) => void;
}

export function useWarmerOverview(): WarmerOverviewState {
  const [data, setData] = useState<WarmerOverview | null>(null);
  const [error, setError] = useState<WarmerError | null>(null);
  const seq = useRef(0);
  const loaded = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    clearTimeout(timer.current);
    try {
      const next = await warmerService.getOverview();
      if (mine !== seq.current) return;
      loaded.current = true;
      setData(next);
      setError(null);
    } catch (err) {
      if (mine !== seq.current) return;
      setError(describeWarmerError(err));
    }
    // Sem a 1ª leitura, quem tenta de novo é a tela (ServiceUpdatingState ou o botão).
    if (loaded.current && !document.hidden) timer.current = setTimeout(() => void reload(), WARMER_POLL_MS);
  }, []);

  useEffect(() => {
    void reload();
    const onVisible = () => {
      if (document.hidden) clearTimeout(timer.current);
      else if (loaded.current) void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      seq.current++;
      clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  const applyItem = useCallback((item: WarmerSessionItem) => {
    seq.current++;
    setData((cur) => cur && {
      ...cur,
      sessions: cur.sessions.map((s) => (s.sessionId === item.sessionId ? item : s)),
    });
  }, []);

  return { data, error, reload, applyItem };
}
