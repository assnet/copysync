import type { SessionStatus } from '@/types/api.types';

/** Contrato de `/admin/warmer/*`. Datas em ISO 8601; campo `| null` vem sempre presente. */

/** Estado já resolvido pela API (a precedência entre pausa, restrição, queda e proteção é dela). */
export type WarmerNumberState =
  | 'WARMING'
  | 'WAITING'
  | 'PROTECTED'
  | 'DISCONNECTED'
  | 'PHONE_CHANGED'
  | 'RESTRICTED'
  | 'PAUSED';

/** Só o admin vê número removido. */
export type WarmerAdminNumberState = WarmerNumberState | 'REMOVED';

export type WarmerNumberStatus = 'ACTIVE' | 'PAUSED' | 'REMOVED';
export type WarmerPauseReason = 'USER' | 'PROTECTION' | 'RESTRICTION' | 'PLAN_LIMIT' | 'ADMIN';
export type WarmerBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
export type WarmerBreakerReason = 'SEND_FAILURES' | 'RATE_LIMIT' | 'SESSION_LOGGED_OUT' | 'LOW_DELIVERY' | 'TRIAL_FAILED';
export type WarmerRestrictionSignal =
  | 'SESSION_FORBIDDEN'
  | 'UNDELIVERED_OUTBOUND'
  | 'UNREACHABLE_INBOUND'
  | 'RATE_LIMIT_REPEATED'
  | 'SEND_REJECTED';

export interface WarmerDailyCounters {
  sent: number;
  received: number;
  delivered: number;
  read: number;
  failed: number;
  rateLimited: number;
  disconnects: number;
  newPartners: number;
}

/** Par "conversou" quando os dois lados enviaram. */
export interface WarmerCoverage {
  percent: number;
  talkedPairs: number;
  possiblePairs: number;
}

// ── Visão geral ───────────────────────────────────────────────────────────────

export interface WarmerEngineState {
  /** Chave geral das configurações. */
  enabled: boolean;
  /** Jobs do ambiente: `false` = nada roda mesmo com a chave ligada. */
  jobsEnabled: boolean;
  withinActiveHours: boolean;
}

/** `day` = AAAA-MM-DD em America/Sao_Paulo. */
export type WarmerTrendDay = { day: string } & WarmerDailyCounters;

export interface WarmerAdminOverview {
  engine: WarmerEngineState;
  numbers: { active: number; paused: number; connected: number; breakersOpen: number; restrictionsOpen: number };
  today: {
    dialogues: { running: number; done: number; aborted: number };
    messages: WarmerDailyCounters;
    /** 0–100 com uma casa; `null` = nada enviado. */
    deliveryPercent: number | null;
  };
  /** Últimos 30 dias. */
  coverage: WarmerCoverage;
  /** 14 dias em ordem crescente, sem buraco. */
  trend: WarmerTrendDay[];
}

// ── Números ───────────────────────────────────────────────────────────────────

export interface WarmerAdminNumber {
  id: string;
  tenantId: string;
  tenantName: string;
  sessionId: string;
  sessionName: string;
  sessionStatus: SessionStatus;
  /** Só dígitos com DDI. */
  phone: string;
  dedicated: boolean;
  status: WarmerNumberStatus;
  state: WarmerAdminNumberState;
  pauseReason: WarmerPauseReason | null;
  day: number;
  phase: number;
  enrolledAt: string;
  /** 0–100; `null` = ainda sem dados. */
  healthScore: number | null;
  breaker: {
    state: WarmerBreakerState;
    /** Código novo da API não quebra a tela: rótulo por `warmerBreakerReasonLabel`. */
    reason: WarmerBreakerReason | (string & {}) | null;
    until: string | null;
    consecutiveFailures: number;
  };
  ownerWorkerId: string | null;
  nextPlanAt: string | null;
  today: WarmerDailyCounters;
  openRestriction: { signal: WarmerRestrictionSignal; detectedAt: string } | null;
}

export interface WarmerAdminNumberPage {
  items: WarmerAdminNumber[];
  nextCursor: string | null;
}

