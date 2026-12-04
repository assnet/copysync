import { WarmerStrategy } from '../enums/WarmerEnums';

/** Faixa inclusiva [mínimo, máximo]. */
export type NumericRange = [number, number];

/** Fase da rampa; `untilDay` é inclusivo e só a última fase é `null` (manutenção). */
export interface WarmerPhaseSettings {
  untilDay: number | null;
  messagesPerDay: NumericRange;
  newPartnersPerDay: number;
  mediaPercent: number;
}

export interface WarmerEngineSettings {
  /** Chave geral do motor. */
  enabled: boolean;
  strategy: WarmerStrategy;
  allowSameTenantPairs: boolean;
  /** Minutos e dias em `America/Sao_Paulo`; bit 0 = domingo; fim < início cruza a meia-noite. */
  activeHours: { startMinute: number; endMinute: number; weekdaysMask: number };
  turnsPerDialogue: NumericRange;
  delays: {
    readSeconds: NumericRange;
    replySeconds: NumericRange;
    typingCharsPerSecond: NumericRange;
    betweenDialoguesMinutes: NumericRange;
  };
  phases: WarmerPhaseSettings[];
  maxDialoguesPerPairPerDay: number;
  timeouts: { deliverySeconds: number; replySeconds: number; sendingSeconds: number };
  breaker: { consecutiveFailures: number; minDeliveryRate: number; openMinutes: number; rateLimitOpenMinutes: number };
  globalBreaker: { openSharePercent: number; minNumbers: number };
  health: { reduceBelow: number; pauseBelow: number; reduceFactor: number };
  content: { aiPercent: number; aiDialoguesPerDay: number; maxChars: number };
  media: { enabled: boolean; maxBytes: number };
  restriction: {
    enabled: boolean;
    windowMinutes: number;
    minUndelivered: number;
    minDistinctPeers: number;
    rateLimitsPerDay: number;
    sendRejections: number;
  };
  /** `platformEmails` vazio = todos os super admins. */
  notifications: { enabled: boolean; disconnectedMinutes: number; platformEmails: string[] };
  retentionDays: number;
}

/** Ponto de partida, não medida validada: o super admin ajusta no painel. */
export const DEFAULT_ENGINE_SETTINGS: WarmerEngineSettings = {
  enabled: false,
  strategy: WarmerStrategy.COVERAGE,
  allowSameTenantPairs: true,
  activeHours: { startMinute: 360, endMinute: 1410, weekdaysMask: 127 },
  turnsPerDialogue: [2, 8],
  delays: {
    readSeconds: [4, 90],
    replySeconds: [8, 240],
    typingCharsPerSecond: [3, 7],
    betweenDialoguesMinutes: [12, 90],
  },
  // Subida de 30 dias, como o dono configurou em produção (2026-12-04).
  phases: [
    { untilDay: 5, messagesPerDay: [6, 12], newPartnersPerDay: 2, mediaPercent: 0 },
    { untilDay: 12, messagesPerDay: [12, 25], newPartnersPerDay: 3, mediaPercent: 2 },
    { untilDay: 21, messagesPerDay: [25, 45], newPartnersPerDay: 6, mediaPercent: 3 },
    { untilDay: 30, messagesPerDay: [35, 60], newPartnersPerDay: 9, mediaPercent: 4 },
    { untilDay: null, messagesPerDay: [40, 75], newPartnersPerDay: 4, mediaPercent: 6 },
  ],
  maxDialoguesPerPairPerDay: 2,
  timeouts: { deliverySeconds: 600, replySeconds: 1800, sendingSeconds: 180 },
  breaker: { consecutiveFailures: 3, minDeliveryRate: 0.6, openMinutes: 360, rateLimitOpenMinutes: 720 },
  globalBreaker: { openSharePercent: 25, minNumbers: 8 },
  health: { reduceBelow: 60, pauseBelow: 30, reduceFactor: 0.5 },
  content: { aiPercent: 30, aiDialoguesPerDay: 200, maxChars: 220 },
  media: { enabled: false, maxBytes: 307_200 },
  restriction: {
    enabled: true,
    windowMinutes: 180,
    minUndelivered: 3,
    minDistinctPeers: 2,
    rateLimitsPerDay: 2,
    sendRejections: 3,
  },
  notifications: { enabled: false, disconnectedMinutes: 30, platformEmails: [] },
  retentionDays: 30,
};

