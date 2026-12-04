import type { WarmerNumber, WarmerRestrictionEvent } from '../entities/WarmerEntities';
import type { WarmerRestrictionSignal } from '../enums/WarmerEnums';
import type { RestrictionEvidence } from '../services/restrictionDetector';

export interface OpenWarmerRestrictionInput {
  numberId: string;
  signal: WarmerRestrictionSignal;
  evidence: RestrictionEvidence;
  now: Date;
  /** Descanso dos parceiros das conversas encerradas. */
  partnersNextPlanAt: Date | null;
}

export interface ResolveWarmerRestrictionInput {
  tenantId: string;
  numberId: string;
  userId: string;
  now: Date;
}

export interface WarmerRestrictionRow extends WarmerRestrictionEvent {
  tenantName: string;
  sessionName: string;
  phone: string;
  /** null = em aberto, resolvida pelo sistema ou usuário apagado (`resolvedByUserId` diferencia). */
  resolvedByName: string | null;
}

export interface WarmerRestrictionKey {
  detectedAt: Date;
  id: string;
}

export interface IWarmerRestrictionEventRepository {
  /**
   * Evento + pausa `RESTRICTION` + conversas encerradas, numa transação. null = número não está `ACTIVE` ou já tem
   * evento aberto: nada muda (não avisar de novo).
   */
  openAndPause(input: OpenWarmerRestrictionInput): Promise<{ event: WarmerRestrictionEvent; number: WarmerNumber } | null>;
  /**
   * Fecha o evento e volta para `ACTIVE` em meia-abertura enquanto `ativos < limite` (senão `PlanLimitReachedError`),
   * com o mesmo descanso inicial de `resume`.
   * null = de outra conta ou sem restrição aberta.
   */
  resolveAndResume(input: ResolveWarmerRestrictionInput, limit: number): Promise<WarmerNumber | null>;
  /** Números retomados por decisão humana desde `since`: a janela do detector ainda traz as falhas de antes. */
  resumedNumberIdsSince(since: Date): Promise<string[]>;
  /** Super admin, do mais novo ao mais antigo, keyset. */
  listForPlatform(
    filter: { open?: boolean; numberId?: string },
    after: WarmerRestrictionKey | null,
    limit: number,
  ): Promise<WarmerRestrictionRow[]>;
}