export interface WarmerAdminNumberDetail {
  number: WarmerAdminNumber;
  last7Days: WarmerDailyCounters;
}

/** Filtro vazio (`undefined` ou `''`) não vai na query. */
export interface WarmerNumberFilters {
  tenantId?: string;
  status?: WarmerNumberStatus | '';
  pauseReason?: WarmerPauseReason | '';
  breakerState?: WarmerBreakerState | '';
  /** Conta, sessão ou telefone (até 100 caracteres). */
  search?: string;
}

export type WarmerNumberAction = 'PAUSE' | 'RESUME' | 'REMOVE' | 'REARM' | 'RESUME_AFTER_RESTRICTION';

// ── Trocas ────────────────────────────────────────────────────────────────────

export type WarmerStrategy = 'RING' | 'COVERAGE' | 'AFFINITY';
export type WarmerExchangeSource = 'SCRIPT' | 'AI';
export type WarmerExchangeStatus = 'RUNNING' | 'DONE' | 'ABORTED';
export type WarmerAbortReason =
  | 'SEND_FAILED'
  | 'DELIVERY_TIMEOUT'
  | 'REPLY_TIMEOUT'
  | 'SESSION_DOWN'
  | 'NUMBER_UNAVAILABLE'
  | 'RESTRICTION'
  | 'STUCK';

export interface WarmerExchangeParty {
  numberId: string;
  tenantName: string;
  sessionName: string;
  phone: string;
}

export interface WarmerExchange {
  id: string;
  initiator: WarmerExchangeParty;
  responder: WarmerExchangeParty;
  strategy: WarmerStrategy;
  source: WarmerExchangeSource;
  status: WarmerExchangeStatus;
  abortReason: WarmerAbortReason | null;
  /** Planejados. */
  turns: number;
  sent: number;
  received: number;
  startedAt: string;
  finishedAt: string | null;
}

export interface WarmerExchangePage {
  items: WarmerExchange[];
  nextCursor: string | null;
}

export interface WarmerExchangeFilters {
  status?: WarmerExchangeStatus | '';
  numberId?: string;
  from?: string;
  to?: string;
}

export type WarmerMessageKind = 'TEXT' | 'IMAGE' | 'VOICE' | 'STICKER';
export type WarmerMessageStatus = 'PLANNED' | 'DUE' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED';

export interface WarmerExchangeMessage {
  id: string;
  turn: number;
  /** Id de número: casar com `initiator`/`responder`. */
  senderId: string;
  recipientId: string;
  kind: WarmerMessageKind;
  body: string | null;
  status: WarmerMessageStatus;
  dueAt: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  receivedAt: string | null;
  readAt: string | null;
  errorCode: string | null;
}

/** `messages` em ordem de `turn`. */
export type WarmerExchangeDetail = WarmerExchange & { messages: WarmerExchangeMessage[] };

// ── Mapa ──────────────────────────────────────────────────────────────────────

export type WarmerMapWindow = '24h' | '7d' | '30d';

export interface WarmerMapNode {
  id: string;
  tenantId: string;
  tenantName: string;
  sessionName: string;
  phone: string;
  dedicated: boolean;
  state: WarmerNumberState;
  pauseReason: WarmerPauseReason | null;
  day: number;
  phase: number;
  healthScore: number | null;
  ownerWorkerId: string | null;
  restriction: { signal: WarmerRestrictionSignal; detectedAt: string } | null;
  /** Na janela. */
  sent: number;
  received: number;
  partners: number;
  /** Falhas dos dias de calendário tocados pela janela. */
  failed: number;
}

export interface WarmerMapVolume {
  sent: number;
  delivered: number;
}

/** Uma ligação por par; sem ligação = nenhum dos dois enviou na janela. */
export interface WarmerMapLink {
  aId: string;
  bId: string;
  aToB: WarmerMapVolume;
  bToA: WarmerMapVolume;
}

