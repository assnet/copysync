import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { isServiceUnavailable } from '@/services/apiClient';
import { isNotFound, warmerErrorMessage } from '../errors';

export interface WarmerResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  unavailable: boolean;
  reload: () => Promise<void>;
  setData: Dispatch<SetStateAction<T | null>>;
}

/**
 * Um recurso recarregado pela chave; `null` = nada aberto. Na atualização (`reload` ou `version` nova) o dado anterior
 * fica na tela. `errorMessage` troca a leitura dos erros para outro produto.
 */
export function useWarmerResource<T>(
  key: string | null,
  load: () => Promise<T>,
  version = 0,
  errorMessage: (err: unknown) => string = warmerErrorMessage,
): WarmerResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(key !== null);
  const [failure, setFailure] = useState<{ message: string; notFound: boolean; unavailable: boolean } | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const messageRef = useRef(errorMessage);
  messageRef.current = errorMessage;
  const seq = useRef(0);

  const reload = useCallback(async () => {
    if (key === null) return;
    const mine = ++seq.current;
    setLoading(true);
    try {
      const value = await loadRef.current();
      if (mine !== seq.current) return;
      setData(value);
      setFailure(null);
    } catch (err) {
      if (mine === seq.current) {
        setFailure({ message: messageRef.current(err), notFound: isNotFound(err), unavailable: isServiceUnavailable(err) });
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    setData(null);
    setFailure(null);
    setLoading(key !== null);
  }, [key]);

  useEffect(() => {
    void reload();
    return () => { seq.current++; };
  }, [reload, version]);

  return {
    data, loading, reload, setData,
    error: failure?.message ?? null,
    notFound: failure?.notFound ?? false,
    unavailable: failure?.unavailable ?? false,
  };
}
