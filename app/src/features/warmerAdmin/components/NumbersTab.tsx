import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Stack } from '@mui/material';
import { Flame, SearchX } from 'lucide-react';
import { AppIcon, ConfirmDialog } from '@/components';
import { useBlur } from '@/features/privacy';
import { formatInternationalPhone } from '@/features/sessions/utils';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { asApiError, warmerErrorMessage } from '../errors';
import { useCursorList } from '../hooks/useCursorList';
import { WARMER_NUMBER_PARAM } from '../paths';
import { warmerNumbersStrings } from '../strings/numbers';
import { warmerSharedStrings } from '../strings/shared';
import type { WarmerAdminNumber, WarmerNumberAction } from '../types';
import { CursorListFrame } from './CursorListFrame';
import { ExtraNumbersDialog } from './ExtraNumbersDialog';
import { NumberDrawer } from './NumberDrawer';
import { EMPTY_NUMBER_FILTERS, NumbersFilters, type NumbersFilterState } from './NumbersFilters';
import { NumbersTable } from './NumbersTable';
import { RestrictionsSection } from './RestrictionsSection';
import { Toast, type ToastMessage } from './Toast';

const s = warmerNumbersStrings;

/** Números de todas as contas, com ações, detalhe (id na URL) e os eventos do detector de restrição. */
export default function NumbersTab() {
  const [filters, setFilters] = usePersistedState<NumbersFilterState>('warmerAdmin.numbers.filters', EMPTY_NUMBER_FILTERS);
  const [params, setParams] = useSearchParams();
  const openId = params.get(WARMER_NUMBER_PARAM);
  const [pending, setPending] = useState<{ number: WarmerAdminNumber; action: WarmerNumberAction } | null>(null);
  const [extrasFor, setExtrasFor] = useState<{ id: string; name: string } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [version, setVersion] = useState(0);
  const blurPhone = useBlur('warmerAdmin.phone');

  const { tenantName: _label, ...query } = filters;
  const list = useCursorList<WarmerAdminNumber>(JSON.stringify(query), (cursor) => adminWarmerService.listNumbers(query, cursor));
  const changeFilters = useCallback((patch: Partial<NumbersFilterState>) => setFilters((prev) => ({ ...prev, ...patch })), [setFilters]);

  const openNumber = (id: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (id) next.set(WARMER_NUMBER_PARAM, id);
    else next.delete(WARMER_NUMBER_PARAM);
    return next;
  });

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
  const onAction = (number: WarmerAdminNumber, action: WarmerNumberAction) => setPending({ number, action });
  const onExtras = (number: WarmerAdminNumber) => setExtrasFor({ id: number.tenantId, name: number.tenantName });
  const copy = pending && {
    ...s.actions[pending.action],
    ...(pending.action === 'PAUSE' && pending.number.status === 'PAUSED' ? s.pauseLocked : {}),
  };

  return (
    <Stack gap={3} sx={{ minWidth: 0 }}>
      <Stack gap={2} sx={{ minWidth: 0 }}>
        <NumbersFilters value={filters} onChange={changeFilters} />
        <CursorListFrame
          list={list}
          empty={filtered
            ? {
              title: s.empty.filteredTitle,
              icon: <AppIcon icon={SearchX} size="lg" />,
              action: <Button sx={{ mt: 1 }} onClick={() => changeFilters(EMPTY_NUMBER_FILTERS)}>{warmerSharedStrings.clearFilters}</Button>,
            }
            : { title: s.empty.title, description: s.empty.description, icon: <AppIcon icon={Flame} size="lg" /> }}
        >
          <NumbersTable
            items={list.items}
            onOpen={(n) => openNumber(n.id)}
            onAction={onAction}
            onExtras={onExtras}
            onOnlyTenant={(n) => changeFilters({ tenantId: n.tenantId, tenantName: n.tenantName })}
          />
        </CursorListFrame>
      </Stack>

      <RestrictionsSection version={version} onOpenNumber={openNumber} />

      <NumberDrawer numberId={openId} version={version} onClose={() => openNumber(null)} onAction={onAction} onExtras={onExtras} />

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
      {extrasFor && (
        <ExtraNumbersDialog
          tenant={extrasFor}
          onClose={() => setExtrasFor(null)}
          onSaved={() => {
            setExtrasFor(null);
            setToast({ severity: 'success', text: s.extras.saved });
          }}
        />
      )}
      <Toast message={toast} onClose={() => setToast(null)} />
    </Stack>
  );
}
