import { logger } from '../../../shared/logger/logger';
import type { ISaverEngineSettingsProvider, ISaverEngineSettingsRepository } from '../domain/contracts/ISaverEngineSettings';
import { parseSaverEngineSettings, type SaverEngineSettings } from '../domain/services/saverEngineSettings';

export const SAVER_SETTINGS_REFRESH_MS = 30_000;
/** Leitura pendurada conta como falha: as leituras são em fila e uma travada pararia todas. */
export const SAVER_SETTINGS_READ_TIMEOUT_MS = 5_000;

/**
 * Configuração do motor em memória (molde do Aquecedor, sem importar dele). Nasce com os padrões, sem I/O no
 * construtor. Falha de leitura mantém o último valor bom e avisa uma vez por sequência.
 */
export class RefreshingSaverEngineSettingsProvider implements ISaverEngineSettingsProvider {
  private settings: SaverEngineSettings = parseSaverEngineSettings(null);
  private everLoaded = false;
  private timer: NodeJS.Timeout | null = null;
  private failing = false;
  /** Leituras em ordem: a pedida logo após gravar nunca é sobrescrita por uma mais antiga. */
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly repository: Pick<ISaverEngineSettingsRepository, 'get'>,
    private readonly log: { warn(obj: object, msg: string): void } = logger.child({ module: 'saverEngineSettings' }),
  ) {}

  current(): SaverEngineSettings {
    return this.settings;
  }

  get loaded(): boolean {
    return this.everLoaded;
  }

  refresh(): Promise<void> {
    this.chain = this.chain.then(() => this.load());
    return this.chain;
  }

  start(): void {
    if (this.timer) return;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), SAVER_SETTINGS_REFRESH_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async load(): Promise<void> {
    try {
      this.settings = (await this.readWithTimeout())?.settings ?? parseSaverEngineSettings(null);
      this.everLoaded = true;
      this.failing = false;
    } catch (err) {
      if (!this.failing) this.log.warn({ err: (err as Error | null)?.name }, 'saver settings refresh failed; keeping last good value');
      this.failing = true;
    }
  }

  private readWithTimeout(): ReturnType<ISaverEngineSettingsRepository['get']> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('saver settings read timed out')), SAVER_SETTINGS_READ_TIMEOUT_MS);
      timer.unref();
    });
    return Promise.race([this.repository.get(), timeout]).finally(() => clearTimeout(timer));
  }
}
