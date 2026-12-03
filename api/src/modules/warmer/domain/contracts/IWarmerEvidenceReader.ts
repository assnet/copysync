/** Entrega de um sentido na janela. Entregue = recibo do remetente OU recebimento confirmado pelo destinatário. */
export interface WarmerDeliveryStat {
  senderId: string;
  recipientId: string;
  delivered: number;
  /** Enviadas há mais que o prazo de entrega e ainda sem confirmação. */
  undelivered: number;
  /** Até 10 ids, das mais novas (evidência). */
  undeliveredMessageIds: string[];
}

export interface WarmerSendRejections {
  /** Falhas de envio seguidas (sem nenhum envio certo no meio), das mais novas às mais antigas. */
  errorCodes: string[];
  messageIds: string[];
}

/** Evidência do detector de restrição (WARM-33): só contagens, ids e códigos. */
export interface IWarmerEvidenceReader {
  /**
   * Todos os sentidos com mensagem enviada em `[from, now]`, da plataforma inteira: a culpa depende de como os
   * parceiros vão com os demais. `undeliveredBefore` = agora − prazo de entrega.
   */
  deliveryStats(window: { from: Date; undeliveredBefore: Date }): Promise<WarmerDeliveryStat[]>;
  /** Números com a sessão conectada e lease vivo agora (`UNREACHABLE_INBOUND` só vale para eles). */
  connectedNumberIds(numberIds: readonly string[]): Promise<Set<string>>;
  /** Falhas seguidas mais recentes do número desde `since`, no máximo `limit`. */
  consecutiveRejections(numberId: string, since: Date, limit: number): Promise<WarmerSendRejections>;
}
