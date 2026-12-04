import { useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, TextField, ToggleButton,
  ToggleButtonGroup, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { ConfirmDialog } from '@/components';
import { useTenant } from '@/contexts/TenantContext';
import { Blurred, useBlur } from '@/features/privacy';
import { WARMER_PLAN_CATALOG } from '@/features/warmer/plans/catalog';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { warmerErrorMessage } from '../errors';
import { useServerSearch } from '../hooks/useServerSearch';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { parseExtras, planBySlug, type WarmerPlanSlug } from '../releaseRules';
import { warmerAdminStrings } from '../strings';
import { warmerReleaseStrings as s } from '../strings/release';
import { warmerSharedStrings } from '../strings/shared';
import { formatCount } from '../tabFormat';
import type { WarmerTenantExtraNumbers, WarmerTenantMatch } from '../types';

/** Só o resultado da busca traz endereço, situação e plano. */
type TenantOption = Pick<WarmerTenantMatch, 'id' | 'name'> & Partial<WarmerTenantMatch>;

function optionDetail({ status, productActive, planSlug }: TenantOption): string | null {
  if (status === 'SUSPENDED' || status === 'CANCELLED') return s.accountStatus[status];
  if (productActive === undefined) return null;
  return productActive ? [s.active, planBySlug(planSlug ?? null)?.name].filter(Boolean).join(' · ') : s.inactive;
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
  view: WarmerTenantExtraNumbers;
  onDone: (message: string) => void;
  onReload: () => void;
  onClose: () => void;
}

/** Monte com `key` da conta: escolhas de uma nunca valem para outra. */
function ReleaseForm({ tenantId, view, onDone, onReload, onClose }: FormProps) {
  const current = planBySlug(view.planSlug);
  // Recarregar a página não perde a escolha; concluir ou cancelar limpa.
  const [draft, setDraft, clearDraft] = usePersistedState<{ plan?: WarmerPlanSlug; extras?: string }>(`warmerAdmin.release.${tenantId}`, {}, { version: 1 });
  const plan = planBySlug(draft.plan ?? null)?.planSlug ?? current?.planSlug ?? null;
  const extrasText = draft.extras ?? String(view.extraNumbers);
  const [saving, setSaving] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const extras = parseExtras(extrasText);
  const planChanged = plan !== null && (!view.productActive || plan !== current?.planSlug);
  // Sem trocar o plano valem as vagas gravadas: o super admin pode ter editado o limite dele.
  const planNumbers = planChanged ? planBySlug(plan)?.numbers ?? view.planNumbers : view.planNumbers;
  const total = extras === null ? null : planNumbers + extras;
  const changed = planChanged || extras !== view.extraNumbers;
  const canSave = !saving && extras !== null && changed && (view.productActive || plan !== null);

  const save = async () => {
    if (!canSave || extras === null) return;
    setSaving(true);
    setError(null);
    try {
      if (planChanged) await adminWarmerService.setTenantPlan(tenantId, { status: 'ACTIVE', planSlug: plan });
    } catch (err) {
      setError(warmerErrorMessage(err));
      setSaving(false);
      return;
    }
    try {
      await adminWarmerService.setExtraNumbers(tenantId, extras);
      clearDraft();
      onDone(view.productActive ? s.done.saved : s.done.released);
    } catch (err) {
      setError(planChanged ? s.extrasFailed : warmerErrorMessage(err));
      setSaving(false);
      if (planChanged) onReload();
    }
  };

  const suspend = async () => {
    setSuspending(false);
    setSaving(true);
    setError(null);
    try {
      await adminWarmerService.setTenantPlan(tenantId, { status: 'INACTIVE' });
      clearDraft();
      onDone(s.done.suspended);
    } catch (err) {
      setError(warmerErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <>
      <DialogContent sx={{ pt: 0 }}>
        <Stack
          component="form"
          id="warmer-release-form"
          gap={2.5}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {view.tenantStatus !== 'ACTIVE' && (
            <Alert severity="warning">{`${s.accountStatus[view.tenantStatus]}. ${s.accountBlocked}`}</Alert>
          )}
          <Stack component="dl" gap={0.5} sx={{ m: 0, p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Fact label={s.status} value={view.productActive ? s.active : s.inactive} />
            {view.productActive && <Fact label={s.currentPlan} value={current?.name ?? s.customPlan(view.planNumbers)} />}
            <Fact label={s.used} value={s.usedValue(view.slots.used, view.slots.limit)} />
            <Fact label={s.extras} value={formatCount(view.extraNumbers)} />
          </Stack>

          <Box>
            <Typography variant="subtitle2" component="p" id="warmer-release-plan" sx={{ mb: 0.75 }}>{s.plan}</Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              color="primary"
              value={plan}
              disabled={saving}
              onChange={(_, next: WarmerPlanSlug | null) => next && setDraft((prev) => ({ ...prev, plan: next }))}
              aria-labelledby="warmer-release-plan"
            >
              {WARMER_PLAN_CATALOG.map((p) => (
                <ToggleButton key={p.planSlug} value={p.planSlug} aria-label={s.planOption(p.name, p.numbers)} sx={{ flexDirection: 'column', minHeight: 56, lineHeight: 1.3 }}>
                  <strong>{p.name}</strong>
                  <Typography component="span" variant="caption" sx={{ textTransform: 'none' }}>{s.numbers(p.numbers)}</Typography>
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>{plan === null ? s.planMissing : s.manual}</Typography>
          </Box>

          <TextField
            label={s.extras}
            value={extrasText}
            onChange={(e) => setDraft((prev) => ({ ...prev, extras: e.target.value }))}
            error={extras === null}
            helperText={extras === null ? s.extrasInvalid : s.extrasHelp}
            inputProps={{ inputMode: 'numeric' }}
            autoComplete="off"
            disabled={saving}
            fullWidth
          />

          {total !== null && changed && plan !== null && (
            total < view.slots.used
              ? <Alert severity="warning">{s.below(view.slots.used, total)}</Alert>
              : <Typography variant="body2" role="status">{s.total(total)}</Typography>
          )}
          {error && <Alert severity="error" role="alert">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
        {view.productActive && (
          <Button color="error" onClick={() => setSuspending(true)} disabled={saving} sx={{ mr: 'auto' }}>{s.suspend}</Button>
        )}
        <Button onClick={() => { clearDraft(); onClose(); }} disabled={saving}>{warmerSharedStrings.cancel}</Button>
        <Button type="submit" form="warmer-release-form" variant="contained" disabled={!canSave}>
          {saving ? s.saving : view.productActive ? s.save : s.release}
        </Button>
      </DialogActions>
      <ConfirmDialog
        open={suspending}
        title={s.suspendTitle}
        description={s.suspendDescription}
        confirmLabel={s.suspend}
        cancelLabel={warmerSharedStrings.cancel}
        confirmColor="error"
        onConfirm={() => void suspend()}
        onClose={() => setSuspending(false)}
      />
    </>
  );
}

interface Props {
  /** Conta aberta (id na URL); `null` = nenhuma ainda. */
  tenantId: string | null;
  /** Nome vindo da lista de números, para conta que não é do super admin. */
  tenantName?: string;
  onSelect: (tenantId: string | null) => void;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Libera, troca o plano, dá números extras ou suspende o Aquecedor de uma conta. */
export function ReleaseTenantDialog({ tenantId, tenantName, onSelect, onDone, onClose }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const blurTenant = useBlur('warmerAdmin.tenantName');
  const { tenants } = useTenant();
  /** Nome da recém-escolhida, até os dados dela chegarem. */
  const [picked, setPicked] = useState<string | null>(null);
  const { data, loading, error, notFound, reload } = useWarmerResource(tenantId, () => adminWarmerService.getExtraNumbers(tenantId!));

  const [text, setText] = useState('');
  const search = useServerSearch(text, 2, adminWarmerService.searchTenants);

  const own: TenantOption[] = tenants.map(({ id, name }) => ({ id, name }));
  // Aberta pelo endereço da página, o nome só chega com os dados da conta.
  const selectedName = (data?.tenantId === tenantId ? data?.tenantName : null) ?? tenantName ?? own.find((t) => t.id === tenantId)?.name ?? picked ?? '';
  // Mesma referência entre renders: o Autocomplete desfaz o que se digita quando o objeto do valor muda.
  const selected = useMemo<TenantOption | null>(
    () => (tenantId === null ? null : { id: tenantId, name: selectedName }),
    [tenantId, selectedName],
  );
  const found = search.active ? search.items : text.trim() ? [] : own;
  // O Autocomplete exige a escolhida entre as opções; `filterOptions` a esconde quando não está no resultado.
  const options = selected && !found.some((t) => t.id === selected.id) ? [selected, ...found] : found;

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth fullScreen={fullScreen} aria-labelledby="warmer-release-title">
      <DialogTitle id="warmer-release-title" sx={{ fontWeight: 700, pb: 0.5 }}>{s.title}</DialogTitle>
      <Box sx={{ px: 3, pb: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{s.intro}</Typography>
        <Autocomplete<TenantOption>
          options={options}
          filterOptions={() => found}
          value={selected}
          onInputChange={(_, value, reason) => setText(reason === 'input' ? value : '')}
          onChange={(_, next) => {
            setPicked(next?.name ?? null);
            onSelect(next?.id ?? null);
          }}
          getOptionLabel={(option) => option.name}
          loading={search.loading}
          loadingText={s.searching}
          noOptionsText={search.failed ? s.searchFailed : search.active ? s.searchNone : s.tenantHelp}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderOption={({ key: _key, ...props }, option) => (
            <Box component="li" key={option.id} {...props}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap><Blurred when={blurTenant} inline>{option.name}</Blurred></Typography>
                {option.slug && (
                  <Typography variant="caption" component="p" color="text.secondary" noWrap>
                    <Blurred when={blurTenant} inline>{option.slug}</Blurred>{` · ${optionDetail(option)}`}
                  </Typography>
                )}
              </Box>
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label={s.tenant}
              error={notFound}
              helperText={notFound ? s.notFound : s.tenantHelp}
              sx={blurTenant ? { '& input': { filter: 'blur(6px)' } } : undefined}
            />
          )}
        />
      </Box>
      {data && tenantId ? (
        <ReleaseForm key={tenantId} tenantId={tenantId} view={data} onDone={onDone} onReload={() => void reload()} onClose={onClose} />
      ) : (
        <>
          <DialogContent sx={{ pt: 0 }}>
            {!tenantId && <Typography variant="body2" color="text.secondary">{s.tenantMissing}</Typography>}
            {tenantId && loading && <Skeleton variant="rounded" height={200} role="status" aria-label={warmerAdminStrings.common.loading} />}
            {tenantId && !loading && error && !notFound && (
              <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{warmerAdminStrings.common.retry}</Button>}>
                {error}
              </Alert>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>{warmerSharedStrings.cancel}</Button></DialogActions>
        </>
      )}
    </Dialog>
  );
}
