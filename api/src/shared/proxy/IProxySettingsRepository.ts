import type { ProxySettings } from './ProxySettings';

/** Registro cru com o `updatedAt` para concorrência otimista (CAS), como worker scaling. */
export interface ProxySettingsRecord {
  settings: ProxySettings;
  updatedAt: Date;
  updatedById: string | null;
}

/** Senha em claro na borda (cifrada/base64 só dentro do repositório). `null` = remove; `undefined` = mantém. */
export interface ProxySettingsInput {
  enabled: boolean;
  url: string;
  username: string | null;
  password?: string | null;
  marketplaces: string[];
}

export interface IProxySettingsRepository {
  /** Lê e decifra; `null` = nunca configurado. */
  get(): Promise<ProxySettingsRecord | null>;
  /**
   * Grava com CAS: `expectedUpdatedAt` null cria (`ON CONFLICT DO NOTHING`), data condiciona o
   * update. 0 linhas = conflito (`ProxySettingsConflictError`). Cifra a senha e grava em base64.
   */
  save(input: ProxySettingsInput, actorId: string, expectedUpdatedAt: Date | null): Promise<ProxySettingsRecord>;
}
