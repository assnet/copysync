import type { WarmerDailyCounters, WarmerDialogue, WarmerMessage, WarmerNumber } from '../entities/WarmerEntities';
import type {
  WarmerBreakerState,
  WarmerDialogueStatus,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionSignal,
} from '../enums/WarmerEnums';

export interface WarmerAdminOverview {
  numbers: {
    active: number;
    paused: number;
    /** `ACTIVE` com sessão conectada e lease vivo. */
    connected: number;
    breakersOpen: number;
    restrictionsOpen: number;
  };
  /** Conversas iniciadas desde o começo do dia. */
  dialoguesToday: { running: number; done: number; aborted: number };
  messagesToday: WarmerDailyCounters;
}

export interface WarmerAdminNumberRow {
  number: WarmerNumber;
  tenantName: string;
  sessionName: string;
  sessionStatus: string;
  /** Telefone atual da sessão; diferente de `number.phone` = pareada com outro chip (o motor não a usa). */
  sessionPhone: string | null;
  /** Worker com lease vivo; null = sem dono. */
  ownerWorkerId: string | null;
  today: WarmerDailyCounters;
  openRestriction: { signal: WarmerRestrictionSignal; detectedAt: Date } | null;
}

export interface WarmerAdminNumberFilter {
  tenantId?: string;
  /** Sem filtro de estado, removidos ficam fora. */
  status?: WarmerNumberStatus;
  pauseReason?: WarmerPauseReason;
  breakerState?: WarmerBreakerState;
  /** Trecho do nome da conta, da sessão ou do telefone. */
  search?: string;
}

export interface WarmerAdminNumberKey {
  enrolledAt: Date;
  id: string;
}

export interface WarmerExchangeParty {
  numberId: string;
  tenantName: string;
  sessionName: string;
  phone: string;
}

export interface WarmerExchangeRow {
  dialogue: WarmerDialogue;
  initiator: WarmerExchangeParty;
  responder: WarmerExchangeParty;
  sent: number;
  received: number;
}

export interface WarmerExchangeFilter {
  status?: WarmerDialogueStatus;
  /** Conversas em que o número participa, de qualquer lado. */
  numberId?: string;
  from?: Date;
  to?: Date;
}

export interface WarmerExchangeKey {
  startedAt: Date;
  id: string;
}

/** Leituras do painel do super admin, de todas as contas. Nunca usar em rota de tenant. */
export interface IWarmerAdminReader {
  overview(input: { dayKey: string; dayStart: Date }): Promise<WarmerAdminOverview>;
  /** Do habilitado mais recente ao mais antigo, keyset. */
  listNumbers(
    filter: WarmerAdminNumberFilter,
    after: WarmerAdminNumberKey | null,
    limit: number,
    dayKey: string,
  ): Promise<WarmerAdminNumberRow[]>;
  /** Linhas dos números pedidos (nós do mapa, detalhe), inclusive removidos. Sem ordem garantida. */
  findNumbers(numberIds: readonly string[], dayKey: string): Promise<WarmerAdminNumberRow[]>;
  /** Ids dos números não removidos (pares possíveis do mapa). */
  listEnrolledIds(): Promise<string[]>;
  /** Da conversa mais recente à mais antiga, keyset. */
  listExchanges(filter: WarmerExchangeFilter, after: WarmerExchangeKey | null, limit: number): Promise<WarmerExchangeRow[]>;
  findExchange(dialogueId: string): Promise<(WarmerExchangeRow & { messages: WarmerMessage[] }) | null>;
}
