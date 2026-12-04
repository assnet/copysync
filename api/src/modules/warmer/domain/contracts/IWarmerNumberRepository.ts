import type { Session } from '../../../sessions/domain/entities/Session';
import type { DedicatedSessionCreateData } from '../../../sessions/domain/contracts/ISessionRepository';
import type { WarmerDailyCounters, WarmerNumber } from '../entities/WarmerEntities';
import type { WarmerAbortReason, WarmerPauseReason } from '../enums/WarmerEnums';
import type { BreakerSnapshot } from '../services/circuitBreaker';

/** Espera entre entrar no conjunto e a 1ª conversa: o chat relê a lista de supressão a cada 60 s. */
export const WARMER_ENTRY_REST_MS = 120_000;

/**
 * `used` = sessões dedicadas não excluídas (inclusive ainda sem conectar) + números não dedicados não removidos.
 * Remover o número de uma sessão dedicada NÃO libera a vaga: só excluir a sessão libera.
 */
export interface WarmerSlotUsage {
  used: number;
  /** Números `ACTIVE`. */
  active: number;
}

export interface EnableWarmerNumberInput {
  tenantId: string;
  sessionId: string;
  now: Date;
}

/** Encerramento das conversas em andamento junto com a mudança de estado. */
export interface WarmerAbortPolicy {
  reason: WarmerAbortReason;
  /** Descanso mínimo dos dois lados das conversas encerradas; null = não mexe. */
  nextPlanAt: Date | null;
}

export interface PauseWarmerNumberInput {
  tenantId: string;
  numberId: string;
  reason: WarmerPauseReason;
  abort: WarmerAbortPolicy;
  /** Número já pausado por um destes motivos troca para `reason` (trava do super admin). Ausente = só pausa ativo. */
  overrideReasons?: readonly WarmerPauseReason[];
  now: Date;
}

export interface ResumeWarmerNumberInput {
  tenantId: string;
  numberId: string;
  /** Só retoma se o motivo atual da pausa estiver aqui (o cliente não retoma `ADMIN`; `RESTRICTION` tem caminho próprio). */
  allowedReasons: readonly WarmerPauseReason[];
  now: Date;
}

export interface RemoveWarmerNumberInput {
  tenantId: string;
  numberId: string;
  /** Quem removeu; fecha a restrição aberta como `REMOVED`. null = sistema. */
  actorUserId: string | null;
  now: Date;
}

/** `nextBreaker` aplicado com a linha travada; devolver o mesmo objeto = não muda. */
export type WarmerBreakerTransition = (current: BreakerSnapshot) => BreakerSnapshot;

export interface WarmerBreakerOutcome {
  number: WarmerNumber;
  /** Esta gravação abriu o disjuntor (avisar uma vez). */
  opened: boolean;
}

/** Número apto a conversar agora, com os contadores do dia. */
export interface WarmerPlannableNumber extends WarmerNumber {
  ownerWorkerId: string;
  today: Pick<WarmerDailyCounters, 'sent' | 'newPartners'>;
}

/** Entrada de `shouldTripGlobalBreaker`. Restrição no período conta como ativo e como aberto (o número já está pausado). */
export interface WarmerGlobalBreakerStats {
  activeNumbers: number;
  openedInLastHour: number;
}

export interface WarmerDisconnectedNumber {
  number: WarmerNumber;
  sessionName: string;
  disconnectedAt: Date;
}

export interface WarmerSuppressionEntry {
  sessionId: string;
  /** null = sessão dedicada ainda sem número habilitado. */
  phone: string | null;
  active: boolean;
  dedicated: boolean;
}

/** Sessão dedicada conectada que nunca teve número (nem removido: o que o cliente removeu não volta sozinho). */
export interface WarmerDedicatedSession {
  tenantId: string;
  sessionId: string;
  phone: string;
}

/**
 * Métodos com `tenantId` filtram por ele (outra conta = não existe); os demais são do motor/super admin.
 * Habilitar e retomar marcam `nextPlanAt` ≥ agora + `WARMER_ENTRY_REST_MS`.
 */
