import { useCallback, useRef, useState } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import type { ToastMessage } from '../components/Toast';
import { asApiError } from '../errors';
import { fieldOf, writePath, type SettingsDraft, type SettingsErrors } from '../settingsRules';
import { warmerSettingsStrings as s } from '../strings/settings';
import type { WarmerEngineSettings } from '../types';
import { useWarmerResource } from './useWarmerResource';

export const SETTINGS_DRAFT_KEY = 'warmerAdmin.settings.draft';

/**
 * Configurações do motor: leitura, rascunho salvo na aba e gravação com `expectedUpdatedAt`. 409 relê e descarta o
 * rascunho; 400 marca o campo de `meta.field`.
 */
export function useEngineSettings() {
  const { data: view, setData: setView, reload, unavailable, error } = useWarmerResource('settings', adminWarmerService.getSettings);
  const [draft, setDraft, clearDraft] = usePersistedState<SettingsDraft | null>(SETTINGS_DRAFT_KEY, null, { version: 1 });
  const [serverErrors, setServerErrors] = useState<SettingsErrors>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<ToastMessage | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  /** Estado do formulário: o rascunho, ou o que está gravado. */
  const form: SettingsDraft | null = draft ?? (view && { base: view.updatedAt, values: view.settings, typed: {} });

  /** `field` = campo mexido: some a recusa do servidor sobre ele. */
  const edit = useCallback((change: (form: SettingsDraft) => SettingsDraft, field?: string) => {
    const current = viewRef.current;
    if (!current) return;
    setDraft((prev) => change(prev ?? { base: current.updatedAt, values: current.settings, typed: {} }));
    setServerErrors((prev) => (field ? Object.fromEntries(Object.entries(prev).filter(([path]) => path !== field)) : {}));
  }, [setDraft]);

  const set = useCallback(
    (path: string, value: unknown) => edit((prev) => ({ ...prev, values: writePath(prev.values, path, value) }), path),
    [edit],
  );

  const discard = useCallback(() => {
    clearDraft();
    setServerErrors({});
  }, [clearDraft]);

  const save = useCallback(async (settings: WarmerEngineSettings, base: string | null) => {
    setSaving(true);
    try {
      setView(await adminWarmerService.updateSettings({ settings, expectedUpdatedAt: base }));
      discard();
      setNotice({ severity: 'success', text: s.saved });
    } catch (err) {
      const { status, code, field } = asApiError(err);
      if (status === 409 || code === 'WARMER_SETTINGS_CONFLICT') {
        discard();
        await reload();
        setNotice({ severity: 'warning', text: s.errors.conflict });
      } else if (status === 400) {
        if (typeof field === 'string') setServerErrors({ [fieldOf(field)]: s.errors.rejected });
        setNotice({ severity: 'error', text: s.errors.invalid });
      } else {
        setNotice({ severity: 'error', text: s.errors.saveFailed });
      }
    } finally {
      setSaving(false);
    }
  }, [discard, reload, setView]);

  return {
    view, form, unavailable, error, reload, edit, set, discard, save, saving, serverErrors, notice,
    dirty: draft !== null,
    clearNotice: () => setNotice(null),
  };
}
