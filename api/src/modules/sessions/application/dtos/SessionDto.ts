import type { SessionStatus } from '../../domain/enums/SessionStatus';
import type { SessionIngestionMode } from '../../domain/enums/SessionIngestionMode';

// ── Input DTOs ────────────────────────────────────────────────────────────────

export interface CreateSessionInputDto {
  name: string;
  engine?: string;
  declaredPhone?: string;
}

// ── Output DTOs ───────────────────────────────────────────────────────────────

export interface SessionItemDto {
  id: string;
  tenantId: string;
  name: string;
  engine: string;
  phone: string | null;
  declaredPhone: string | null;
  phoneMismatch: boolean;
  externalRef: string | null;
  status: SessionStatus;
  /** Pedido vivo sem lease vivo, com a adoção ligada (aditivo). */
  awaitingCapacity: boolean;
  /** `WARMER` = só de aquecimento: conecta e exclui, mas não aparece nos produtos. */
  ingestionMode: SessionIngestionMode;
  lastConnectedAt: string | null;
  lastDisconnectedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionStatusDto {
  sessionId: string;
  status: SessionStatus;
  phone: string | null;
  declaredPhone: string | null;
  phoneMismatch: boolean;
  lastConnectedAt: string | null;
  lastDisconnectedAt: string | null;
}

/**
 * Generic output for connect / reconnect actions.
 * qrCode and pairingCode will be populated once the engine is integrated.
 */
export interface SessionActionDto {
  sessionId: string;
  status: SessionStatus;
  qrCode?: string;
  pairingCode?: string;
}
