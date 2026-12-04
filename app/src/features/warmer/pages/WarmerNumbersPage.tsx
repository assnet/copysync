import { useRef, useState } from 'react';
import { Alert, Box, Button, Skeleton, Snackbar, Stack, Tooltip } from '@mui/material';
import { Flame, Lock, Plus } from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { AppIcon, ConfirmDialog, EmptyState, PageHeader, ServiceUpdatingState } from '@/components';
import { useTenant } from '@/contexts/TenantContext';
import { useBlur } from '@/features/privacy';
import { WARMER_PLANS_PATH } from '@/features/products';
import { sessionService } from '@/services/session.service';
import { warmerService } from '@/services/warmer.service';
import { DedicatedSessionDialog } from '../components/DedicatedSessionDialog';
import { NumberRow, type RowAction } from '../components/NumberRow';
import { SlotsSummary } from '../components/SlotsSummary';
import { TermDialog } from '../components/TermDialog';
import { describeWarmerError, type WarmerError } from '../errors';
import { useConnectFlow } from '../hooks/useConnectFlow';
import { useWarmerOverview } from '../hooks/useWarmerOverview';
import { enablingNeedsSlot, isWarmingOn, slotsFull } from '../rules';
import { warmerStrings as s } from '../strings';
import type { WarmerSessionItem } from '../types';

const c = s.confirm;

type ConfirmAction = Extract<RowAction, 'resume' | 'useCurrentPhone' | 'remove' | 'deleteSession'>;
type Toast = { message: string; severity: 'success' | 'error' };
/** O que continua depois do aceite do termo. */
type AfterTerm = { enable: WarmerSessionItem } | 'dedicated';

const CONFIRM: Record<ConfirmAction, { title: string; body: (who: string) => string; label: string; color: 'primary' | 'error' }> = {
  resume: { title: c.resumeTitle, body: c.resumeBody, label: c.resumeAction, color: 'primary' },
  useCurrentPhone: { title: c.phoneTitle, body: () => c.phoneBody, label: c.phoneAction, color: 'primary' },
  remove: { title: c.removeTitle, body: c.removeBody, label: c.removeAction, color: 'error' },
  deleteSession: { title: c.deleteTitle, body: c.deleteBody, label: c.deleteAction, color: 'error' },
};

/** Abre a conexão conforme o status; sessão já à espera do código só precisa do diálogo. */
async function startConnection({ sessionId, sessionStatus }: WarmerSessionItem): Promise<void> {
  if (sessionStatus === 'PENDING') await sessionService.connect(sessionId);
  else if (sessionStatus === 'DISCONNECTED' || sessionStatus === 'FAILED' || sessionStatus === 'LOGGED_OUT') {
    await sessionService.reconnect(sessionId);
  }
}

/** Trocar de conta recomeça a tela: nada da anterior (lista, diálogo, rascunho) sobra. */
export function WarmerNumbersPage() {
  const { activeTenantId } = useTenant();
  return <WarmerNumbers key={activeTenantId ?? ''} tenantId={activeTenantId} />;
}

