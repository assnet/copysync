import { logger } from '../../../shared/logger/logger';
import type { IWarmerEngineSettingsProvider } from '../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerEngineSettingsRepository } from '../domain/contracts/IWarmerEngineSettingsRepository';
import { parseEngineSettings, type WarmerEngineSettings } from '../domain/services/engineSettings';

export const WARMER_SETTINGS_REFRESH_MS = 30_000;
/** Leitura pendurada conta como falha: as leituras são em fila e uma travada pararia todas. */
export const WARMER_SETTINGS_READ_TIMEOUT_MS = 5_000;

/**
 * Configuração do motor em memória. Nasce com os padrões (motor desligado), sem I/O no construtor. Falha de leitura
 * mantém o último valor bom e avisa uma vez por sequência.
 */
export class RefreshingWarmerEngineSettingsProvider implements IWarmerEngineSettingsProvider {
  private settings: WarmerEngineSettings = parseEngineSettings(null);
  private timer: NodeJS.Timeout | null = null;
  private failing = false;
  /** Leituras em ordem: a pedida logo após gravar nunca é sobrescrita por uma mais antiga. */
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly repository: Pick<IWarmerEngineSettingsRepository, 'get'>,
    private readonly log: { warn(obj: object, msg: string): void } = logger.child({ module: 'warmerEngineSettings' }),
  ) {}

  current(): WarmerEngineSettings {
    return this.settings;
  }

  refresh(): Promise<void> {
    this.chain = this.chain.then(() => this.load());
    return this.chain;
  }

  start(): void {
    if (this.timer) return;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), WARMER_SETTINGS_REFRESH_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async load(): Promise<void> {
    try {
      this.settings = (await this.readWithTimeout())?.settings ?? parseEngineSettings(null);
      this.failing = false;
    } catch (err) {
      if (!this.failing) this.log.warn({ err: (err as Error | null)?.name }, 'warmer settings refresh failed; keeping last good value');
      this.failing = true;
    }
  }

  private readWithTimeout(): ReturnType<IWarmerEngineSettingsRepository['get']> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('warmer settings read timed out')), WARMER_SETTINGS_READ_TIMEOUT_MS);
      timer.unref();
    });
    return Promise.race([this.repository.get(), timeout]).finally(() => clearTimeout(timer));
  }
}
