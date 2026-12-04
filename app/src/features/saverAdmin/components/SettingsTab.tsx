import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Chip, FormControlLabel, FormHelperText, InputAdornment, Skeleton, Stack, Switch, TextField, Typography,
} from '@mui/material';
import { SlidersHorizontal } from 'lucide-react';
import { AppIcon, ConfirmDialog, RangeSlider, SectionCard, ServiceUpdatingState } from '@/components';
import { Toast } from '@/features/warmerAdmin/components/Toast';
import { formatDateTime } from '@/features/warmerAdmin/tabFormat';
import type { SaverSettingsNumberKey, SaverSettingsRanges } from '../adminTypes';
import { useSaverEngineSettings } from '../hooks/useSaverEngineSettings';
import { PLAN_ENTITLEMENTS_PATH } from '../paths';
import {
  diffSettings, formatGap, NUMBER_KEYS, NUMBER_UNITS, parseNumberText, plainValue, SCAN_GAP_USEFUL_MAX, setNumberText, validateDraft,
  type SaverSettingsDraft, type SaverSettingsErrors,
} from '../settingsRules';
import { saverAreaStrings } from '../strings/area';
import { saverSettingsStrings as s } from '../strings/settings';
import { SettingsConfirmDialog } from './SettingsConfirmDialog';

interface FieldProps {
  form: SaverSettingsDraft;
  errors: SaverSettingsErrors;
  ranges: SaverSettingsRanges;
  edit: (change: (form: SaverSettingsDraft) => SaverSettingsDraft, field?: string) => void;
}

function NumberSetting({ name, form, errors, ranges, edit }: FieldProps & { name: SaverSettingsNumberKey }) {
  const { label, help } = s.fields[name];
  const text = form.typed[name] ?? String(form.values[name]);
  const error = errors[name];
  const value = parseNumberText(text, ranges[name]);
  const plain = value === null ? null : plainValue(name, value);
  const suffix = s.units[NUMBER_UNITS[name]];
  return (
    <TextField
      label={label}
      value={text}
      onChange={(e) => edit((prev) => setNumberText(prev, name, e.target.value, ranges), name)}
      error={Boolean(error)}
      helperText={error ?? [help, plain && s.equals(plain)].filter(Boolean).join(' ')}
      fullWidth
      autoComplete="off"
      inputProps={{ inputMode: 'numeric' }}
      InputProps={suffix ? { endAdornment: <InputAdornment position="end">{suffix}</InputAdornment> } : undefined}
    />
  );
}

function ScanGapSetting({ form, errors, ranges, edit }: FieldProps) {
  const helpId = useId();
  const { label, help } = s.fields.scanGapSeconds;
  const value = form.values.scanGapSeconds;
  const error = errors.scanGapSeconds;
  return (
    <Box>
      <Typography variant="subtitle2" component="p" sx={{ mb: 0.75 }}>{label}</Typography>
      <RangeSlider
        value={value}
        onChange={(next) => edit((prev) => ({ ...prev, values: { ...prev.values, scanGapSeconds: next } }), 'scanGapSeconds')}
        min={ranges.scanGapSeconds.min}
        max={Math.min(ranges.scanGapSeconds.max, Math.max(SCAN_GAP_USEFUL_MAX, value[1]))}
        step={1}
        ariaLabel={label}
        formatValue={formatGap}
        error={Boolean(error)}
        describedBy={helpId}
      />
      <FormHelperText id={helpId} error={Boolean(error)}>{error ?? help}</FormHelperText>
    </Box>
  );
}

