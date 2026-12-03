/** Valores idênticos aos gravados no banco (colunas texto). */

export enum WarmerNumberStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  REMOVED = 'REMOVED',
}

export enum WarmerPauseReason {
  USER = 'USER',
  /** Nota de saúde crítica. O disjuntor aberto não pausa: usa `breakerState`. */
  PROTECTION = 'PROTECTION',
  /** Detector de restrição: só volta por decisão humana. */
  RESTRICTION = 'RESTRICTION',
  PLAN_LIMIT = 'PLAN_LIMIT',
  ADMIN = 'ADMIN',
}

export enum WarmerBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export enum WarmerStrategy {
  RING = 'RING',
  COVERAGE = 'COVERAGE',
  AFFINITY = 'AFFINITY',
}

export enum WarmerDialogueSource {
  SCRIPT = 'SCRIPT',
  AI = 'AI',
}

export enum WarmerDialogueStatus {
  RUNNING = 'RUNNING',
  DONE = 'DONE',
  ABORTED = 'ABORTED',
}

export enum WarmerAbortReason {
  SEND_FAILED = 'SEND_FAILED',
  DELIVERY_TIMEOUT = 'DELIVERY_TIMEOUT',
  REPLY_TIMEOUT = 'REPLY_TIMEOUT',
  SESSION_DOWN = 'SESSION_DOWN',
  NUMBER_UNAVAILABLE = 'NUMBER_UNAVAILABLE',
  RESTRICTION = 'RESTRICTION',
  STUCK = 'STUCK',
}

export enum WarmerMessageKind {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  VOICE = 'VOICE',
  STICKER = 'STICKER',
}

export enum WarmerMessageStatus {
  /** Turno futuro: ganha `dueAt` quando o anterior é recebido. */
  PLANNED = 'PLANNED',
  DUE = 'DUE',
  SENDING = 'SENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED',
}

export enum WarmerRestrictionSignal {
  SESSION_FORBIDDEN = 'SESSION_FORBIDDEN',
  UNDELIVERED_OUTBOUND = 'UNDELIVERED_OUTBOUND',
  UNREACHABLE_INBOUND = 'UNREACHABLE_INBOUND',
  RATE_LIMIT_REPEATED = 'RATE_LIMIT_REPEATED',
  SEND_REJECTED = 'SEND_REJECTED',
}

export enum WarmerRestrictionResolution {
  RESUMED = 'RESUMED',
  REMOVED = 'REMOVED',
}

export enum WarmerNotificationKind {
  PAUSED = 'PAUSED',
  DISCONNECTED = 'DISCONNECTED',
  RESTRICTION = 'RESTRICTION',
}

export enum WarmerNotificationAudience {
  TENANT = 'TENANT',
  PLATFORM = 'PLATFORM',
}
