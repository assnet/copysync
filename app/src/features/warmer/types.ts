import type { SessionStatus } from '@/types/api.types';

/** Estado pronto para o chip: a API já resolveu a precedência. */
export type WarmerNumberState =
  | 'WARMING' | 'WAITING' | 'PROTECTED' | 'DISCONNECTED' | 'PHONE_CHANGED' | 'RESTRICTED' | 'PAUSED';

export type WarmerPauseReason = 'USER' | 'PROTECTION' | 'RESTRICTION' | 'PLAN_LIMIT' | 'ADMIN';

export interface WarmerAccess {
  visible: boolean;
}

/** `GET /warmer/plans`: números aquecendo ao mesmo tempo que o plano dá hoje (limite gravado). */
export interface WarmerPlanLimits {
  planSlug: string;
  numbers: number;
}

export interface WarmerNumber {
  id: string;
  state: WarmerNumberState;
  /** Só em `PAUSED`/`RESTRICTED`. */
  pauseReason: WarmerPauseReason | null;
  day: number;
  phase: number;
}

export interface WarmerSessionItem {
  sessionId: string;
  name: string;
  /** Do próprio número, só dígitos com DDI; null = nunca conectada. */
  phone: string | null;
  sessionStatus: SessionStatus;
  /** Sessão só para aquecer: a vaga é dela e só libera ao excluir a sessão. */
  dedicated: boolean;
  /** null = não habilitada. */
  number: WarmerNumber | null;
  /** Só com `number` null: por que não dá para ligar. */
  unavailableReason: 'NOT_CONNECTED' | null;
}

export interface WarmerSlots {
  /** Pode passar do limite quando o plano diminui. */
  used: number;
  limit: number;
}

export interface WarmerPlanPhase {
  phase: number;
  fromDay: number;
  /** null = última fase (manutenção), sem fim. */
  untilDay: number | null;
}

/** Faixa de dias de cada fase. Nunca volume de mensagens (WARM-16). */
export interface WarmerPlan {
  phases: WarmerPlanPhase[];
}

export interface WarmerOverview {
  slots: WarmerSlots;
  term: { version: string; accepted: boolean };
  /** false = operador (só lê). */
  canManage: boolean;
  plan: WarmerPlan;
  sessions: WarmerSessionItem[];
}

export interface CreateDedicatedSessionInput {
  name: string;
  declaredPhone: string | null;
}

export interface DedicatedSession {
  sessionId: string;
  name: string;
  declaredPhone: string | null;
  status: SessionStatus;
}
