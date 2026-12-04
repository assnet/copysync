import { postingWindowSummary } from '@/components/postingWindowSummary';
import { windowFromSettings } from '@/features/monitoring/utils/operatingWindow';
import { warmerSettingsStrings as s } from './strings/settings';
import { formatCount, formatDuration } from './tabFormat';
import type { NumericRange, WarmerEngineSettings, WarmerPhaseSettings } from './types';

type Unit = 'count' | 'percent' | 'kb' | 'chars' | 'days' | 'seconds' | 'minutes' | 'charsPerSecond';

interface NumberRule {
  /** Na unidade que a tela mostra. */
  min: number;
  max: number;
  unit: Unit;
  /** Valor da API = valor da tela × fator. */
  factor?: number;
}

/** Mesmos limites de `engineSettings.ts` da API, que é quem decide. `*` = índice da fase. */
export const NUMBER_RULES = {
  maxDialoguesPerPairPerDay: { min: 1, max: 20, unit: 'count' },
  'timeouts.deliverySeconds': { min: 30, max: 86_400, unit: 'seconds' },
  'timeouts.replySeconds': { min: 60, max: 86_400, unit: 'seconds' },
  'timeouts.sendingSeconds': { min: 60, max: 3600, unit: 'seconds' },
  retentionDays: { min: 1, max: 365, unit: 'days' },
  'breaker.consecutiveFailures': { min: 1, max: 50, unit: 'count' },
  'breaker.minDeliveryRate': { min: 0, max: 100, unit: 'percent', factor: 0.01 },
  'breaker.openMinutes': { min: 1, max: 10_080, unit: 'minutes' },
  'breaker.rateLimitOpenMinutes': { min: 1, max: 10_080, unit: 'minutes' },
  'globalBreaker.openSharePercent': { min: 1, max: 100, unit: 'percent' },
  'globalBreaker.minNumbers': { min: 1, max: 10_000, unit: 'count' },
  'health.reduceBelow': { min: 0, max: 100, unit: 'count' },
  'health.pauseBelow': { min: 0, max: 100, unit: 'count' },
  'health.reduceFactor': { min: 10, max: 100, unit: 'percent', factor: 0.01 },
  'content.aiPercent': { min: 0, max: 100, unit: 'percent' },
  'content.aiDialoguesPerDay': { min: 0, max: 10_000, unit: 'count' },
  'content.maxChars': { min: 20, max: 1000, unit: 'chars' },
  'media.maxBytes': { min: 1, max: 5120, unit: 'kb', factor: 1024 },
  'restriction.windowMinutes': { min: 15, max: 1440, unit: 'minutes' },
  'restriction.minUndelivered': { min: 1, max: 100, unit: 'count' },
  'restriction.minDistinctPeers': { min: 2, max: 50, unit: 'count' },
  'restriction.rateLimitsPerDay': { min: 1, max: 50, unit: 'count' },
  'restriction.sendRejections': { min: 1, max: 50, unit: 'count' },
  'notifications.disconnectedMinutes': { min: 1, max: 10_080, unit: 'minutes' },
  'phases.*.untilDay': { min: 1, max: 365, unit: 'count' },
  'phases.*.newPartnersPerDay': { min: 1, max: 100, unit: 'count' },
  'phases.*.mediaPercent': { min: 0, max: 100, unit: 'percent' },
} as const satisfies Record<string, NumberRule>;

/** `max` é o alcance útil do controle; valor gravado maior (a API aceita mais) estica a escala. */
export const RANGE_RULES = {
  turnsPerDialogue: { min: 2, max: 20, step: 1, unit: 'count' },
  'delays.readSeconds': { min: 1, max: 300, step: 1, unit: 'seconds' },
  'delays.replySeconds': { min: 1, max: 900, step: 1, unit: 'seconds' },
  'delays.typingCharsPerSecond': { min: 0.5, max: 20, step: 0.5, unit: 'charsPerSecond' },
  'delays.betweenDialoguesMinutes': { min: 1, max: 240, step: 1, unit: 'minutes' },
  'phases.*.messagesPerDay': { min: 1, max: 100, step: 1, unit: 'count' },
} as const satisfies Record<string, { min: number; max: number; step: number; unit: Unit }>;

type FieldPath = keyof typeof s.fields;
export type NumberPath = Exclude<keyof typeof NUMBER_RULES, `phases.${string}`>;
export type RangePath = Exclude<keyof typeof RANGE_RULES, `phases.${string}`>;

const MAX_EMAILS = 20;
export const MAX_PHASES = 10;
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** Rascunho: valores já válidos + o texto digitado nos campos numéricos (que pode ainda não valer). */
export interface SettingsDraft {
  /** `updatedAt` em que foi baseado: vira `expectedUpdatedAt`. */
  base: string | null;
  values: WarmerEngineSettings;
  typed: Record<string, string>;
}