export interface WarmerExchangeMap {
  window: WarmerMapWindow;
  from: string;
  to: string;
  focus: string | null;
  /** Até 60, do mais ativo ao menos; com foco, o número focado vem primeiro. */
  nodes: WarmerMapNode[];
  links: WarmerMapLink[];
  /** Cobertura e totais são do conjunto inteiro, mesmo com corte ou foco. */
  coverage: WarmerCoverage;
  totals: WarmerMapVolume;
  hiddenNodes: number;
}

// ── Restrições ────────────────────────────────────────────────────────────────

export interface WarmerRestriction {
  id: string;
  numberId: string;
  tenantId: string;
  tenantName: string;
  sessionName: string;
  phone: string;
  signal: WarmerRestrictionSignal;
  /** Só contagens, ids e códigos. */
  evidence: Record<string, unknown>;
  detectedAt: string;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  /** null com `resolvedByUserId` = usuário apagado; sem ele = sistema. */
  resolvedByName: string | null;
  resolution: 'RESUMED' | 'REMOVED' | null;
}

export interface WarmerRestrictionPage {
  items: WarmerRestriction[];
  nextCursor: string | null;
}

export interface WarmerRestrictionFilters {
  open?: boolean;
  numberId?: string;
}

// ── Configurações (mesma forma de `engineSettings.ts` da API) ─────────────────

/** Faixa inclusiva [mínimo, máximo]. */
export type NumericRange = [number, number];

export interface WarmerPhaseSettings {
  /** Inclusivo; só a última fase é `null` (manutenção). */
  untilDay: number | null;
  messagesPerDay: NumericRange;
  newPartnersPerDay: number;
  mediaPercent: number;
}

export interface WarmerEngineSettings {
  enabled: boolean;
  strategy: WarmerStrategy;
  allowSameTenantPairs: boolean;
  /** Minutos e dias em America/Sao_Paulo; bit 0 = domingo; fim < início cruza a meia-noite. */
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
  /** `minDeliveryRate` de 0 a 1. */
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

export interface WarmerSettingsResponse {
  settings: WarmerEngineSettings;
  defaults: WarmerEngineSettings;
  /** `null` = nunca gravada. */
  updatedAt: string | null;
  updatedById: string | null;
}

export interface UpdateWarmerSettingsInput {
  settings: WarmerEngineSettings;
  expectedUpdatedAt: string | null;
}

// ── Números extras, roteiros e mídia ──────────────────────────────────────────

/** Conta achada pela busca do super admin. */
export interface WarmerTenantMatch {
  id: string;
  name: string;
  slug: string;
  /** Situação da conta, não do Aquecedor. */
  status: 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
  productActive: boolean;
  planSlug: string | null;
}

export interface WarmerTenantExtraNumbers {
  tenantId: string;
  tenantName: string;
  tenantStatus: WarmerTenantMatch['status'];
  productActive: boolean;
  /** Último plano do Aquecedor, mesmo suspenso; null = nunca liberado. */
  planSlug: string | null;
  /** Quem ligou o produto: suporte ou cobrança; null = conta sem linha do produto. Ausente em API antiga. */
  source?: 'ADMIN' | 'BILLING' | null;
  planNumbers: number;
  extraNumbers: number;
  slots: { used: number; limit: number };
}

/** `turns[i]` = variantes do turno; a variante k responde à variante k do turno anterior. */
export interface WarmerScript {
  id: string;
  title: string;
  turns: string[][];
  enabled: boolean;
  updatedById: string | null;
  updatedAt: string;
}

export interface CreateWarmerScriptInput {
  title: string;
  turns: string[][];
  enabled?: boolean;
}
export type UpdateWarmerScriptInput = Partial<CreateWarmerScriptInput>;

/** `meta.reason` do 400 de texto reprovado. */
export type WarmerScriptTextIssue = 'LINK' | 'PHONE' | 'EMAIL' | 'TOO_LONG' | 'EMPTY';

export type WarmerMediaKind = 'IMAGE' | 'VOICE' | 'STICKER';

export interface WarmerMediaAsset {
  id: string;
  kind: WarmerMediaKind;
  url: string | null;
  mimeType: string;
  sizeBytes: number;
  enabled: boolean;
  createdAt: string;
}