/** `field` é o caminho com pontos (`delays.readSeconds`, `phases.1.untilDay`); `settings` = o objeto inteiro. */
export type EngineSettingsValidation =
  | { ok: true; value: WarmerEngineSettings }
  | { ok: false; field: string; message: string };

class FieldError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

type Reader<T> = (raw: unknown, field: string) => T;

function isPlainObject(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

const decimal =
  (min: number, max: number): Reader<number> =>
  (raw, field) => {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) throw new FieldError(field, 'must be a number');
    if (raw < min || raw > max) throw new FieldError(field, `must be between ${min} and ${max}`);
    return raw;
  };

const integer =
  (min: number, max: number): Reader<number> =>
  (raw, field) => {
    const value = decimal(min, max)(raw, field);
    if (!Number.isInteger(value)) throw new FieldError(field, 'must be an integer');
    return value;
  };

const range =
  (item: Reader<number>): Reader<NumericRange> =>
  (raw, field) => {
    if (!Array.isArray(raw) || raw.length !== 2) throw new FieldError(field, 'must be a [min, max] pair');
    const low = item(raw[0], field);
    const high = item(raw[1], field);
    if (low > high) throw new FieldError(field, 'min must not be greater than max');
    return [low, high];
  };

const bool: Reader<boolean> = (raw, field) => {
  if (typeof raw !== 'boolean') throw new FieldError(field, 'must be a boolean');
  return raw;
};

const strategy: Reader<WarmerStrategy> = (raw, field) => {
  const options = Object.values(WarmerStrategy);
  if (!options.includes(raw as WarmerStrategy)) throw new FieldError(field, `must be one of ${options.join(', ')}`);
  return raw as WarmerStrategy;
};

const list =
  <T>(item: Reader<T>, min: number, max: number): Reader<T[]> =>
  (raw, field) => {
    if (!Array.isArray(raw)) throw new FieldError(field, 'must be a list');
    if (raw.length < min || raw.length > max) throw new FieldError(field, `must have between ${min} and ${max} items`);
    return raw.map((entry, i) => item(entry, `${field}.${i}`));
  };

const email: Reader<string> = (raw, field) => {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value)) {
    throw new FieldError(field, 'must be an e-mail');
  }
  return value;
};

const object =
  <T extends object>(shape: { [K in keyof T]: Reader<T[K]> }): Reader<T> =>
  (raw, field) => {
    if (!isPlainObject(raw)) throw new FieldError(field || 'settings', 'must be an object');
    const pathOf = (key: string) => (field ? `${field}.${key}` : key);
    for (const key of Object.keys(raw)) {
      if (!Object.hasOwn(shape, key)) throw new FieldError(pathOf(key), 'unknown field');
    }
    const out = {} as T;
    for (const key of Object.keys(shape) as (keyof T & string)[]) out[key] = shape[key](raw[key], pathOf(key));
    return out;
  };

const percent = integer(0, 100);

const readSettings = object<WarmerEngineSettings>({
  enabled: bool,
  strategy,
  allowSameTenantPairs: bool,
  activeHours: object({
    startMinute: integer(0, 1439),
    endMinute: integer(0, 1440),
    weekdaysMask: integer(1, 127),
  }),
  turnsPerDialogue: range(integer(2, 20)),
  delays: object({
    readSeconds: range(integer(1, 3600)),
    replySeconds: range(integer(1, 7200)),
    typingCharsPerSecond: range(decimal(0.5, 50)),
    betweenDialoguesMinutes: range(integer(1, 1440)),
  }),
  phases: list(
    object<WarmerPhaseSettings>({
      untilDay: (raw, field) => (raw === null ? null : integer(1, 365)(raw, field)),
      messagesPerDay: range(integer(1, 500)),
      newPartnersPerDay: integer(1, 100),
      mediaPercent: percent,
    }),
    1,
    10,
  ),
  maxDialoguesPerPairPerDay: integer(1, 20),
  timeouts: object({
    deliverySeconds: integer(30, 86_400),
    replySeconds: integer(60, 86_400),
    sendingSeconds: integer(60, 3600),
  }),
  breaker: object({
    consecutiveFailures: integer(1, 50),
    minDeliveryRate: decimal(0, 1),
    openMinutes: integer(1, 10_080),
    rateLimitOpenMinutes: integer(1, 10_080),
  }),
  globalBreaker: object({ openSharePercent: integer(1, 100), minNumbers: integer(1, 10_000) }),
  health: object({ reduceBelow: percent, pauseBelow: percent, reduceFactor: decimal(0.1, 1) }),
  content: object({ aiPercent: percent, aiDialoguesPerDay: integer(0, 10_000), maxChars: integer(20, 1000) }),
  media: object({ enabled: bool, maxBytes: integer(1024, 5_242_880) }),
  restriction: object({
    enabled: bool,
    windowMinutes: integer(15, 1440),
    minUndelivered: integer(1, 100),
    // Mínimo 2: falha com um parceiro só nunca acusa ninguém.
    minDistinctPeers: integer(2, 50),
    rateLimitsPerDay: integer(1, 50),
    sendRejections: integer(1, 50),
  }),
  notifications: object({
    enabled: bool,
    disconnectedMinutes: integer(1, 10_080),
    platformEmails: list(email, 0, 20),
  }),
  retentionDays: integer(1, 365),
});

