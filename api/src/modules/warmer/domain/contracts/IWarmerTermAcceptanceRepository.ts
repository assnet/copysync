import type { WarmerTermAcceptance } from '../entities/WarmerEntities';

/** Aceite do termo: só inclusão. */
export interface IWarmerTermAcceptanceRepository {
  find(tenantId: string, noticeVersion: string): Promise<WarmerTermAcceptance | null>;
  /** Segundo aceite da mesma versão mantém o primeiro. */
  accept(input: WarmerTermAcceptance): Promise<WarmerTermAcceptance>;
}
