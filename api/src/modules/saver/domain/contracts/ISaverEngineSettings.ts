import type { SaverEngineSettings } from '../services/saverEngineSettings';

export interface SaverEngineSettingsRecord {
  /** Já passado por `parseSaverEngineSettings`: valor gravado inválido = padrões. */
  settings: SaverEngineSettings;
  updatedAt: Date;
  updatedById: string | null;
}

export interface ISaverEngineSettingsRepository {
  /** null = nunca gravada. */
  get(): Promise<SaverEngineSettingsRecord | null>;
  /** `expectedUpdatedAt: null` = primeira gravação. Outra gravação no meio: `SaverSettingsConflictError`. */
  save(settings: SaverEngineSettings, actorId: string | null, expectedUpdatedAt: Date | null): Promise<SaverEngineSettingsRecord>;
}

/** Configuração em memória do processo, relida a cada 30 s. Ler `current()` a cada uso, nunca guardar. */
export interface ISaverEngineSettingsProvider {
  /** Padrões até a primeira leitura boa. */
  current(): SaverEngineSettings;
  /** `false` até a primeira leitura boa do banco: o motor espera, para não ignorar a chave geral no boot. */
  readonly loaded: boolean;
  /** Relê agora. Nunca lança. */
  refresh(): Promise<void>;
  start(): void;
  stop(): void;
}
