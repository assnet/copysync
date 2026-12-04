import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, Chip, FormControlLabel, FormHelperText, MenuItem, Skeleton, Stack, Switch, TextField, Typography,
} from '@mui/material';
import { ConfirmDialog, PostingWindowField, SectionCard, ServiceUpdatingState } from '@/components';
import { useBlur } from '@/features/privacy';
import { windowFromSettings, windowToSettings } from '@/features/monitoring/utils/operatingWindow';
import { writePersisted } from '@/hooks/usePersistedState';
import { useEngineSettings } from '../hooks/useEngineSettings';
import { diffSettings, groupOf, validateDraft, type SettingsGroup } from '../settingsRules';
import { warmerAdminStrings } from '../strings';
import { warmerSettingsStrings as s } from '../strings/settings';
import { warmerSharedStrings } from '../strings/shared';
import { formatDateTime } from '../tabFormat';
import type { WarmerStrategy } from '../types';
import { PhasesEditor } from './PhasesEditor';
import { SettingsConfirmDialog } from './SettingsConfirmDialog';
import { FieldGrid, NumberSetting, RangeSetting, ToggleSetting, type SettingsForm } from './settingsFields';
import { Toast } from './Toast';

const collapseKey = (group: SettingsGroup) => `warmerAdmin.settings.${group}`;

function StrategySetting({ form, errors, set }: SettingsForm) {
  const value = form.values.strategy;
  return (
    <TextField
      select
      fullWidth
      label={s.fields.strategy.label}
      value={value}
      onChange={(e) => set('strategy', e.target.value as WarmerStrategy)}
      error={Boolean(errors.strategy)}
      helperText={errors.strategy ?? s.strategies[value].help}
    >
      {Object.entries(s.strategies).map(([id, option]) => <MenuItem key={id} value={id}>{option.label}</MenuItem>)}
    </TextField>
  );
}

function ActiveHoursSetting({ form, errors, set }: SettingsForm) {
  const { startMinute, endMinute, weekdaysMask } = form.values.activeHours;
  return (
    <Box>
      <PostingWindowField
        copy={s.window}
        value={{ window: windowFromSettings(startMinute, endMinute), weekdaysMask }}
        onChange={(next) => {
          const { windowStartMinute, windowEndMinute } = windowToSettings(next.window);
          set('activeHours', { startMinute: windowStartMinute, endMinute: windowEndMinute, weekdaysMask: next.weekdaysMask });
        }}
      />
      {errors.activeHours && <FormHelperText error>{errors.activeHours}</FormHelperText>}
    </Box>
  );
}

function EmailsSetting({ form, errors, set }: SettingsForm) {
  const path = 'notifications.platformEmails';
  const { label, help } = s.fields[path];
  const blurred = useBlur('warmerAdmin.platformEmails');
  return (
    <Autocomplete
      multiple
      freeSolo
      // Sair do campo com um e-mail digitado também adiciona.
      autoSelect
      options={[] as string[]}
      data-blurred={blurred || undefined}
      // O erro cita o e-mail inválido, então borra junto.
      sx={blurred ? { '& .MuiChip-label, & input, & .MuiFormHelperText-root.Mui-error': { filter: 'blur(6px)' } } : undefined}
      value={form.values.notifications.platformEmails}
      onChange={(_, next) => set(path, [...new Set(next.map((email) => email.trim().toLowerCase()).filter(Boolean))])}
      renderInput={(params) => (
        <TextField {...params} type="email" label={label} error={Boolean(errors[path])} helperText={errors[path] ?? help} />
      )}
    />
  );
}