/** Motor do Saver: pausa geral, ritmo da fila e a explicação de onde ficam a audiência e os limites. */
export default function SettingsTab() {
  const { view, form, error, unavailable, reload, edit, discard, save, saving, serverErrors, notice, clearNotice, dirty } = useSaverEngineSettings();
  const [reviewing, setReviewing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  if (!view || !form) {
    if (unavailable) return <ServiceUpdatingState onRetry={reload} />;
    if (error) {
      return (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{saverAreaStrings.common.retry}</Button>}>
          {s.errors.loadFailed}
        </Alert>
      );
    }
    return (
      <Stack gap={2} role="status" aria-label={s.loading}>
        {[120, 320, 120].map((h, i) => <Skeleton key={i} variant="rounded" height={h} />)}
      </Stack>
    );
  }

  const errors = { ...validateDraft(form, view.ranges), ...serverErrors };
  const errorCount = Object.keys(errors).length;
  const changes = diffSettings(view.settings, form.values);
  const paused = form.values.extractionPaused;
  const turning = paused === view.settings.extractionPaused ? null : paused ? 'pause' : 'resume';
  const fields: FieldProps = { form, errors, ranges: view.ranges, edit };

  return (
    <Stack gap={2} sx={{ maxWidth: 960 }}>
      <Card sx={{ p: 2.5, borderLeft: 4, borderLeftColor: paused ? 'warning.main' : 'success.main' }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" component="h2">{s.fields.extractionPaused.label}</Typography>
            <Typography variant="body2" color="text.secondary">
              {view.settings.extractionPaused ? s.pause.onHelp : s.pause.offHelp}
            </Typography>
          </Box>
          <FormControlLabel
            sx={{ m: 0, flexShrink: 0 }}
            labelPlacement="start"
            label={paused ? s.pause.on : s.pause.off}
            control={(
              <Switch
                checked={paused}
                onChange={(_, checked) => edit((prev) => ({ ...prev, values: { ...prev.values, extractionPaused: checked } }), 'extractionPaused')}
                inputProps={{ 'aria-label': s.fields.extractionPaused.label }}
                sx={{ ml: 1 }}
              />
            )}
          />
        </Stack>
        {turning && (
          <Alert severity={turning === 'pause' ? 'error' : 'info'} sx={{ mt: 2 }}>
            {turning === 'pause' ? s.pause.willPause : s.pause.willResume}
          </Alert>
        )}
      </Card>

      <SectionCard
        title={s.engine.title}
        subtitle={s.engine.subtitle}
        action={errorCount > 0 ? <Chip size="small" color="error" variant="outlined" label={s.toFix(errorCount)} /> : undefined}
      >
        <Stack gap={3}>
          <ScanGapSetting {...fields} />
          <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
            {NUMBER_KEYS.map((name) => <NumberSetting key={name} name={name} {...fields} />)}
          </Box>
        </Stack>
      </SectionCard>

      <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ xs: 'stretch', md: 'center' }} justifyContent="space-between" gap={1.5}>
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Typography variant="body2" color="text.secondary">
            {view.updatedAt ? s.lastSaved(formatDateTime(view.updatedAt) ?? '') : s.neverSaved}
          </Typography>
          {dirty && <Chip size="small" variant="outlined" label={s.draft} />}
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} sx={{ flexShrink: 0, '& .MuiButton-root': { whiteSpace: 'nowrap', minHeight: 44 } }}>
          <Button onClick={() => setRestoring(true)} disabled={saving}>{s.actions.defaults}</Button>
          {dirty && <Button onClick={discard} disabled={saving}>{s.actions.discard}</Button>}
          <Button variant="contained" onClick={() => setReviewing(true)} disabled={saving || errorCount > 0 || changes.length === 0}>
            {s.actions.review}
          </Button>
        </Stack>
      </Stack>

      <Card sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} gap={2}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="subtitle1" component="h2">{s.audience.title}</Typography>
            <Typography variant="body2" color="text.secondary">{s.audience.text}</Typography>
          </Box>
          <Button
            variant="outlined"
            component={Link}
            to={PLAN_ENTITLEMENTS_PATH}
            startIcon={<AppIcon icon={SlidersHorizontal} size="sm" />}
            sx={{ flexShrink: 0, minHeight: 44, whiteSpace: 'nowrap' }}
          >
            {s.audience.link}
          </Button>
        </Stack>
      </Card>

      <ConfirmDialog
        open={restoring}
        title={s.defaultsDialog.title}
        description={s.defaultsDialog.description}
        confirmLabel={s.defaultsDialog.confirm}
        cancelLabel={saverAreaStrings.common.cancel}
        onClose={() => setRestoring(false)}
        onConfirm={() => {
          setRestoring(false);
          edit((prev) => ({ ...prev, typed: {}, values: { ...view.defaults, extractionPaused: prev.values.extractionPaused } }));
        }}
      />
      {reviewing && (
        <SettingsConfirmDialog
          changes={changes}
          turning={turning}
          saving={saving}
          onClose={() => setReviewing(false)}
          // Fecha em qualquer desfecho: 400 marca o campo, 409 recarrega, e o aviso diz qual foi.
          onConfirm={() => void save(form.values, form.base).then(() => setReviewing(false))}
        />
      )}
      <Toast message={notice} onClose={clearNotice} />
    </Stack>
  );
}