/** Erros por caminho, no formato de `meta.field`. */
export type SettingsErrors = Record<string, string>;

const rulePath = (path: string) => path.replace(/\.\d+\./, '.*.');
export const numberRule = (path: string): NumberRule => NUMBER_RULES[rulePath(path) as keyof typeof NUMBER_RULES];
const scale = (rule: NumberRule) => rule.factor ?? 1;

export function readPath(source: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], source);
}

/** Cópia com um valor trocado; objetos e listas fora do caminho são reaproveitados. */
export function writePath<T>(source: T, path: string, value: unknown): T {
  const [key, ...rest] = path.split('.') as [string, ...string[]];
  const copy = (Array.isArray(source) ? [...source] : { ...source }) as Record<string, unknown>;
  copy[key] = rest.length === 0 ? value : writePath(copy[key], rest.join('.'), value);
  return copy as T;
}

/** Texto do campo: o digitado, ou o valor na unidade da tela. */
export function numberText({ values, typed }: Pick<SettingsDraft, 'values' | 'typed'>, path: string): string {
  if (typed[path] !== undefined) return typed[path];
  const value = readPath(values, path);
  return typeof value === 'number' ? String(Math.round(value / scale(numberRule(path)))) : '';
}

/** Valor da API, ou `null` se o texto não é um inteiro na faixa. */
export function parseNumberText(path: string, text: string): number | null {
  const rule = numberRule(path);
  const clean = text.trim();
  if (!/^\d{1,7}$/.test(clean)) return null;
  const shown = Number(clean);
  // Arredonda o resíduo binário de 60 × 0,01.
  return shown < rule.min || shown > rule.max ? null : Number((shown * scale(rule)).toFixed(4));
}

export function setNumberText(draft: SettingsDraft, path: string, text: string): SettingsDraft {
  const value = parseNumberText(path, text);
  return {
    ...draft,
    typed: { ...draft.typed, [path]: text },
    values: value === null ? draft.values : writePath(draft.values, path, value),
  };
}

// ── Fases ─────────────────────────────────────────────────────────────────────

/** Índices mudam: o texto digitado das fases deixa de apontar para a fase certa. */
function withPhases(draft: SettingsDraft, phases: WarmerPhaseSettings[]): SettingsDraft {
  const typed = Object.fromEntries(Object.entries(draft.typed).filter(([path]) => !path.startsWith('phases.')));
  return { ...draft, typed, values: { ...draft.values, phases } };
}

/** A nova entra antes da última (que não tem fim) e copia o ritmo dela. */
export function addPhase(draft: SettingsDraft): SettingsDraft {
  const { phases } = draft.values;
  const last = phases[phases.length - 1]!;
  const previous = phases[phases.length - 2]?.untilDay ?? 0;
  return withPhases(draft, [...phases.slice(0, -1), { ...last, untilDay: Math.min(365, previous + 7) }, last]);
}

export function removePhase(draft: SettingsDraft, index: number): SettingsDraft {
  const rest = draft.values.phases.filter((_, i) => i !== index);
  return withPhases(draft, rest.map((phase, i) => (i === rest.length - 1 ? { ...phase, untilDay: null } : phase)));
}

// ── Validação ─────────────────────────────────────────────────────────────────

/** Adianta o que a API recusaria, no campo; ela continua sendo quem decide. */
export function validateDraft({ values, typed }: SettingsDraft): SettingsErrors {
  const errors: SettingsErrors = {};
  for (const [path, text] of Object.entries(typed)) {
    if (parseNumberText(path, text) === null) errors[path] = s.errors.integer(numberRule(path).min, numberRule(path).max);
  }
  const add = (path: string, message: string) => { errors[path] ??= message; };

  if (values.activeHours.startMinute === values.activeHours.endMinute) add('activeHours', s.errors.window);
  values.phases.forEach((phase, i) => {
    const previous = values.phases[i - 1]?.untilDay;
    if (phase.untilDay !== null && typeof previous === 'number' && phase.untilDay <= previous) add(`phases.${i}.untilDay`, s.errors.phaseOrder);
  });
  if (values.health.pauseBelow > values.health.reduceBelow) add('health.pauseBelow', s.errors.pauseAboveReduce);
  const slowestReply = values.delays.readSeconds[1] + values.delays.replySeconds[1];
  if (values.timeouts.replySeconds <= slowestReply) add('timeouts.replySeconds', s.errors.replyTooShort(slowestReply));
  // Mesma conta da API: o prazo precisa caber na janela, ou a conversa sem resposta prenderia os dois números.
  const windowSeconds = ((values.activeHours.endMinute - values.activeHours.startMinute + 1440) % 1440 || 1440) * 60;
  const ofDay = values.timeouts.replySeconds % 86_400;
  if (Math.min(ofDay, 86_400 - ofDay) + 300 > windowSeconds) add('timeouts.replySeconds', s.errors.replyOutsideWindow);
  const { platformEmails } = values.notifications;
  const badEmail = platformEmails.find((email) => !EMAIL.test(email));
  if (badEmail) add('notifications.platformEmails', s.errors.email(badEmail));
  if (platformEmails.length > MAX_EMAILS) add('notifications.platformEmails', s.errors.emailMax);
  return errors;
}

