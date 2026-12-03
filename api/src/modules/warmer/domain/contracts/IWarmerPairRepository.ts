/** Histórico do par; ids em ordem crescente (`lowNumberId < highNumberId`). */
export interface WarmerPairHistory {
  lowNumberId: string;
  highNumberId: string;
  /** Conversas iniciadas na vida, inclusive encerradas antes do fim. */
  dialogues: number;
  /** Início da última conversa. */
  lastDialogueAt: Date | null;
  /** Iniciadas desde `dayStart`. */
  dialoguesToday: number;
}

/** Mensagens enviadas em um sentido na janela. */
export interface WarmerDirectionTotal {
  senderId: string;
  recipientId: string;
  sent: number;
  delivered: number;
}

export interface IWarmerPairRepository {
  /** Só pares com os dois lados em `numberIds`; par que nunca conversou não aparece. */
  listHistory(numberIds: readonly string[], dayStart: Date): Promise<WarmerPairHistory[]>;
  /** Totais por sentido de mensagens enviadas em `[from, to)`; com `focusNumberId`, só as dele. */
  directionTotals(window: { from: Date; to: Date; focusNumberId?: string }): Promise<WarmerDirectionTotal[]>;
}
