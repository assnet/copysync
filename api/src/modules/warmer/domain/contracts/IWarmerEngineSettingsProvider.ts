import type { WarmerEngineSettings } from '../services/engineSettings';

/** Configuração em memória, relida a cada 30 s. Ler `current()` a cada uso, nunca guardar. */
export interface IWarmerEngineSettingsProvider {
  /** Padrões (motor desligado) até a primeira leitura boa. */
  current(): WarmerEngineSettings;
  /** Relê agora (após gravar ou após o disjuntor geral). Nunca lança. */
  refresh(): Promise<void>;
  start(): void;
  stop(): void;
}