export interface IWarmerNumberRepository {
  /** Não removidos, do mais antigo ao mais novo. */
  listByTenant(tenantId: string): Promise<WarmerNumber[]>;
  findById(tenantId: string, numberId: string): Promise<WarmerNumber | null>;
  /** Super admin e motor: use o `tenantId` devolvido nas escritas. */
  findByIdForPlatform(numberId: string): Promise<WarmerNumber | null>;
  /** Número não removido da sessão (eventos do engine). */
  findBySession(sessionId: string): Promise<WarmerNumber | null>;
  slotUsage(tenantId: string): Promise<WarmerSlotUsage>;

  /**
   * Habilita sob a trava de vaga do tenant; removido volta ao dia 1 mantendo o disjuntor (em meia-abertura se saiu por
   * restrição). Já habilitado = devolve como está. Telefone preso a número de
   * sessão excluída é solto aqui mesmo (remove o antigo e herda o disjuntor). Sem vaga: `PlanLimitReachedError`; telefone em uso por outra
   * sessão: `WarmerNumberAlreadyEnrolledError`; sessão de outra conta, excluída, Telegram ou não conectada:
   * `WarmerSessionNotEligibleError`. O telefone vem da sessão conectada, nunca do declarado.
   */
  enableWithinLimit(input: EnableWarmerNumberInput, limit: number): Promise<WarmerNumber>;
  /**
   * Cria a sessão só para aquecer ocupando a vaga, na mesma trava e transação (não conecta nem habilita o número: isso é
   * `enableWithinLimit` ao conectar, que não gasta outra vaga). Sem vaga: `PlanLimitReachedError`.
   */
  createDedicatedSession(data: DedicatedSessionCreateData, limit: number): Promise<Session>;

  /** `ACTIVE` (ou pausado por `overrideReasons`) → `PAUSED` + conversas encerradas. null = não se aplica: nada muda. */
  pause(input: PauseWarmerNumberInput): Promise<WarmerNumber | null>;
  /** Sem `tenantId` = plataforma inteira (manutenção). */
  listDedicatedAwaitingEnrollment(tenantId?: string): Promise<WarmerDedicatedSession[]>;

  /** `PAUSED` → `ACTIVE` enquanto `ativos < limite` (senão `PlanLimitReachedError`). null = não retomável. */
  resume(input: ResumeWarmerNumberInput, limit: number): Promise<WarmerNumber | null>;
  /** → `REMOVED` + conversas encerradas + restrição fechada. null = já removido ou de outra conta. */
  remove(input: RemoveWarmerNumberInput): Promise<WarmerNumber | null>;
  /** Pausa por `PLAN_LIMIT` os ativos além do limite (os mais novos). Devolve os pausados. */
  pauseExcess(tenantId: string, limit: number, now: Date): Promise<WarmerNumber[]>;
  /** `PAUSED` por `PLAN_LIMIT`, todas as contas, do mais antigo ao mais novo (retomar quando o limite volta). */
  listPausedByPlanLimit(): Promise<WarmerNumber[]>;
  /** Remove os números cuja sessão foi excluída. */
  removeForDeletedSessions(now: Date): Promise<WarmerNumber[]>;
  listTenantsWithActive(): Promise<string[]>;

  /** Grava a transição do disjuntor sem perder sinal concorrente. null = número inexistente ou removido. */
  updateBreaker(numberId: string, now: Date, transition: WarmerBreakerTransition): Promise<WarmerBreakerOutcome | null>;
  /** Nota no número e no dia; null = sem dados (neutra). */
  saveHealth(numberId: string, dayKey: string, score: number | null, at: Date): Promise<void>;

  /**
   * Conjunto do planejador, de TODOS os workers: `ACTIVE`, sessão conectada com lease vivo e o mesmo telefone, descanso
   * vencido, disjuntor não aberto (ou aberto com prazo vencido: aplicar `TICK` antes de criar) e sem conversa em andamento.
   */
  listPlannable(now: Date, dayKey: string): Promise<WarmerPlannableNumber[]>;
  /** Números `ACTIVE` (membros do anel, nota e disjuntor da manutenção). */
  listActive(): Promise<WarmerNumber[]>;
  globalBreakerStats(oneHourAgo: Date): Promise<WarmerGlobalBreakerStats>;
  /** `ACTIVE` com a sessão caída desde `before` ou antes, sem aviso desta queda à conta. */
  listDisconnectedSince(before: Date): Promise<WarmerDisconnectedNumber[]>;
  /** Fonte da supressão no chat: números não removidos e sessões dedicadas. */
  listSuppressionEntries(): Promise<WarmerSuppressionEntry[]>;
}
