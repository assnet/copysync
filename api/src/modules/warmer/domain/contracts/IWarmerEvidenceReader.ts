import type { DirectionDelivery } from '../services/restrictionDetector';

export interface WarmerSendRejections {
  /** Falhas de envio seguidas (sem nenhum envio certo no meio), da mais nova à mais antiga. Inclui as transitórias. */
  errorCodes: string[];
  messageIds: string[];
}

/** Evidência do detector de restrição (WARM-33): só contagens, ids e códigos. */
export interface IWarmerEvidenceReader {
  /**
   * Todos os sentidos com envio desde `from`, da plataforma inteira (entrada de `deliveryPeersOf`): a culpa depende de
   * como os parceiros vão com os demais. "Entregue" = recibo de entrega ou leitura OU recebimento na nossa sessão. "Sem entrega" só conta com o prazo vencido (`undeliveredBefore` = agora −
   * prazo) e se a sessão do destinatário está conectada, com lease vivo, desde antes do envio: fora do ar, nada gera confirmação.
   */
  deliveryStats(window: { from: Date; undeliveredBefore: Date }): Promise<DirectionDelivery[]>;
  /** Números com a sessão conectada e lease vivo agora (`UNREACHABLE_INBOUND` só vale para eles). */
  connectedNumberIds(numberIds: readonly string[]): Promise<Set<string>>;
  /** Falhas seguidas mais recentes do número desde `since`, no máximo `limit`. */
  consecutiveRejections(numberId: string, since: Date, limit: number): Promise<WarmerSendRejections>;
}
