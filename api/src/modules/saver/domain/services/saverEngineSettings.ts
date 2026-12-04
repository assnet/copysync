/**
 * Configuração do motor de extração, editada pelo super admin (`platform_settings`, chave `saver_engine`).
 * Função pura. Os padrões são o comportamento de antes de existir a configuração: nunca gravada = nada muda.
 */
export interface SaverEngineSettings {
  /** Chave geral: o motor não pega leitura nova. Pedidos seguem aceitos e ficam na fila; nada é cancelado. */
  extractionPaused: boolean;
  /** Intervalo sorteado entre leituras da mesma sessão, em segundos [mínimo, máximo]. */
  scanGapSeconds: [number, number];
  /** Pausa da sessão no limite de taxa ou com o engine indisponível. */
  pauseMinutes: number;
  /** Tentativas até o item virar FAILED. */
  maxAttempts: number;
  /** Espera entre tentativas = base × 2^tentativa. */
  backoffBaseSeconds: number;
  /** Item adiado sem tentativa (desconexão, limite de taxa) mais velho que isto vira FAILED. */
  itemMaxAgeHours: number;
  /** Contatos vinculados de uma conta que disparam o aviso em log (não bloqueia). */
  contactsAlertThreshold: number;
}

export const DEFAULT_SAVER_ENGINE_SETTINGS: SaverEngineSettings = Object.freeze({
  extractionPaused: false,
  scanGapSeconds: Object.freeze([3, 5]) as unknown as [number, number],
  pauseMinutes: 15,
  maxAttempts: 3,
  backoffBaseSeconds: 30,
  itemMaxAgeHours: 24,
  contactsAlertThreshold: 500_000,
});

export interface SaverSettingRange {
  min: number;
  max: number;
}

type NumericField = Exclude<keyof SaverEngineSettings, 'extractionPaused'>;

/**
 * Faixas aceitas (inclusive). Pisos protegem o número do cliente: leitura a menos de 2 s da anterior e pausa de limite
 * de taxa abaixo de 5 min insistem num WhatsApp que já pediu calma.
 */
export const SAVER_ENGINE_SETTINGS_RANGES: Readonly<Record<NumericField, SaverSettingRange>> = Object.freeze({
  scanGapSeconds: { min: 2, max: 600 },
  pauseMinutes: { min: 5, max: 1440 },
  maxAttempts: { min: 1, max: 10 },
  backoffBaseSeconds: { min: 10, max: 3600 },
  itemMaxAgeHours: { min: 1, max: 168 },
  contactsAlertThreshold: { min: 1_000, max: 100_000_000 },
});

const FIELDS = Object.keys(DEFAULT_SAVER_ENGINE_SETTINGS) as (keyof SaverEngineSettings)[];
const SCALAR_FIELDS = ['pauseMinutes', 'maxAttempts', 'backoffBaseSeconds', 'itemMaxAgeHours', 'contactsAlertThreshold'] as const;

export type SaverEngineSettingsValidation =
  | { ok: true; value: SaverEngineSettings }
  | { ok: false; field: string; message: string };

const fail = (field: string, message: string): SaverEngineSettingsValidation => ({ ok: false, field, message });

const inRange = (value: unknown, { min, max }: SaverSettingRange): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const rangeText = ({ min, max }: SaverSettingRange): string => `must be an integer between ${min} and ${max}`;

/** Configuração COMPLETA: campo faltando, sobrando ou fora da faixa = recusa com o caminho do campo. */
export function validateSaverEngineSettings(input: unknown): SaverEngineSettingsValidation {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('settings', 'must be an object');
  const raw = input as Record<string, unknown>;
  const unknownKey = Object.keys(raw).find((k) => !(FIELDS as string[]).includes(k));
  if (unknownKey) return fail('settings', `unknown field "${unknownKey}"`);
  const missing = FIELDS.find((k) => raw[k] === undefined);
  if (missing) return fail(missing, 'is required');

  if (typeof raw.extractionPaused !== 'boolean') return fail('extractionPaused', 'must be a boolean');

  const gap = raw.scanGapSeconds;
  const gapRange = SAVER_ENGINE_SETTINGS_RANGES.scanGapSeconds;
  if (!Array.isArray(gap) || gap.length !== 2) return fail('scanGapSeconds', 'must be [min, max]');
  for (const i of [0, 1] as const) {
    if (!inRange(gap[i], gapRange)) return fail(`scanGapSeconds.${i}`, rangeText(gapRange));
  }
  if (gap[0] > gap[1]) return fail('scanGapSeconds', 'min must not be greater than max');

  for (const field of SCALAR_FIELDS) {
    const range = SAVER_ENGINE_SETTINGS_RANGES[field];
    if (!inRange(raw[field], range)) return fail(field, rangeText(range));
  }

  return {
    ok: true,
    value: {
      extractionPaused: raw.extractionPaused,
      scanGapSeconds: [gap[0] as number, gap[1] as number],
      pauseMinutes: raw.pauseMinutes as number,
      maxAttempts: raw.maxAttempts as number,
      backoffBaseSeconds: raw.backoffBaseSeconds as number,
      itemMaxAgeHours: raw.itemMaxAgeHours as number,
      contactsAlertThreshold: raw.contactsAlertThreshold as number,
    },
  };
}

/** Valor salvo → configuração. Linha ausente, antiga ou inválida = padrões inteiros (nunca meio a meio). */
export function parseSaverEngineSettings(value: unknown): SaverEngineSettings {
  const validation = validateSaverEngineSettings(value);
  return validation.ok ? validation.value : DEFAULT_SAVER_ENGINE_SETTINGS;
}

/** Tempos do motor em milissegundos, como o passo da extração usa. */
export interface SaverEngineTimings {
  scanMinGapMs: number;
  scanMaxGapMs: number;
  pauseMs: number;
  maxAttempts: number;
  backoffBaseMs: number;
  itemMaxAgeMs: number;
  contactsAlertThreshold: number;
}

export function saverEngineTimings(s: SaverEngineSettings): SaverEngineTimings {
  return {
    scanMinGapMs: s.scanGapSeconds[0] * 1_000,
    scanMaxGapMs: s.scanGapSeconds[1] * 1_000,
    pauseMs: s.pauseMinutes * 60_000,
    maxAttempts: s.maxAttempts,
    backoffBaseMs: s.backoffBaseSeconds * 1_000,
    itemMaxAgeMs: s.itemMaxAgeHours * 60 * 60_000,
    contactsAlertThreshold: s.contactsAlertThreshold,
  };
}

export type SaverSettingsDiff = Record<string, { from: unknown; to: unknown }>;

/** Campos que mudaram (auditoria). Nenhum campo é dado pessoal. */
export function diffSaverEngineSettings(from: SaverEngineSettings, to: SaverEngineSettings): SaverSettingsDiff {
  const diff: SaverSettingsDiff = {};
  for (const field of FIELDS) {
    if (JSON.stringify(from[field]) !== JSON.stringify(to[field])) diff[field] = { from: from[field], to: to[field] };
  }
  return diff;
}
