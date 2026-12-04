import { useId, type ReactNode } from 'react';
import { Box, FormHelperText, InputAdornment, TextField, Typography } from '@mui/material';
import { RangeSlider, ToggleOption } from '@/components';
import {
  RANGE_RULES, formatUnit, numberRule, numberText, parseNumberText, readPath, setNumberText,
  type NumberPath, type RangePath, type SettingsDraft, type SettingsErrors,
} from '../settingsRules';
import { warmerSettingsStrings as s } from '../strings/settings';
import type { NumericRange } from '../types';

/** O que todo campo do formulário recebe. */
export interface SettingsForm {
  form: SettingsDraft;
  errors: SettingsErrors;
  edit: (change: (form: SettingsDraft) => SettingsDraft, field?: string) => void;
  set: (path: string, value: unknown) => void;
}

const isTime = (unit: string) => unit === 'seconds' || unit === 'minutes';

/** Campo numérico na unidade da tela; tempo longo ganha a tradução ("= 6 h"). */
export function NumberInput({ path, label, help, form, errors, edit }: SettingsForm & { path: string; label: string; help: string }) {
  const rule = numberRule(path);
  const text = numberText(form, path);
  const error = errors[path];
  const value = isTime(rule.unit) ? parseNumberText(path, text) : null;
  const plain = value === null ? '' : formatUnit(value, rule.unit);
  const suffix = rule.unit === 'count' ? null : s.units[rule.unit];
  return (
    <TextField
      label={label}
      value={text}
      onChange={(e) => edit((prev) => setNumberText(prev, path, e.target.value), path)}
      error={Boolean(error)}
      helperText={error ?? [help, plain && plain !== `${text} ${suffix}` && s.equals(plain)].filter(Boolean).join(' ')}
      fullWidth
      autoComplete="off"
      inputProps={{ inputMode: 'numeric' }}
      InputProps={suffix ? { endAdornment: <InputAdornment position="end">{suffix}</InputAdornment> } : undefined}
    />
  );
}

export function NumberSetting({ path, ...form }: SettingsForm & { path: NumberPath }) {
  return <NumberInput path={path} {...s.fields[path]} {...form} />;
}

interface RangeInputProps extends SettingsForm {
  path: string;
  rule: (typeof RANGE_RULES)[keyof typeof RANGE_RULES];
  label: string;
  help: string;
}

export function RangeInput({ path, rule, label, help, form, errors, set }: RangeInputProps) {
  const helpId = useId();
  const value = readPath(form.values, path) as NumericRange;
  const error = errors[path];
  return (
    <Box>
      <Typography variant="subtitle2" component="p" sx={{ mb: 0.75 }}>{label}</Typography>
      <RangeSlider
        value={value}
        onChange={(next) => set(path, next)}
        min={rule.min}
        max={Math.max(rule.max, value[1])}
        step={rule.step}
        ariaLabel={label}
        formatValue={(n) => formatUnit(n, rule.unit)}
        error={Boolean(error)}
        describedBy={helpId}
      />
      <FormHelperText id={helpId} error={Boolean(error)}>{error ?? help}</FormHelperText>
    </Box>
  );
}

export function RangeSetting({ path, ...form }: SettingsForm & { path: RangePath }) {
  return <RangeInput path={path} rule={RANGE_RULES[path]} {...s.fields[path]} {...form} />;
}

export function ToggleSetting({ path, form, set }: SettingsForm & { path: 'allowSameTenantPairs' | 'media.enabled' | 'restriction.enabled' | 'notifications.enabled' }) {
  return (
    <ToggleOption
      checked={readPath(form.values, path) === true}
      onChange={(checked) => set(path, checked)}
      title={s.fields[path].label}
      description={s.fields[path].help}
    />
  );
}

/** Duas colunas a partir de `md`. */
export function FieldGrid({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>{children}</Box>;
}
