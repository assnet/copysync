import { useState } from 'react';
import { Alert, AlertTitle, Box, Button, DialogActions, DialogContent, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { ConfirmDialog } from '@/components';
import { useBlur } from '@/features/privacy';
import { ReleaseDialogShell, type ReleaseTenantOption } from '@/features/productRelease/ReleaseDialogShell';
import { SAVER_PLAN_CATALOG, saverPlanBySlug } from '@/features/saver/plans/catalog';
import { useWarmerResource } from '@/features/warmerAdmin/hooks/useWarmerResource';
import { formatDateTime } from '@/features/warmerAdmin/tabFormat';
import { usePersistedState } from '@/hooks/usePersistedState';
import { saverAdminService } from '@/services/saverAdmin.service';
import { saverAdminErrorMessage } from '../adminErrors';
import type { SaverAdminAccountDetail, SaverPlanLimits, SaverPlanSlug, SaverTenantMatch } from '../adminTypes';
import { n, saverAreaStrings as S } from '../strings/area';
import { saverAccountsStrings } from '../strings/accounts';

const s = saverAccountsStrings.release;
const u = saverAccountsStrings.usage;
const FORM_ID = 'saver-release-form';

function optionDetail({ status, productActive, planSlug }: ReleaseTenantOption<SaverTenantMatch>): string | null {
  if (status === 'SUSPENDED' || status === 'CANCELLED') return S.tenantStatuses[status];
  if (productActive === undefined) return null;
  return productActive ? [s.active, saverPlanBySlug(planSlug)?.name].filter(Boolean).join(' · ') : s.inactive;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" justifyContent="space-between" gap={2}>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
    </Stack>
  );
}

