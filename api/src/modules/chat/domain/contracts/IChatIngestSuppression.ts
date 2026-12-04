export interface ChatIngestSuppressionInput {
  sessionId: string;
  /** Telefone do outro lado em conversa 1:1. Ausente (grupo, recibo) = só a sessão decide. */
  peerPhone?: string | null;
}

/**
 * Conversa que o chat não deve ingerir por ser automática: nada é gravado nem publicado, nos dois
 * sentidos. Nunca lança: sem certeza, responde `false` (o chat não perde mensagem real).
 * Ausente na composição = nunca suprime.
 */
export interface IChatIngestSuppression {
  shouldSkip(input: ChatIngestSuppressionInput): Promise<boolean>;
}
