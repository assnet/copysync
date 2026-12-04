import type {
  WarmerAbortReason,
  WarmerDialogueSource,
  WarmerDialogueStatus,
  WarmerMessageKind,
  WarmerMessageStatus,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionResolution,
  WarmerRestrictionSignal,
  WarmerStrategy,
} from '../enums/WarmerEnums';
import type { BreakerSnapshot } from '../services/circuitBreaker';
import type { RestrictionEvidence } from '../services/restrictionDetector';

/** Sessão habilitada no módulo. */
export interface WarmerNumber extends BreakerSnapshot {
  id: string;
  tenantId: string;
  sessionId: string;
  /** Só dígitos com DDI, igual a `Session.phone` no momento da habilitação. */
  phone: string;
  /** Sessão `ingestionMode = WARMER` (só para aquecer). */
  dedicated: boolean;
  status: WarmerNumberStatus;
  /** Em `REMOVED` guarda o motivo da última pausa. */
  pauseReason: WarmerPauseReason | null;
  enrolledAt: Date;
  /** Dias com ao menos um envio, incluindo o atual (soma no 1º envio do dia). */
  activeDays: number;
  lastActiveDayKey: string | null;
  /** Antes disso o planejador não abre conversa para o número. */
  nextPlanAt: Date | null;
  /** Conversas que já iniciou na vida (`round` do anel). */
  dialoguesInitiated: number;
  breakerOpenedAt: Date | null;
  healthScore: number | null;
  healthAt: Date | null;
  removedAt: Date | null;
}

export interface WarmerDialogue {
  id: string;
  pairId: string;
  initiatorId: string;
  responderId: string;
  strategy: WarmerStrategy;
  source: WarmerDialogueSource;
  scriptId: string | null;
  /** Total de turnos planejados. */
  turns: number;
  status: WarmerDialogueStatus;
  abortReason: WarmerAbortReason | null;
  startedAt: Date;
  finishedAt: Date | null;
}

/** Um turno. Ímpar/par alterna o remetente; `turn` começa em 0 (iniciador). */
export interface WarmerMessage {
  id: string;
  dialogueId: string;
  turn: number;
  senderId: string;
  recipientId: string;
  senderSessionId: string;
  recipientSessionId: string;
  kind: WarmerMessageKind;
  body: string | null;
  mediaAssetId: string | null;
  status: WarmerMessageStatus;
  dueAt: Date | null;
  typingMs: number;
  claimToken: string | null;
  claimedAt: Date | null;
  /** Id visto pelo remetente. */
  externalMessageId: string | null;
  /** Id visto pelo destinatário (pode ser outro); é o que vai em `markMessagesRead`. */
  inboundExternalId: string | null;
  sentAt: Date | null;
  /** Chegou: recibo de entrega ou de leitura, ou recebimento confirmado pela nossa sessão do destinatário. */
  deliveredAt: Date | null;
  receivedAt: Date | null;
  /** Quando o destinatário deve marcar como lida; null = nada pendente. */
  readDueAt: Date | null;
  readAt: Date | null;
  errorCode: string | null;
  createdAt: Date;
}

/** Contadores de um número em um dia (`dayKey` = AAAA-MM-DD em America/Sao_Paulo). */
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

export interface WarmerNumberDaily extends WarmerDailyCounters {
  numberId: string;
  dayKey: string;
  healthScore: number | null;
}

/**
 * Roteiro da plataforma. Cada turno é uma lista de variantes na mesma ordem: sorteia-se UM índice por conversa e usa-se
 * a variante dele em todos os turnos (`variants[i % variants.length]`), senão a conversa perde o sentido.
 */
export interface WarmerScript {
  id: string;
  title: string;
  turns: string[][];
  enabled: boolean;
  updatedById: string | null;
  updatedAt: Date;
}

export type WarmerMediaKind = Exclude<WarmerMessageKind, WarmerMessageKind.TEXT>;

export interface WarmerMediaAsset {
  id: string;
  kind: WarmerMediaKind;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  enabled: boolean;
  createdById: string | null;
  createdAt: Date;
}

export interface WarmerTermAcceptance {
  tenantId: string;
  noticeVersion: string;
  acceptedByUserId: string;
  acceptedAt: Date;
}

export interface WarmerRestrictionEvent {
  id: string;
  numberId: string;
  tenantId: string;
  signal: WarmerRestrictionSignal;
  evidence: RestrictionEvidence;
  detectedAt: Date;
  resolvedAt: Date | null;
  /** null com `resolvedAt` preenchido = resolvido pelo sistema (sessão excluída). */
  resolvedByUserId: string | null;
  resolution: WarmerRestrictionResolution | null;
}
