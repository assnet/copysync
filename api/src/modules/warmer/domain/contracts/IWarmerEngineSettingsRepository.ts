import type { WarmerEngineSettings } from '../services/engineSettings';

export interface WarmerEngineSettingsRecord {
  /** Já passado por `parseEngineSettings`: valor gravado inválido = padrões. */
  settings: WarmerEngineSettings;
  updatedAt: Date;
  updatedById: string | null;
}

export interface IWarmerEngineSettingsRepository {
  /** null = nunca gravada. */
  get(): Promise<WarmerEngineSettingsRecord | null>;
  /** `expectedUpdatedAt: null` = primeira gravação. Outra gravação no meio: `WarmerSettingsConflictError`. */
  save(settings: WarmerEngineSettings, actorId: string | null, expectedUpdatedAt: Date | null): Promise<WarmerEngineSettingsRecord>;
}
