import { formatDuration } from '@/features/warmerAdmin/tabFormat';
import type { SaverEngineSettings, SaverSettingsNumberKey, SaverSettingsRanges } from './adminTypes';
import { n } from './strings/area';
import { saverSettingsStrings as s } from './strings/settings';

/** Campos numéricos, na ordem da tela. */
export const NUMBER_KEYS: readonly SaverSettingsNumberKey[] = [
  'pauseMinutes', 'maxAttempts', 'backoffBaseSeconds', 'itemMaxAgeHours', 'contactsAlertThreshold',
];

export const NUMBER_UNITS: Record<SaverSettingsNumberKey, keyof typeof s.units> = {
  pauseMinutes: 'minutes', maxAttempts: 'count', backoffBaseSeconds: 'seconds', itemMaxAgeHours: 'hours', contactsAlertThreshold: 'contacts',
};

/** Alcance útil do controle do intervalo; valor gravado maior (a API aceita até o teto dela) estica a escala. */
export const SCAN_GAP_USEFUL_MAX = 120;

/** Rascunho: valores já válidos + o texto digitado nos campos numéricos (que pode ainda não valer). */
export interface SaverSettingsDraft {
  /** `updatedAt` em que foi baseado: vira `expectedUpdatedAt`. */
  base: string | null;
  values: SaverEngineSettings;
  typed: Partial<Record<SaverSettingsNumberKey, string>>;
}

/** Erros por campo, no formato de `meta.field`. */
export type SaverSettingsErrors = Record<string, string>;

/** Inteiro dentro da faixa, ou `null`. */
export function parseNumberText(text: string, range: { min: number; max: number }): number | null {
  const clean = text.trim();
  if (!/^\d{1,9}$/.test(clean)) return null;
  const value = Number(clean);
  return value < range.min || value > range.max ? null : value;
}

export function setNumberText(draft: SaverSettingsDraft, key: SaverSettingsNumberKey, text: string, ranges: SaverSettingsRanges): SaverSettingsDraft {
  const value = parseNumberText(text, ranges[key]);
  return {
    ...draft,
    typed: { ...draft.typed, [key]: text },
    values: value === null ? draft.values : { ...draft.values, [key]: value },
  };
}

/** Adianta o que a API recusaria, no campo; ela continua sendo quem decide. */
export function validateDraft({ values, typed }: SaverSettingsDraft, ranges: SaverSettingsRanges): SaverSettingsErrors {
  const errors: SaverSettingsErrors = {};
  for (const key of NUMBER_KEYS) {
    const text = typed[key];
    const range = ranges[key];
    const invalid = text !== undefined ? parseNumberText(text, range) === null : values[key] < range.min || values[key] > range.max;
    if (invalid) errors[key] = s.errors.integer(range.min, range.max);
  }
  const [low, high] = values.scanGapSeconds;
  const gap = ranges.scanGapSeconds;
  if (low > high || low < gap.min || high > gap.max) errors.scanGapSeconds = s.errors.integer(gap.min, gap.max);
  return errors;
}

/** Caminho da API → campo da tela (`scanGapSeconds.0` é o mesmo controle). */
export const fieldOf = (path: string): string => path.split('.')[0]!;

function valueText(key: keyof SaverEngineSettings, settings: SaverEngineSettings): string {
  switch (key) {
    case 'extractionPaused':
      return settings.extractionPaused ? s.pause.on : s.pause.off;
    case 'scanGapSeconds':
      return s.rangeValue(formatDuration(settings.scanGapSeconds[0]), formatDuration(settings.scanGapSeconds[1]));
    case 'pauseMinutes':
      return formatDuration(settings.pauseMinutes * 60);
    case 'backoffBaseSeconds':
      return formatDuration(settings.backoffBaseSeconds);
    case 'itemMaxAgeHours':
      return formatDuration(settings.itemMaxAgeHours * 3600);
    case 'maxAttempts':
      return s.attempts(settings.maxAttempts);
    case 'contactsAlertThreshold':
      return s.contacts(settings.contactsAlertThreshold);
  }
}

/** Tradução do valor digitado ("= 1 h 30 min"), só onde a unidade do campo não diz tudo. */
export function plainValue(key: SaverSettingsNumberKey, value: number): string | null {
  if (key === 'pauseMinutes' && value >= 60) return formatDuration(value * 60);
  if (key === 'backoffBaseSeconds' && value >= 60) return formatDuration(value);
  if (key === 'itemMaxAgeHours' && value >= 24) return formatDuration(value * 3600);
  if (key === 'contactsAlertThreshold' && value >= 1000) return s.contacts(value);
  return null;
}

export interface SaverSettingsChange {
  path: string;
  label: string;
  from: string;
  to: string;
}

/** O que muda, na ordem da tela. */
export function diffSettings(from: SaverEngineSettings, to: SaverEngineSettings): SaverSettingsChange[] {
  return (Object.keys(s.fields) as (keyof typeof s.fields)[])
    .filter((key) => JSON.stringify(from[key]) !== JSON.stringify(to[key]))
    .map((key) => ({ path: key, label: s.fields[key].label, from: valueText(key, from), to: valueText(key, to) }));
}

export const formatGap = (seconds: number): string => `${n(seconds)} s`;