/** Regras entre campos; o erro aponta o campo que o super admin deve corrigir. */
function assertConsistency(s: WarmerEngineSettings): void {
  if (s.activeHours.startMinute === s.activeHours.endMinute) {
    throw new FieldError('activeHours.endMinute', 'must be different from startMinute');
  }
  s.phases.forEach((phase, i) => {
    const field = `phases.${i}.untilDay`;
    const isLast = i === s.phases.length - 1;
    if (isLast !== (phase.untilDay === null)) {
      throw new FieldError(field, isLast ? 'last phase must have no end day' : 'only the last phase can have no end day');
    }
    const previous = s.phases[i - 1]?.untilDay;
    if (phase.untilDay !== null && typeof previous === 'number' && phase.untilDay <= previous) {
      throw new FieldError(field, 'must be greater than the previous phase');
    }
  });
  if (s.health.pauseBelow > s.health.reduceBelow) {
    throw new FieldError('health.pauseBelow', 'must not be greater than reduceBelow');
  }
  // Prazo menor que a própria espera sorteada abortaria conversa saudável.
  const slowestReply = s.delays.readSeconds[1] + s.delays.replySeconds[1];
  if (s.timeouts.replySeconds <= slowestReply) {
    throw new FieldError('timeouts.replySeconds', `must be greater than the slowest reply (${slowestReply})`);
  }
  // O prazo só conta com a janela aberta nas duas pontas: sem caber nela, a conversa sem resposta prenderia os dois números.
  const { startMinute, endMinute } = s.activeHours;
  const windowSeconds = ((endMinute - startMinute + 1440) % 1440 || 1440) * 60;
  const ofDay = s.timeouts.replySeconds % 86_400;
  if (Math.min(ofDay, 86_400 - ofDay) + 300 > windowSeconds) {
    throw new FieldError('timeouts.replySeconds', `must fit in the active hours (${windowSeconds})`);
  }
}

/** Valida a configuração completa (sem campo faltando nem desconhecido, sem coerção de tipo). */
export function validateEngineSettings(input: unknown): EngineSettingsValidation {
  try {
    const value = readSettings(input, '');
    assertConsistency(value);
    return { ok: true, value };
  } catch (err) {
    if (err instanceof FieldError) return { ok: false, field: err.field, message: err.message };
    throw err;
  }
}

/** Campo ausente vem do padrão e campo que deixou de existir é descartado; valor gravado fica como está. */
function overDefaults(defaults: unknown, saved: unknown): unknown {
  if (saved === undefined) return defaults;
  if (!isPlainObject(defaults) || !isPlainObject(saved)) return saved;
  return Object.fromEntries(Object.keys(defaults).map((key) => [key, overDefaults(defaults[key], saved[key])]));
}

/**
 * Leitura do valor gravado: linha de versão anterior é completada com os padrões; valor inválido
 * derruba a linha inteira para os padrões (motor desligado). Sempre devolve objeto novo.
 */
export function parseEngineSettings(json: unknown): WarmerEngineSettings {
  if (isPlainObject(json)) {
    const result = validateEngineSettings(overDefaults(DEFAULT_ENGINE_SETTINGS, json));
    if (result.ok) return result.value;
  }
  return structuredClone(DEFAULT_ENGINE_SETTINGS);
}