interface FormProps {
  tenantId: string;
  view: SaverAdminAccountDetail;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Monte com `key` da conta: escolhas de uma nunca valem para outra. */
function ReleaseForm({ tenantId, view, onDone, onClose }: FormProps) {
  const { product, usage } = view;
  const productActive = product?.status === 'ACTIVE';
  const current = saverPlanBySlug(product?.planSlug);
  // Recarregar a página não perde a escolha; concluir ou cancelar limpa.
  const [draft, setDraft, clearDraft] = usePersistedState<{ plan?: SaverPlanSlug }>(`saverAdmin.release.${tenantId}`, {}, { version: 1 });
  const chosen = saverPlanBySlug(draft.plan) ?? current ?? null;
  const [saving, setSaving] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const planChanged = chosen !== null && (!productActive || chosen.planSlug !== current?.planSlug);
  const canSave = !saving && planChanged;
  const paidByBilling = productActive && product?.source === 'BILLING';
  // Limites reais de cada plano (preset da API); o catálogo da vitrine só dá o nome.
  const limitsOf = (planSlug: string): SaverPlanLimits | undefined => view.planLimits?.find((p) => p.planSlug === planSlug);
  const chosenLimits = chosen ? limitsOf(chosen.planSlug) : undefined;
  const below = chosenLimits && planChanged
    ? (['groups', 'contacts'] as const).flatMap((key) => {
      const limit = chosenLimits[key];
      const used = usage[key].used;
      return limit !== null && used !== null && used > limit ? [s.below(s.belowLabels[key], used, limit)] : [];
    })
    : [];

  const run = async (input: Parameters<typeof saverAdminService.setTenantPlan>[1], done: string) => {
    setSaving(true);
    setError(null);
    try {
      await saverAdminService.setTenantPlan(tenantId, input);
      clearDraft();
      onDone(done);
    } catch (err) {
      setError(saverAdminErrorMessage(err));
      setSaving(false);
    }
  };

  const usageText = (key: 'groups' | 'contacts' | 'scansLast24h') => {
    const { used, limit } = usage[key];
    if (used === null) return view.contactsUnavailable ? u.unavailable : u.calculating;
    return productActive ? u.value(used, limit) : n(used);
  };

  return (
    <>
      <DialogContent sx={{ pt: 0 }}>
        <Stack
          component="form"
          id={FORM_ID}
          gap={2.5}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave && chosen) void run({ status: 'ACTIVE', planSlug: chosen.planSlug }, productActive ? s.done.saved : s.done.released);
          }}
        >
          {view.tenantStatus !== 'ACTIVE' && (
            <Alert severity="warning">{`${S.tenantStatuses[view.tenantStatus]}. ${s.accountBlocked}`}</Alert>
          )}
          <Stack component="dl" gap={0.5} sx={{ m: 0, p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Fact label={s.status} value={productActive ? s.active : s.inactive} />
            {product && <Fact label={s.currentPlan} value={current?.name ?? (product.planSlug ? S.planOther : S.planNone)} />}
            {product && <Fact label={s.source} value={S.sources[product.source].label} />}
            <Fact label={u.groups} value={usageText('groups')} />
            <Fact label={u.contacts} value={usageText('contacts')} />
            <Fact label={u.scans} value={usageText('scansLast24h')} />
            <Fact label={s.lastExtraction} value={formatDateTime(view.lastExtractionAt) ?? saverAccountsStrings.table.never} />
            {view.queue.pending > 0 && <Fact label={s.queue} value={n(view.queue.pending)} />}
          </Stack>

          <Box>
            <Typography variant="subtitle2" component="p" id="saver-release-plan" sx={{ mb: 0.75 }}>{s.plan}</Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              color="primary"
              value={chosen?.planSlug ?? null}
              disabled={saving}
              onChange={(_, next: SaverPlanSlug | null) => next && setDraft({ plan: next })}
              aria-labelledby="saver-release-plan"
            >
              {SAVER_PLAN_CATALOG.map((p) => {
                const limits = limitsOf(p.planSlug);
                return (
                  <ToggleButton
                    key={p.planSlug}
                    value={p.planSlug}
                    aria-label={limits ? s.planOption(p.name, s.groups(limits.groups), s.contacts(limits.contacts)) : p.name}
                    sx={{ flexDirection: 'column', minHeight: 64, lineHeight: 1.3, px: 0.5 }}
                  >
                    <strong>{p.name}</strong>
                    {limits && <Typography component="span" variant="caption" sx={{ textTransform: 'none' }}>{s.groups(limits.groups)}</Typography>}
                  </ToggleButton>
                );
              })}
            </ToggleButtonGroup>
            {chosen === null && <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>{s.planMissing}</Typography>}
          </Box>

          {paidByBilling ? (
            <Alert severity="error"><AlertTitle>{s.billingTitle}</AlertTitle>{s.billing}</Alert>
          ) : (
            <Alert severity="warning"><AlertTitle>{s.manualTitle}</AlertTitle>{s.manual}</Alert>
          )}
          {view.contactsUnavailable && <Alert severity="info">{u.unavailableHelp}</Alert>}
          {below.map((text) => <Alert key={text} severity="warning">{text}</Alert>)}
          {error && <Alert severity="error" role="alert">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
        {productActive && (
          <Button color="error" onClick={() => setSuspending(true)} disabled={saving} sx={{ mr: 'auto' }}>{s.suspend}</Button>
        )}
        <Button onClick={() => { clearDraft(); onClose(); }} disabled={saving}>{S.common.cancel}</Button>
        <Button type="submit" form={FORM_ID} variant="contained" disabled={!canSave}>
          {saving ? s.saving : productActive ? s.save : s.release}
        </Button>
      </DialogActions>
      <ConfirmDialog
        open={suspending}
        title={s.suspendTitle}
        description={paidByBilling ? s.suspendBillingDescription : s.suspendDescription}
        confirmLabel={s.suspend}
        cancelLabel={S.common.cancel}
        confirmColor="error"
        onConfirm={() => {
          setSuspending(false);
          void run({ status: 'INACTIVE' }, s.done.suspended);
        }}
        onClose={() => setSuspending(false)}
      />
    </>
  );
}

interface Props {
  /** Conta aberta (id na URL); `null` = nenhuma ainda. */
  tenantId: string | null;
  /** Nome vindo da lista de contas. */
  tenantName?: string;
  onSelect: (tenantId: string | null) => void;
  onDone: (message: string) => void;
  onClose: () => void;
}

const COPY = { ...s, loading: S.common.loading, retry: S.common.retry, cancel: S.common.cancel };

/** Libera, troca o plano ou suspende o Saver de uma conta. */
export function ReleaseAccountDialog({ tenantId, tenantName, onSelect, onDone, onClose }: Props) {
  const blurred = useBlur('saverAdmin.tenantNames');
  const resource = useWarmerResource(tenantId, () => saverAdminService.getAccount(tenantId!), 0, saverAdminErrorMessage);
  return (
    <ReleaseDialogShell
      idPrefix="saver-release"
      copy={COPY}
      blurred={blurred}
      tenantId={tenantId}
      tenantName={tenantName}
      resource={resource}
      nameOf={(data) => (data.tenantId === tenantId ? data.name : null)}
      search={saverAdminService.searchTenants}
      optionDetail={optionDetail}
      onSelect={onSelect}
      onClose={onClose}
    >
      {(data) => <ReleaseForm key={tenantId} tenantId={tenantId!} view={data} onDone={onDone} onClose={onClose} />}
    </ReleaseDialogShell>
  );
}
