import { useCallback, useRef, useState } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { ToastMessage } from '@/features/warmerAdmin/components/Toast';
import { useWarmerResource } from '@/features/warmerAdmin/hooks/useWarmerResource';
import { saverAdminService } from '@/services/saverAdmin.service';
import { asSaverApiError, saverAdminErrorMessage } from '../adminErrors';
import type { SaverEngineSettings } from '../adminTypes';
import { fieldOf, type SaverSettingsDraft, type SaverSettingsErrors } from '../settingsRules';
import { saverSettingsStrings as s } from '../strings/settings';

export const SAVER_SETTINGS_DRAFT_KEY = 'saverAdmin.settings.draft';

/**
 * Configurações do motor do Saver: leitura, rascunho salvo na aba e gravação com `expectedUpdatedAt`. 409 relê e
 * descarta o rascunho; 400 marca o campo de `meta.field`.
 */
export function useSaverEngineSettings() {
  const { data: view, setData: setView, reload, unavailable, error } = useWarmerResource('settings', saverAdminService.getSettings, 0, saverAdminErrorMessage);
  const [draft, setDraft, clearDraft] = usePersistedState<SaverSettingsDraft | null>(SAVER_SETTINGS_DRAFT_KEY, null, { version: 1 });
  const [serverErrors, setServerErrors] = useState<SaverSettingsErrors>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<ToastMessage | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  /** Estado do formulário: o rascunho, ou o que está gravado. */
  const form: SaverSettingsDraft | null = draft ?? (view && { base: view.updatedAt, values: view.settings, typed: {} });

  /** `field` = campo mexido: some a recusa do servidor sobre ele. */
  const edit = useCallback((change: (form: SaverSettingsDraft) => SaverSettingsDraft, field?: string) => {
    const current = viewRef.current;
    if (!current) return;
    setDraft((prev) => change(prev ?? { base: current.updatedAt, values: current.settings, typed: {} }));
    setServerErrors((prev) => (field ? Object.fromEntries(Object.entries(prev).filter(([path]) => path !== field)) : {}));
  }, [setDraft]);

  const discard = useCallback(() => {
    clearDraft();
    setServerErrors({});
  }, [clearDraft]);

  const save = useCallback(async (settings: SaverEngineSettings, base: string | null) => {
    setSaving(true);
    try {
      setView(await saverAdminService.updateSettings({ settings, expectedUpdatedAt: base }));
      discard();
      setNotice({ severity: 'success', text: s.saved });
    } catch (err) {
      const { status, code, field } = asSaverApiError(err);
      if (status === 409 || code === 'SAVER_SETTINGS_CONFLICT') {
        discard();
        await reload();
        setNotice({ severity: 'warning', text: s.errors.conflict });
      } else if (status === 400) {
        if (typeof field === 'string' && field !== 'settings') setServerErrors({ [fieldOf(field)]: s.errors.rejected });
        setNotice({ severity: 'error', text: s.errors.invalid });
      } else {
        setNotice({ severity: 'error', text: s.errors.saveFailed });
      }
    } finally {
      setSaving(false);
    }
  }, [discard, reload, setView]);

  return {
    view, form, unavailable, error, reload, edit, discard, save, saving, serverErrors, notice,
    dirty: draft !== null,
    clearNotice: () => setNotice(null),
  };
}
