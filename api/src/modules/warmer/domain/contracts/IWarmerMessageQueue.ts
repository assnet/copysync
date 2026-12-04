import type { WarmerMediaAsset, WarmerMessage, WarmerNumber } from '../entities/WarmerEntities';
import type { WarmerAbortReason } from '../enums/WarmerEnums';
import type { WarmerBreakerOutcome, WarmerBreakerTransition } from './IWarmerNumberRepository';

/** Turno pego para envio (`SENDING`); `claimToken` sempre preenchido. */
export interface WarmerSendJob {
  message: WarmerMessage & { claimToken: string };
  sender: WarmerNumber;
  recipient: WarmerNumber;
  asset: WarmerMediaAsset | null;
  /** Turno anterior ainda não lido: marcar como lido antes de digitar. Já saiu da fila de lidos. */
  pendingRead: { externalMessageId: string } | null;
}

/** Mensagem a marcar como lida no lado do destinatário. Já saiu da fila: falha não repete. */
export interface WarmerReadJob {
  messageId: string;
  tenantId: string;
  sessionId: string;
  /** Telefone de quem enviou (`remoteJid` de `markMessagesRead`). */
  senderPhone: string;
  externalMessageId: string;
}

export interface ConfirmWarmerSentInput {
  messageId: string;
  claimToken: string;
  externalMessageId: string;
  sentAt: Date;
  dayKey: string;
  breaker: WarmerBreakerTransition;
}

export interface FailWarmerSendInput {
  messageId: string;
  claimToken: string;
  /** `SKIPPED` = não chegou a tentar (sessão sumiu): não conta falha. */
  outcome: 'FAILED' | 'SKIPPED';
  errorCode: string;
  rateLimited: boolean;
  abortReason: WarmerAbortReason;
  /** Descanso mínimo dos dois lados. */
  nextPlanAt: Date;
  now: Date;
  dayKey: string;
  breaker: WarmerBreakerTransition;
}

export interface RejectWarmerSentInput {
  senderSessionId: string;
  externalMessageId: string;
  errorCode: string;
  abortReason: WarmerAbortReason;
  /** Descanso mínimo dos dois lados. */
  nextPlanAt: Date;
  now: Date;
  dayKey: string;
}

export interface FindWarmerInboundInput {
  recipientSessionId: string;
  senderPhone: string;
  externalMessageId: string | null;
  body: string | null;
}

export interface WarmerInboundMatch {
  message: WarmerMessage;
  /** Próximo turno (do destinatário); null = era o último. */
  next: WarmerMessage | null;
}

export interface ConfirmWarmerReceivedInput {
  messageId: string;
  inboundExternalId: string | null;
  receivedAt: Date;
  dayKey: string;
  readDueAt: Date;
  /** Vencimento do próximo turno, se houver. */
  nextDueAt: Date;
  /** Descanso de cada lado, aplicado quando a conversa termina. */
  restUntil: { sender: Date; recipient: Date };
}

/**
 * `DUPLICATE` = já recebida, nada mudou · `SCHEDULED` = próximo turno agendado · `FINISHED` = conversa concluída ·
 * `RECORDED` = recebida depois de a conversa ter sido encerrada.
 */
export type WarmerReceivedOutcome = 'DUPLICATE' | 'SCHEDULED' | 'FINISHED' | 'RECORDED';

export interface WarmerReceiptInput {
  senderSessionId: string;
  externalMessageId: string;
  /** `READ` implica entregue. */
  kind: 'DELIVERED' | 'READ';
  at: Date;
  dayKey: string;
}

export interface CloseStuckInput {
  claimedBefore: Date;
  now: Date;
  dayKey: string;
  nextPlanAt: Date;
}

export interface CloseStuckResult {
  /** Fechados como `FAILED`; a conversa foi encerrada (`STUCK`). */
  failed: { messageId: string; senderId: string }[];
  /** O destinatário confirmou: viraram `SENT` e a conversa segue. */
  recovered: number;
}

/**
 * Fila de turnos em tabela. Cada linha é pega uma única vez e nunca reenviada; só o dono do claim (token) confirma ou
 * falha. No máximo um turno em `SENDING` por número (índice único parcial).
 */
export interface IWarmerMessageQueue {
  /** Há o que fazer? Uma leitura só, sem trava (tick ocioso do executor); envios contados até `limit`. */
  countDue(workerId: string, now: Date, limit: number): Promise<{ sends: number; hasReads: boolean }>;
  /** Próximo turno vencido de sessão conectada com lease vivo de `workerId`. A janela de horário é de quem chama. */
  claimDueSend(workerId: string, now: Date): Promise<WarmerSendJob | null>;
  /** Rechecar depois do "digitando": ainda é meu, conversa em andamento, os dois lados ativos e o lease ainda meu. */
  canStillSend(messageId: string, claimToken: string, workerId: string): Promise<boolean>;
  /** Id pré-gerado (mídia), gravado antes do envio para o recibo rápido casar. */
  attachExternalId(messageId: string, claimToken: string, externalMessageId: string): Promise<boolean>;
  /**
   * Devolve o turno para a fila com novo prazo (janela fechou ou motor desligado durante o "digitando"). Só antes de
   * qualquer envio: false, sem efeito, se o claim não é meu, já há id externo ou a conversa não está em andamento.
   */
  releaseSend(input: { messageId: string; claimToken: string; dueAt: Date }): Promise<boolean>;
  /** `SENT` + diário + dia ativo + disjuntor. null = o claim não é mais meu. */
  confirmSent(input: ConfirmWarmerSentInput): Promise<WarmerBreakerOutcome | null>;
  /** `FAILED`/`SKIPPED` + conversa encerrada + diário + disjuntor. null = o claim não é mais meu. */
  failSend(input: FailWarmerSendInput): Promise<WarmerBreakerOutcome | null>;
  /**
   * O canal recusou depois de aceitar: `FAILED` + conversa encerrada + diário (sai de `sent`, entra em `failed`).
   * Devolve quem enviou. null = id desconhecido, turno já encerrado ou mensagem que chegou.
   */
  rejectSent(input: RejectWarmerSentInput): Promise<{ senderId: string } | null>;

  /** Lidos vencidos de sessões com lease vivo de `workerId`. */
  claimDueRead(workerId: string, now: Date, limit: number): Promise<WarmerReadJob[]>;

  /**
   * Casa pelo id (dos dois lados); sem id conhecido, pelo turno em aberto do par (inclui `SENDING`: o recebimento pode
   * chegar antes da confirmação do envio), conferindo o texto. null = não é do motor.
   */
  findInbound(input: FindWarmerInboundInput): Promise<WarmerInboundMatch | null>;
  /** Recebida (prova a entrega: conta `delivered` do remetente se o recibo ainda não contou) + próximo turno ou fim da conversa + diário. Idempotente. */
  confirmReceived(input: ConfirmWarmerReceivedInput): Promise<WarmerReceivedOutcome>;
  /** Recibo do remetente + diário (`delivered` e `read` somam uma vez por mensagem, em qualquer ordem). false = não é do motor ou já registrado. */
  recordReceipt(input: WarmerReceiptInput): Promise<boolean>;

  closeStuck(input: CloseStuckInput): Promise<CloseStuckResult>;
}
