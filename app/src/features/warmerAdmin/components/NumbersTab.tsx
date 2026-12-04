import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Stack } from '@mui/material';
import { Building2, Flame, SearchX } from 'lucide-react';
import { AppIcon, ConfirmDialog } from '@/components';
import { useTenant } from '@/contexts/TenantContext';
import { useBlur } from '@/features/privacy';
import { formatInternationalPhone } from '@/features/sessions/utils';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { asApiError, warmerErrorMessage } from '../errors';
import { useCursorList } from '../hooks/useCursorList';
import { WARMER_NUMBER_PARAM, WARMER_RELEASE_ACTIVE, WARMER_RELEASE_PARAM } from '../paths';
import { warmerNumbersStrings } from '../strings/numbers';
import { warmerReleaseStrings } from '../strings/release';
import { warmerSharedStrings } from '../strings/shared';
import type { WarmerAdminNumber, WarmerNumberAction } from '../types';
import { CursorListFrame } from './CursorListFrame';
import { NumberDrawer } from './NumberDrawer';
import { EMPTY_NUMBER_FILTERS, NumbersFilters, type NumbersFilterState } from './NumbersFilters';
import { NumbersTable } from './NumbersTable';
import { ReleaseTenantDialog } from './ReleaseTenantDialog';
import { RestrictionsSection } from './RestrictionsSection';
import { Toast, type ToastMessage } from './Toast';

const s = warmerNumbersStrings;

/** Números de todas as contas, com ações, detalhe (id na URL) e os eventos do detector de restrição. */
export default function NumbersTab() {
  const [filters, setFilters] = usePersistedState<NumbersFilterState>('warmerAdmin.numbers.filters', EMPTY_NUMBER_FILTERS);
  const [params, setParams] = useSearchParams();
  const openId = params.get(WARMER_NUMBER_PARAM);
  const [pending, setPending] = useState<{ number: WarmerAdminNumber; action: WarmerNumberAction } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [version, setVersion] = useState(0);
  const blurPhone = useBlur('warmerAdmin.phone');
  const { activeTenantId, loadTenants } = useTenant();

  const { tenantName: _label, ...query } = filters;
  const list = useCursorList<WarmerAdminNumber>(JSON.stringify(query), (cursor) => adminWarmerService.listNumbers(query, cursor));
  const changeFilters = useCallback((patch: Partial<NumbersFilterState>) => setFilters((prev) => ({ ...prev, ...patch })), [setFilters]);

  const setParam = (name: string, value: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value === null) next.delete(name);
    else next.set(name, value);
    return next;
  });
  const openNumber = (id: string | null) => setParam(WARMER_NUMBER_PARAM, id);

  // Vazio = aberto sem conta escolhida; ausente = fechado.
  const releaseParam = params.get(WARMER_RELEASE_PARAM);
  const releaseId = (releaseParam === WARMER_RELEASE_ACTIVE ? activeTenantId : releaseParam) || null;
  const openRelease = (tenantId: string | null) => setParam(WARMER_RELEASE_PARAM, tenantId);
  const onRelease = (number: WarmerAdminNumber) => openRelease(number.tenantId);
  const releaseButton = (
    <Button
      variant="contained"
      startIcon={<AppIcon icon={Building2} size="sm" />}
      onClick={() => openRelease(WARMER_RELEASE_ACTIVE)}
      sx={{ minHeight: 44 }}
    >
      {warmerReleaseStrings.open}
    </Button>
  );

  const run = async () => {
    if (!pending) return;
    const { number, action } = pending;
    setPending(null);
    try {
      list.replace(await adminWarmerService.runNumberAction(number.id, action));
      setToast({ severity: 'success', text: s.actions[action].done });
      setVersion((v) => v + 1);
    } catch (err) {
      setToast({ severity: 'error', text: warmerErrorMessage(err) });
      const { status } = asApiError(err);
      if (status !== 404 && status !== 409) return;
      // O estado mudou por fora (cliente, motor ou outro admin): mostra o atual, só na linha.
      setVersion((v) => v + 1);
      try {
        list.replace((await adminWarmerService.getNumber(number.id)).number);
      } catch {
        void list.reload();
      }
    }
  };

  const filtered = Object.values(query).some(Boolean);
  /** Sem número nenhum quem traz o botão é o estado vazio; até a lista responder ele não aparece, para não mudar de lugar. */
  const releaseOnTop = list.items.length > 0 || filtered || list.error !== null;
  const onAction = (number: WarmerAdminNumber, action: WarmerNumberAction) => setPending({ number, action });
  const copy = pending && {
    ...s.actions[pending.action],
    ...(pending.action === 'PAUSE' && pending.number.status === 'PAUSED' ? s.pauseLocked : {}),
  };

  return (
    <Stack gap={3} sx={{ minWidth: 0 }}>
      <Stack gap={2} sx={{ minWidth: 0 }}>
        {releaseOnTop && <Box sx={{ display: 'flex', justifyContent: { sm: 'flex-end' }, '& > *': { flex: { xs: 1, sm: 'none' } } }}>{releaseButton}</Box>}
        <NumbersFilters value={filters} onChange={changeFilters} />
        <CursorListFrame
          list={list}
          empty={filtered
            ? {
              title: s.empty.filteredTitle,
              icon: <AppIcon icon={SearchX} size="lg" />,
              action: <Button sx={{ mt: 1 }} onClick={() => changeFilters(EMPTY_NUMBER_FILTERS)}>{warmerSharedStrings.clearFilters}</Button>,
            }
            : { title: s.empty.title, description: s.empty.description, icon: <AppIcon icon={Flame} size="lg" />, action: releaseButton }}
        >
          <NumbersTable
            items={list.items}
            onOpen={(n) => openNumber(n.id)}
            onAction={onAction}
            onRelease={onRelease}
            onOnlyTenant={(n) => changeFilters({ tenantId: n.tenantId, tenantName: n.tenantName })}
          />
        </CursorListFrame>
      </Stack>

      <RestrictionsSection version={version} onOpenNumber={openNumber} />

      <NumberDrawer numberId={openId} version={version} onClose={() => openNumber(null)} onAction={onAction} onRelease={onRelease} />

      {pending && copy && (
        <ConfirmDialog
          open
          title={copy.title}
          description={`${blurPhone ? '' : `${formatInternationalPhone(pending.number.phone)}. `}${copy.description}`}
          confirmLabel={copy.confirm}
          cancelLabel={warmerSharedStrings.cancel}
          confirmColor={pending.action === 'REMOVE' ? 'error' : 'primary'}
          onConfirm={() => void run()}
          onClose={() => setPending(null)}
        />
      )}
      {releaseParam !== null && (
        <ReleaseTenantDialog
          tenantId={releaseId}
          tenantName={list.items.find((n) => n.tenantId === releaseId)?.tenantName}
          onSelect={(id) => openRelease(id ?? '')}
          onClose={() => openRelease(null)}
          onDone={(text) => {
            openRelease(null);
            setToast({ severity: 'success', text });
            setVersion((v) => v + 1);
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