/** Caminho da API → campo da tela (`notifications.platformEmails.3` e `activeHours.endMinute` são um campo só). */
export function fieldOf(path: string): string {
  return ['notifications.platformEmails', 'activeHours'].find((field) => path.startsWith(field)) ?? path;
}

export type SettingsGroup = keyof typeof s.groups;

const GROUP_OF_KEY: Record<Exclude<keyof WarmerEngineSettings, 'enabled'>, SettingsGroup> = {
  strategy: 'pairs',
  allowSameTenantPairs: 'pairs',
  maxDialoguesPerPairPerDay: 'pairs',
  activeHours: 'schedule',
  turnsPerDialogue: 'schedule',
  delays: 'delays',
  phases: 'phases',
  breaker: 'protection',
  globalBreaker: 'protection',
  health: 'protection',
  restriction: 'restriction',
  content: 'content',
  media: 'content',
  notifications: 'notifications',
  timeouts: 'limits',
  retentionDays: 'limits',
};

export const groupOf = (path: string): SettingsGroup | undefined => GROUP_OF_KEY[path.split('.')[0] as keyof typeof GROUP_OF_KEY];

// ── Diferença legível ─────────────────────────────────────────────────────────

/** Valor na unidade da tela, em texto: "10 min", "60%", "300 KB". */
export function formatUnit(value: number, unit: Unit): string {
  switch (unit) {
    case 'seconds':
      return formatDuration(value);
    case 'minutes':
      return formatDuration(value * 60);
    case 'percent':
      return `${formatCount(value)}%`;
    case 'days':
      return formatDuration(value * 86_400);
    case 'count':
      return formatCount(value);
    default:
      return `${formatCount(value)} ${s.units[unit]}`;
  }
}

const formatRange = ([low, high]: NumericRange, unit: Unit) => s.rangeValue(formatUnit(low, unit), formatUnit(high, unit));

const phaseText = (phase: WarmerPhaseSettings | undefined) =>
  phase
    ? s.phases.summary(s.phases.until(phase.untilDay), formatRange(phase.messagesPerDay, 'count'), phase.newPartnersPerDay, phase.mediaPercent)
    : s.phases.absent;

function valueText(path: Exclude<FieldPath, 'phases'>, settings: WarmerEngineSettings): string {
  const value = readPath(settings, path);
  if (path === 'strategy') return s.strategies[settings.strategy].label;
  if (path === 'activeHours') {
    const { startMinute, endMinute, weekdaysMask } = settings.activeHours;
    const { range, days } = postingWindowSummary({ window: windowFromSettings(startMinute, endMinute), weekdaysMask });
    return `${range} · ${days}`;
  }
  if (path === 'notifications.platformEmails') return settings.notifications.platformEmails.join(', ') || s.allAdmins;
  if (path === 'enabled') return settings.enabled ? s.engine.on : s.engine.off;
  if (typeof value === 'boolean') return value ? s.yes : s.no;
  if (Array.isArray(value)) return formatRange(value as NumericRange, RANGE_RULES[path as RangePath].unit);
  const rule = numberRule(path);
  return formatUnit(Math.round((value as number) / scale(rule)), rule.unit);
}

export interface SettingsChange {
  path: string;
  label: string;
  from: string;
  to: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** O que muda, na ordem da tela; cada fase é uma linha. */
export function diffSettings(from: WarmerEngineSettings, to: WarmerEngineSettings): SettingsChange[] {
  return (Object.keys(s.fields) as FieldPath[]).flatMap((path): SettingsChange[] => {
    if (path !== 'phases') {
      return same(readPath(from, path), readPath(to, path))
        ? []
        : [{ path, label: s.fields[path].label, from: valueText(path, from), to: valueText(path, to) }];
    }
    return Array.from({ length: Math.max(from.phases.length, to.phases.length) }, (_, i) => i)
      .filter((i) => !same(from.phases[i], to.phases[i]))
      .map((i) => ({ path: `phases.${i}`, label: s.phases.title(i + 1), from: phaseText(from.phases[i]), to: phaseText(to.phases[i]) }));
  });
}
