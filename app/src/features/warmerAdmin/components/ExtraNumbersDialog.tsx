import { useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, TextField, Typography,
} from '@mui/material';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { warmerErrorMessage } from '../errors';
import { formatCount } from '../tabFormat';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { warmerAdminStrings } from '../strings';
import { warmerNumbersStrings } from '../strings/numbers';
import { warmerSharedStrings } from '../strings/shared';
import { WarmerTenantName } from './WarmerPrivateText';

const s = warmerNumbersStrings.extras;
const MAX_EXTRA = 500;

interface Props {
  tenant: { id: string; name: string };
  onClose: () => void;
  onSaved: () => void;
}

/** Vagas além do plano de uma conta. Monte só quando aberto: o estado é de uma conta. */
export function ExtraNumbersDialog({ tenant, onClose, onSaved }: Props) {
  const { data, loading, error, reload } = useWarmerResource(tenant.id, () => adminWarmerService.getExtraNumbers(tenant.id));
  /** `null` = ainda não mexeu: mostra o gravado. */
  const [typed, setTyped] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const text = typed ?? String(data?.extraNumbers ?? '');
  const value = /^\d{1,3}$/.test(text.trim()) && Number(text) <= MAX_EXTRA ? Number(text) : null;
  const total = data && value !== null ? data.planNumbers + value : null;
  const unchanged = value === data?.extraNumbers;

  const save = async () => {
    if (value === null || unchanged) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminWarmerService.setExtraNumbers(tenant.id, value);
      onSaved();
    } catch (err) {
      setSaveError(warmerErrorMessage(err));
      setSaving(false);
    }
  };

  const line = (label: string, n: number | null) => (
    <Stack direction="row" justifyContent="space-between" gap={2}>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {n === null ? warmerSharedStrings.empty : formatCount(n)}
      </Typography>
    </Stack>
  );

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth aria-labelledby="warmer-extras-title">
      <DialogTitle id="warmer-extras-title" sx={{ fontWeight: 700, pb: 0.5 }}>{s.title}</DialogTitle>
      <DialogContent>
        <WarmerTenantName name={tenant.name} typographyProps={{ variant: 'subtitle2' }} />
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{s.intro}</Typography>
        {loading && !data && <Skeleton variant="rounded" height={140} role="status" aria-label={warmerAdminStrings.common.loading} />}
        {error && !data && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{warmerAdminStrings.common.retry}</Button>}>
            {error}
          </Alert>
        )}
        {data && (
          <Stack
            component="form"
            id="warmer-extras-form"
            gap={2}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {!data.productActive && <Alert severity="warning">{s.noProduct}</Alert>}
            <TextField
              label={s.field}
              value={text}
              onChange={(e) => setTyped(e.target.value)}
              error={value === null}
              helperText={value === null ? s.invalid : s.help}
              inputProps={{ inputMode: 'numeric' }}
              autoComplete="off"
              autoFocus
              fullWidth
              sx={{ mt: 0.5 }}
            />
            <Stack component="dl" gap={0.5} sx={{ m: 0 }}>
              {line(s.plan, data.planNumbers)}
              {line(s.total, total)}
              {line(s.used, data.slots.used)}
            </Stack>
            {data.productActive && total !== null && total < data.slots.used && (
              <Alert severity="warning">{s.below(data.slots.used, total)}</Alert>
            )}
            {saveError && <Alert severity="error" role="alert">{saveError}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>{warmerSharedStrings.cancel}</Button>
        <Button type="submit" form="warmer-extras-form" variant="contained" disabled={!data || saving || value === null || unchanged}>
          {saving ? s.saving : s.save}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
