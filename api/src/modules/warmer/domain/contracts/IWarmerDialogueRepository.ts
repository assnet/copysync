import type { WarmerDialogue } from '../entities/WarmerEntities';
import type {
  WarmerAbortReason,
  WarmerDialogueSource,
  WarmerMessageKind,
  WarmerMessageStatus,
  WarmerStrategy,
} from '../enums/WarmerEnums';

export interface NewWarmerTurn {
  kind: WarmerMessageKind;
  body: string | null;
  mediaAssetId: string | null;
  typingMs: number;
}

export interface CreateWarmerDialogueInput {
  initiatorId: string;
  responderId: string;
  strategy: WarmerStrategy;
  source: WarmerDialogueSource;
  scriptId: string | null;
  /** Em ordem; o remetente alterna começando pelo iniciador. */
  turns: readonly NewWarmerTurn[];
  /** Vencimento do 1º turno; os demais ganham prazo quando o anterior é recebido. */
  firstDueAt: Date;
  now: Date;
  dayKey: string;
}

export interface WarmerAbortedDialogue {
  dialogueId: string;
  reason: WarmerAbortReason;
  initiatorId: string;
  responderId: string;
  /** Turno em que parou; null = não havia turno em aberto. */
  stoppedAt: { senderId: string; recipientId: string; messageId: string; status: WarmerMessageStatus } | null;
}

export interface AbortTimedOutInput {
  now: Date;
  /** Enviada até aqui e sem entrega → `DELIVERY_TIMEOUT`. */
  undeliveredSentBefore: Date;
  /**
   * Turno vencido e não enviado, ou entregue e não recebido, até aqui → `REPLY_TIMEOUT`. null = não avaliar: logo após
   * abrir a janela de horário, turno que venceu de madrugada ainda vai sair.
   */
  unansweredBefore: Date | null;
  /** Descanso mínimo dos dois lados. */
  nextPlanAt: Date;
}

export interface IWarmerDialogueRepository {
  /**
   * Conversa + turnos + par + contador de contato novo, numa transação com os dois números travados. null, sem efeito
   * algum, se um dos lados não está `ACTIVE`, tem disjuntor aberto ou já tem conversa em andamento.
   */
  create(input: CreateWarmerDialogueInput): Promise<WarmerDialogue | null>;
  /** Encerra as conversas em andamento dos números; turno já em envio termina, os demais viram `SKIPPED`. */
  abortRunning(input: {
    numberIds: readonly string[];
    reason: WarmerAbortReason;
    now: Date;
    nextPlanAt: Date | null;
  }): Promise<WarmerAbortedDialogue[]>;
  abortTimedOut(input: AbortTimedOutInput): Promise<WarmerAbortedDialogue[]>;
  /**
   * Roteiros a evitar, sem repetição: os `lastOfPair` últimos do par (qualquer data e sentido) e os de cada um dos dois
   * números desde `since`.
   */
  recentScriptIds(input: { numberIds: readonly [string, string]; since: Date; lastOfPair: number }): Promise<string[]>;
  /** Conversas com texto de IA iniciadas desde `since` (orçamento do dia). */
  countAiSince(since: Date): Promise<number>;
  /** Apaga um lote de conversas encerradas iniciadas antes de `before`, com as mensagens. O diário e os pares ficam. */
  purgeFinishedBefore(before: Date, limit: number): Promise<number>;
}