function WarmerNumbers({ tenantId }: { tenantId: string | null }) {
  const navigate = useNavigate();
  const blurName = useBlur('warmer.sessionName');
  const { data, error, reload, applyItem } = useWarmerOverview();
  const { flow, patch, openCreate, openConnect, clear } = useConnectFlow(tenantId);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [confirm, setConfirm] = useState<{ action: ConfirmAction; item: WarmerSessionItem } | null>(null);
  const [afterTerm, setAfterTerm] = useState<AfterTerm | null>(null);
  const [term, setTerm] = useState<{ busy: boolean; error: string | null; version: string | null }>({ busy: false, error: null, version: null });
  const [limitHit, setLimitHit] = useState<number | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  // Fica na tela durante a saída: sem filho, o Snackbar mostraria uma barra vazia.
  const [shownToast, setShownToast] = useState<Toast | null>(null);
  if (toast && toast !== shownToast) setShownToast(toast);

  const success = (message: string) => setToast({ message, severity: 'success' });
  const openTerm = (next: AfterTerm, version: string | null = null) => {
    setTerm({ busy: false, error: null, version });
    setAfterTerm(next);
  };

  function handleError(err: WarmerError, next: AfterTerm | null) {
    if (err.kind === 'limitReached') setLimitHit(err.limit ?? 0);
    else if (err.kind === 'termRequired' && next) openTerm(next, err.termVersion ?? null);
    else setToast({ message: err.message, severity: 'error' });
  }

  /** Uma ação por vez. Sem desabilitar o controle: desabilitar derrubaria o foco do teclado. */
  async function run(item: WarmerSessionItem, work: () => Promise<WarmerSessionItem | void>, done: string | null) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(item.sessionId);
    try {
      const updated = await work();
      if (updated) applyItem(updated);
      if (done) success(done);
    } catch (err) {
      handleError(describeWarmerError(err), { enable: item });
    } finally {
      // Relê mesmo na falha: a lista pode estar velha, e as vagas mudam junto.
      await reload();
      busyRef.current = false;
      setBusyId(null);
    }
  }

  const enable = (item: WarmerSessionItem) => run(item, () => warmerService.enable(item.sessionId), s.toast.enabled);

  function toggle(item: WarmerSessionItem) {
    if (!data) return;
    const { number } = item;
    if (number) {
      const active = !isWarmingOn(number);
      void run(item, () => warmerService.setActive(number.id, active), active ? s.toast.resumed : s.toast.paused);
    } else if (enablingNeedsSlot(item) && slotsFull(data.slots)) {
      setLimitHit(data.slots.limit);
    } else if (!data.term.accepted) {
      openTerm({ enable: item });
    } else {
      void enable(item);
    }
  }

  function startDedicated() {
    if (!data) return;
    if (slotsFull(data.slots)) setLimitHit(data.slots.limit);
    else if (!data.term.accepted) openTerm('dedicated');
    else openCreate();
  }

  async function acceptTerm() {
    const next = afterTerm;
    if (!next) return;
    setTerm((cur) => ({ ...cur, busy: true, error: null }));
    try {
      await warmerService.acceptTerm(s.term.version);
    } catch (err) {
      const e = describeWarmerError(err);
      setTerm((cur) => ({ busy: false, error: e.kind === 'termRequired' ? null : e.message, version: e.termVersion ?? cur.version }));
      return;
    }
    setAfterTerm(null);
    if (next === 'dedicated') {
      openCreate();
      void reload();
    } else {
      void enable(next.enable);
    }
  }

  function handleAction(action: RowAction, item: WarmerSessionItem) {
    if (busyRef.current) return;
    if (action === 'toggle') toggle(item);
    else if (action === 'connect') {
      void run(item, async () => {
        await startConnection(item);
        openConnect(item.sessionId);
      }, null);
    } else setConfirm({ action, item });
  }

  function confirmAction() {
    if (!confirm) return;
    const { action, item } = confirm;
    const numberId = item.number?.id;
    setConfirm(null);
    if (action === 'deleteSession') void run(item, () => sessionService.delete(item.sessionId), s.toast.deleted);
    else if (!numberId) return;
    else if (action === 'remove') void run(item, () => warmerService.remove(numberId), s.toast.removed);
    else if (action === 'resume') void run(item, () => warmerService.resumeAfterRestriction(numberId), s.toast.resumed);
    else {
      void run(item, async () => {
        await warmerService.remove(numberId);
        return warmerService.enable(item.sessionId);
      }, s.toast.enabled);
    }
  }

  const dedicatedButton = (
    <Tooltip title={s.page.connectDedicatedTooltip} describeChild>
      <Button variant="contained" startIcon={<AppIcon icon={Plus} />} onClick={startDedicated} sx={{ minHeight: 44 }}>
        {s.page.connectDedicated}
      </Button>
    </Tooltip>
  );

  function renderContent() {
    if (!data) {
      if (error?.kind === 'serviceUnavailable') return <ServiceUpdatingState onRetry={reload} />;
      if (error) {
        return (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{s.page.retry}</Button>}>
            {error.message}
          </Alert>
        );
      }
      return (
        <Stack spacing={2} role="status" aria-label={s.page.loading}>
          <Skeleton variant="rounded" height={88} />
          <Skeleton variant="rounded" height={112} />
          <Skeleton variant="rounded" height={112} />
        </Stack>
      );
    }
    return (
      <Stack spacing={2}>
        {error && <Alert severity="info" variant="outlined">{s.page.staleData}</Alert>}
        {!data.canManage && <Alert severity="info" icon={<AppIcon icon={Lock} size="md" />}>{s.page.readOnly}</Alert>}
        <SlotsSummary slots={data.slots} />
        {data.sessions.length === 0 ? (
          <EmptyState
            icon={<AppIcon icon={Flame} size="lg" />}
            title={s.empty.title}
            description={data.canManage ? s.empty.description : s.empty.readOnlyDescription}
            action={data.canManage && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                {dedicatedButton}
                <Button component={RouterLink} to="/settings/sessions" sx={{ minHeight: 44 }}>{s.empty.sessions}</Button>
              </Stack>
            )}
            sx={{ py: 6, px: 2 }}
          />
        ) : (
          <Box
            component="ul"
            aria-label={s.page.listLabel}
            sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}
          >
            {data.sessions.map((item) => (
              <NumberRow key={item.sessionId} item={item} canManage={data.canManage} busy={busyId === item.sessionId} onAction={handleAction} />
            ))}
          </Box>
        )}
      </Stack>
    );
  }

  const confirmCopy = confirm && CONFIRM[confirm.action];
  const who = confirm && !blurName ? c.quoted(confirm.item.name) : c.thisNumber;
  const termVersion = term.version ?? data?.term.version ?? s.term.version;

  return (
    // Espaço no fim: o botão flutuante de suporte não cobre as ações da última linha.
    <Box sx={{ pb: 10 }}>
      <PageHeader
        title={s.page.title}
        subtitle={s.page.subtitle}
        action={data?.canManage && data.sessions.length > 0 ? dedicatedButton : undefined}
      />
      {renderContent()}

      <DedicatedSessionDialog
        flow={flow}
        patch={patch}
        onClose={() => { clear(); void reload(); }}
        onChanged={() => void reload()}
        onReconnected={() => { clear(); success(s.toast.connected); }}
        onRefused={(err) => {
          if (err.kind === 'limitReached' || err.kind === 'termRequired') handleError(err, 'dedicated');
        }}
      />

      <TermDialog
        open={afterTerm !== null}
        stale={termVersion !== s.term.version}
        busy={term.busy}
        error={term.error}
        onAccept={() => void acceptTerm()}
        onClose={() => setAfterTerm(null)}
      />

      {confirm && confirmCopy && (
        <ConfirmDialog
          open
          title={confirmCopy.title}
          description={confirmCopy.body(who)}
          confirmLabel={confirmCopy.label}
          confirmColor={confirmCopy.color}
          cancelLabel={c.cancel}
          onConfirm={confirmAction}
          onClose={() => setConfirm(null)}
        />
      )}

      {limitHit !== null && (
        <ConfirmDialog
          open
          title={c.limitTitle}
          description={limitHit === 0 ? c.limitNoneBody : c.limitBody(limitHit)}
          confirmLabel={c.limitAction}
          cancelLabel={c.cancel}
          onConfirm={() => { clear(); navigate(WARMER_PLANS_PATH); }}
          onClose={() => setLimitHit(null)}
        />
      )}

      <Snackbar
        open={toast !== null}
        autoHideDuration={6000}
        onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {shownToast ? <Alert severity={shownToast.severity} variant="filled" onClose={() => setToast(null)}>{shownToast.message}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
