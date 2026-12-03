import type { ExchangeTotal } from '../services/exchangeMap';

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

export interface IWarmerPairRepository {
  /** Só pares com os dois lados em `numberIds`; par que nunca conversou não aparece. */
  listHistory(numberIds: readonly string[], dayStart: Date): Promise<WarmerPairHistory[]>;
  /** Totais por sentido das mensagens enviadas em `[from, to)`, do conjunto inteiro (entrada de `buildExchangeMap`). */
  directionTotals(window: { from: Date; to: Date }): Promise<ExchangeTotal[]>;
}