/** Formulário completo do motor: rascunho na aba, erro no campo e revisão antes de gravar. */
export default function SettingsTab() {
  const { view, form, error, unavailable, reload, edit, set, discard, save, saving, serverErrors, notice, clearNotice, dirty } = useEngineSettings();
  const [reviewing, setReviewing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [openedByError, setOpenedByError] = useState(0);

  // Campo recusado dentro de um grupo fechado: abre o grupo (o aberto/fechado é do `SectionCard`, lido ao montar).
  useEffect(() => {
    const groups = new Set(Object.keys(serverErrors).map(groupOf));
    if (groups.size === 0) return;
    groups.forEach((group) => group && writePersisted(collapseKey(group), true, { scope: 'browser' }));
    setOpenedByError((n) => n + 1);
  }, [serverErrors]);

  if (!view || !form) {
    if (unavailable) return <ServiceUpdatingState onRetry={reload} />;
    if (error) {
      return (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{warmerAdminStrings.common.retry}</Button>}>
          {s.errors.loadFailed}
        </Alert>
      );
    }
    return (
      <Stack gap={2} role="status" aria-label={s.loading}>
        {[120, 72, 72, 72].map((h, i) => <Skeleton key={i} variant="rounded" height={h} />)}
      </Stack>
    );
  }

  const errors = { ...validateDraft(form), ...serverErrors };
  const errorCount = Object.keys(errors).length;
  const changes = diffSettings(view.settings, form.values);
  const { enabled } = form.values;
  const turning = enabled === view.settings.enabled ? null : enabled ? 'on' : 'off';
  const fields: SettingsForm = { form, errors, edit, set };

  const group = (id: SettingsGroup, children: ReactNode) => {
    const toFix = Object.keys(errors).filter((path) => groupOf(path) === id).length;
    return (
      <SectionCard
        key={`${id}:${openedByError}`}
        title={s.groups[id].title}
        subtitle={s.groups[id].subtitle}
        collapseKey={collapseKey(id)}
        action={toFix > 0 ? <Chip size="small" color="error" variant="outlined" label={s.toFix(toFix)} /> : undefined}
      >
        {children}
      </SectionCard>
    );
  };

  return (
    <Stack gap={2} sx={{ maxWidth: 960 }}>
      <Card sx={{ p: 2.5, borderLeft: 4, borderLeftColor: enabled ? 'success.main' : 'divider' }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" component="h2">{s.fields.enabled.label}</Typography>
            <Typography variant="body2" color="text.secondary">
              {view.settings.enabled ? s.engine.onHelp : s.engine.offHelp}
            </Typography>
          </Box>
          <FormControlLabel
            sx={{ m: 0, flexShrink: 0 }}
            labelPlacement="start"
            label={enabled ? s.engine.on : s.engine.off}
            control={(
              <Switch
                checked={enabled}
                onChange={(_, checked) => set('enabled', checked)}
                inputProps={{ 'aria-label': s.fields.enabled.label }}
                sx={{ ml: 1 }}
              />
            )}
          />
        </Stack>
        {turning && (
          <Alert severity={turning === 'on' ? 'error' : 'warning'} sx={{ mt: 2 }}>
            {turning === 'on' ? s.engine.willTurnOn : s.engine.willTurnOff}
          </Alert>
        )}
      </Card>

      {group('pairs', (
        <Stack gap={2.5}>
          <FieldGrid>
            <StrategySetting {...fields} />
            <NumberSetting path="maxDialoguesPerPairPerDay" {...fields} />
          </FieldGrid>
          <ToggleSetting path="allowSameTenantPairs" {...fields} />
        </Stack>
      ))}
      {group('schedule', (
        <Stack gap={3}>
          <ActiveHoursSetting {...fields} />
          <RangeSetting path="turnsPerDialogue" {...fields} />
        </Stack>
      ))}
      {group('delays', (
        <Stack gap={3}>
          <RangeSetting path="delays.readSeconds" {...fields} />
          <RangeSetting path="delays.replySeconds" {...fields} />
          <RangeSetting path="delays.typingCharsPerSecond" {...fields} />
          <RangeSetting path="delays.betweenDialoguesMinutes" {...fields} />
        </Stack>
      ))}
      {group('phases', <PhasesEditor {...fields} />)}
      {group('protection', (
        <FieldGrid>
          <NumberSetting path="breaker.consecutiveFailures" {...fields} />
          <NumberSetting path="breaker.minDeliveryRate" {...fields} />
          <NumberSetting path="breaker.openMinutes" {...fields} />
          <NumberSetting path="breaker.rateLimitOpenMinutes" {...fields} />
          <NumberSetting path="health.reduceBelow" {...fields} />
          <NumberSetting path="health.reduceFactor" {...fields} />
          <NumberSetting path="health.pauseBelow" {...fields} />
          <span />
          <NumberSetting path="globalBreaker.openSharePercent" {...fields} />
          <NumberSetting path="globalBreaker.minNumbers" {...fields} />
        </FieldGrid>
      ))}
      {group('restriction', (
        <Stack gap={2.5}>
          <ToggleSetting path="restriction.enabled" {...fields} />
          <FieldGrid>
            <NumberSetting path="restriction.windowMinutes" {...fields} />
            <NumberSetting path="restriction.minUndelivered" {...fields} />
            <NumberSetting path="restriction.minDistinctPeers" {...fields} />
            <NumberSetting path="restriction.rateLimitsPerDay" {...fields} />
            <NumberSetting path="restriction.sendRejections" {...fields} />
          </FieldGrid>
        </Stack>
      ))}
      {group('content', (
        <Stack gap={2.5}>
          <FieldGrid>
            <NumberSetting path="content.aiPercent" {...fields} />
            <NumberSetting path="content.aiDialoguesPerDay" {...fields} />
            <NumberSetting path="content.maxChars" {...fields} />
            <NumberSetting path="media.maxBytes" {...fields} />
          </FieldGrid>
          <ToggleSetting path="media.enabled" {...fields} />
        </Stack>
      ))}
      {group('notifications', (
        <Stack gap={2.5}>
          <ToggleSetting path="notifications.enabled" {...fields} />
          <FieldGrid>
            <NumberSetting path="notifications.disconnectedMinutes" {...fields} />
            <EmailsSetting {...fields} />
          </FieldGrid>
        </Stack>
      ))}
      {group('limits', (
        <FieldGrid>
          <NumberSetting path="timeouts.deliverySeconds" {...fields} />
          <NumberSetting path="timeouts.replySeconds" {...fields} />
          <NumberSetting path="timeouts.sendingSeconds" {...fields} />
          <NumberSetting path="retentionDays" {...fields} />
        </FieldGrid>
      ))}

      <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ xs: 'stretch', md: 'center' }} justifyContent="space-between" gap={1.5}>
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Typography variant="body2" color="text.secondary">
            {view.updatedAt ? s.lastSaved(formatDateTime(view.updatedAt) ?? '') : s.neverSaved}
          </Typography>
          {dirty && <Chip size="small" variant="outlined" label={s.draft} />}
          {errorCount > 0 && <Chip size="small" color="error" variant="outlined" label={s.toFix(errorCount)} />}
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} sx={{ flexShrink: 0, '& .MuiButton-root': { whiteSpace: 'nowrap' } }}>
          <Button onClick={() => setRestoring(true)} disabled={saving}>{s.actions.defaults}</Button>
          {dirty && <Button onClick={discard} disabled={saving}>{s.actions.discard}</Button>}
          <Button variant="contained" onClick={() => setReviewing(true)} disabled={saving || errorCount > 0 || changes.length === 0}>
            {s.actions.review}
          </Button>
        </Stack>
      </Stack>

      <ConfirmDialog
        open={restoring}
        title={s.defaultsDialog.title}
        description={s.defaultsDialog.description}
        confirmLabel={s.defaultsDialog.confirm}
        cancelLabel={warmerSharedStrings.cancel}
        onClose={() => setRestoring(false)}
        onConfirm={() => {
          setRestoring(false);
          edit((prev) => ({ ...prev, typed: {}, values: { ...view.defaults, enabled: prev.values.enabled } }));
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
