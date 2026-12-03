import { useCallback, useEffect, useState } from 'react';
import { isServiceUnavailable } from '@/services/apiClient';
import { adminProxyService } from '@/services/adminProxy.service';
import { proxyAdminStrings } from './strings';
import type { ProxySettingsView, TestProxyInput, TestProxyResult, UpdateProxySettingsInput } from './types';

const s = proxyAdminStrings;

export interface ProxyNotice {
  severity: 'success' | 'warning' | 'error';
  text: string;
}

/**
 * Configuração do proxy: leitura e gravação com `expectedUpdatedAt`. 409 recarrega os valores
 * atuais; 400 marca o campo recusado (`meta.field`). A senha nunca é lida de volta.
 */
export function useProxySettings() {
  const [view, setView] = useState<ProxySettingsView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Falha da leitura por API fora do ar (deploy): mostra o estado de atualização. */
  const [loadUnavailable, setLoadUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Campo recusado pelo servidor num 400 (`meta.field`). Limpo ao salvar de novo ou editar. */
  const [serverFieldError, setServerFieldError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ProxyNotice | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setView(await adminProxyService.get());
      setLoadUnavailable(false);
    } catch (err) {
      setLoadError(s.errors.loadFailed);
      setLoadUnavailable(isServiceUnavailable(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** `true` quando gravou. */
  const save = useCallback(async (input: Omit<UpdateProxySettingsInput, 'expectedUpdatedAt'>): Promise<boolean> => {
    if (!view) return false;
    setSaving(true);
    try {
      const saved = await adminProxyService.update({ ...input, expectedUpdatedAt: view.updatedAt });
      setView(saved);
      setServerFieldError(null);
      setNotice({ severity: 'success', text: s.saved });
      return true;
    } catch (err) {
      const e = err as { status?: number; code?: string; field?: unknown };
      if (e.status === 409 || e.code === 'PROXY_SETTINGS_CONFLICT') {
        setServerFieldError(null);
        await load();
        setNotice({ severity: 'warning', text: s.errors.conflict });
      } else if (e.status === 400 || e.code === 'INVALID_PROXY_SETTINGS') {
        setServerFieldError(typeof e.field === 'string' ? e.field : null);
        setNotice({ severity: 'error', text: s.errors.invalid });
      } else {
        setNotice({ severity: 'error', text: s.errors.saveFailed });
      }
      return false;
    } finally {
      setSaving(false);
    }
  }, [load, view]);

  /** `null` = a chamada falhou (serviço fora do ar ou erro); a tela mostra `errors.testFailed`. */
  const test = useCallback(async (input: TestProxyInput): Promise<TestProxyResult | null> => {
    try {
      return await adminProxyService.test(input);
    } catch {
      return null;
    }
  }, []);

  return {
    view,
    loading,
    loadError,
    loadUnavailable,
    saving,
    serverFieldError,
    notice,
    save,
    test,
    reload: load,
    clearServerFieldError: () => setServerFieldError(null),
    clearNotice: () => setNotice(null),
  };
}
