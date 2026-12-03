import type { WarmerScript } from '../entities/WarmerEntities';

export interface SaveWarmerScriptInput {
  title: string;
  turns: string[][];
  enabled: boolean;
  actorId: string;
}

/** Roteiros da plataforma (sem tenant). */
export interface IWarmerScriptRepository {
  list(): Promise<WarmerScript[]>;
  listEnabled(): Promise<WarmerScript[]>;
  create(input: SaveWarmerScriptInput): Promise<WarmerScript>;
  /** null = não existe. */
  update(id: string, input: Partial<Omit<SaveWarmerScriptInput, 'actorId'>> & { actorId: string }): Promise<WarmerScript | null>;
}
