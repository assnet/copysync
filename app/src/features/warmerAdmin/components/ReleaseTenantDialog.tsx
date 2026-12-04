import { useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, TextField, ToggleButton,
  ToggleButtonGroup, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { ConfirmDialog } from '@/components';
import { useTenant } from '@/contexts/TenantContext';
import { Blurred, useBlur } from '@/features/privacy';
import { WARMER_PLAN_CATALOG } from '@/features/warmer/plans/catalog';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { warmerErrorMessage } from '../errors';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { parseExtras, planByNumbers, type WarmerPlanSlug } from '../releaseRules';
import { warmerAdminStrings } from '../strings';
import { warmerReleaseStrings as s } from '../strings/release';
import { warmerSharedStrings } from '../strings/shared';
import { formatCount } from '../tabFormat';
import type { WarmerTenantExtraNumbers } from '../types';

interface TenantOption {
  id: string;
  /** `null` = escolhida pelo id, sem nome conhecido. */
  name: string | null;
}

const optionLabel = ({ id, name }: TenantOption) => name ?? s.byId(id);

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
  const current = planByNumbers(view.planNumbers);
  const [plan, setPlan] = useState<WarmerPlanSlug | null>(current?.planSlug ?? null);
  const [extrasText, setExtrasText] = useState(String(view.extraNumbers));
  const [saving, setSaving] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const extras = parseExtras(extrasText);
  const planNumbers = WARMER_PLAN_CATALOG.find((p) => p.planSlug === plan)?.numbers ?? view.planNumbers;
  const total = extras === null ? null : planNumbers + extras;
  const planChanged = plan !== null && (!view.productActive || plan !== current?.planSlug);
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
              onChange={(_, next: WarmerPlanSlug | null) => next && setPlan(next)}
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
            onChange={(e) => setExtrasText(e.target.value)}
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
        <Button onClick={onClose} disabled={saving}>{warmerSharedStrings.cancel}</Button>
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
  const { data, loading, error, notFound, reload } = useWarmerResource(tenantId, () => adminWarmerService.getExtraNumbers(tenantId!));

  const options: TenantOption[] = tenants.map(({ id, name }) => ({ id, name }));
  const selected = tenantId === null
    ? null
    : options.find((t) => t.id === tenantId) ?? { id: tenantId, name: tenantName ?? null };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth fullScreen={fullScreen} aria-labelledby="warmer-release-title">
      <DialogTitle id="warmer-release-title" sx={{ fontWeight: 700, pb: 0.5 }}>{s.title}</DialogTitle>
      <Box sx={{ px: 3, pb: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{s.intro}</Typography>
        <Autocomplete<TenantOption, false, false, true>
          freeSolo
          options={options}
          value={selected}
          onChange={(_, next) => onSelect(typeof next === 'string' ? next.trim() || null : next?.id ?? null)}
          getOptionLabel={(option) => (typeof option === 'string' ? option : optionLabel(option))}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderOption={({ key: _key, ...props }, option) => (
            <li key={option.id} {...props}><Blurred when={blurTenant} inline>{optionLabel(option)}</Blurred></li>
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
