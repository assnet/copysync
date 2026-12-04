export interface WarmerSessionRef {
  id: string;
  name: string;
  /** Só dígitos com DDI; null = ainda não pareada. */
  phone: string | null;
  status: string;
  engine: string;
  /** `ingestionMode = WARMER`. */
  dedicated: boolean;
  lastDisconnectedAt: Date | null;
}

/** Sessões do tenant, sem as excluídas. */
export interface IWarmerSessionReader {
  /** Só WhatsApp. */
  listWhatsapp(tenantId: string): Promise<WarmerSessionRef[]>;
  /** Qualquer canal (o use case explica por que Telegram não entra). */
  findById(tenantId: string, sessionId: string): Promise<WarmerSessionRef | null>;
}
