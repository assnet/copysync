import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Stack } from '@mui/material';
import { Building2, SearchX } from 'lucide-react';
import { AppIcon } from '@/components';
import { useTenant } from '@/contexts/TenantContext';
import { CursorListFrame } from '@/features/warmerAdmin/components/CursorListFrame';
import { Toast, type ToastMessage } from '@/features/warmerAdmin/components/Toast';
import { useCursorList } from '@/features/warmerAdmin/hooks/useCursorList';
import { usePersistedState } from '@/hooks/usePersistedState';
import { saverAdminService } from '@/services/saverAdmin.service';
import { SAVER_CURSOR_ERRORS } from '../adminErrors';
import type { SaverAccountFilters, SaverAdminAccountRow } from '../adminTypes';
import { SAVER_RELEASE_ACTIVE, SAVER_RELEASE_PARAM } from '../paths';
import { saverAreaStrings } from '../strings/area';
import { saverAccountsStrings as s } from '../strings/accounts';
import { AccountsFilters, EMPTY_ACCOUNT_FILTERS, readAccountFilters } from './AccountsFilters';
import { AccountsTable } from './AccountsTable';
import { ReleaseAccountDialog } from './ReleaseAccountDialog';

const FILTERS_PERSIST = { version: 1, deserialize: readAccountFilters };

/** Contas com o Saver: plano, origem da liberação e uso × limite; "Liberar conta" abre pelo id na URL. */
export default function AccountsTab() {
  const [filters, setFilters] = usePersistedState<SaverAccountFilters>('saverAdmin.accounts.filters', EMPTY_ACCOUNT_FILTERS, FILTERS_PERSIST);
  const [params, setParams] = useSearchParams();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const { activeTenantId, loadTenants } = useTenant();

  const list = useCursorList<SaverAdminAccountRow>(
    JSON.stringify(filters),
    (cursor) => saverAdminService.listAccounts(filters, cursor),
    SAVER_CURSOR_ERRORS,
  );
  const changeFilters = useCallback((patch: Partial<SaverAccountFilters>) => setFilters((prev) => ({ ...prev, ...patch })), [setFilters]);

  // Vazio = aberto sem conta escolhida; ausente = fechado.
  const releaseParam = params.get(SAVER_RELEASE_PARAM);
  const releaseId = (releaseParam === SAVER_RELEASE_ACTIVE ? activeTenantId : releaseParam) || null;
  const openRelease = (tenantId: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (tenantId === null) next.delete(SAVER_RELEASE_PARAM);
    else next.set(SAVER_RELEASE_PARAM, tenantId);
    return next;
  });

  const releaseButton = (
    <Button
      variant="contained"
      startIcon={<AppIcon icon={Building2} size="sm" />}
      onClick={() => openRelease(SAVER_RELEASE_ACTIVE)}
      sx={{ minHeight: 44 }}
    >
      {s.release.open}
    </Button>
  );

  const filtered = Object.values(filters).some(Boolean);
  /** Sem conta nenhuma quem traz o botão é o estado vazio; até a lista responder ele não aparece, para não mudar de lugar. */
  const releaseOnTop = list.items.length > 0 || filtered || list.error !== null;

  return (
    <Stack gap={2} sx={{ minWidth: 0 }}>
      {releaseOnTop && <Box sx={{ display: 'flex', justifyContent: { sm: 'flex-end' }, '& > *': { flex: { xs: 1, sm: 'none' } } }}>{releaseButton}</Box>}
      <AccountsFilters value={filters} onChange={changeFilters} />
      <CursorListFrame
        list={list}
        empty={filtered
          ? {
            title: s.empty.filteredTitle,
            icon: <AppIcon icon={SearchX} size="lg" />,
            action: <Button sx={{ mt: 1 }} onClick={() => changeFilters(EMPTY_ACCOUNT_FILTERS)}>{saverAreaStrings.common.clearFilters}</Button>,
          }
          : { title: s.empty.title, description: s.empty.description, icon: <AppIcon icon={Building2} size="lg" />, action: releaseButton }}
      >
        <AccountsTable items={list.items} onManage={(account) => openRelease(account.tenantId)} />
      </CursorListFrame>

      {releaseParam !== null && (
        <ReleaseAccountDialog
          tenantId={releaseId}
          tenantName={list.items.find((a) => a.tenantId === releaseId)?.name}
          onSelect={(id) => openRelease(id ?? '')}
          onClose={() => openRelease(null)}
          onDone={(text) => {
            openRelease(null);
            setToast({ severity: 'success', text });
            void list.reload();
            // O menu de produtos lê o acesso da lista de contas.
            void loadTenants().catch(() => undefined);
          }}
        />
      )}
      <Toast message={toast} onClose={() => setToast(null)} />
    </Stack>
  );
}
