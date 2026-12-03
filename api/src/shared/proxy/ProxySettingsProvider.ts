import { ProxyAgent, type Dispatcher } from 'undici';
import { logger } from '../logger/logger';
import type { ISecretCipher } from '../security/ISecretCipher';
import type { AffiliateProvider } from '../../modules/integrations/domain/enums/AffiliateProvider';
import { isProxyEnabledFor, type ProxySettings } from './ProxySettings';
import type { IProxySettingsRepository, ProxySettingsRecord } from './IProxySettingsRepository';
import { decryptProxyPassword } from './PrismaProxySettingsRepository';

const DEFAULT_TTL_MS = 60_000;
const READ_TIMEOUT_MS = 5_000;

export interface ProxySettingsProviderOptions {
  repository: IProxySettingsRepository;
  cipher: () => ISecretCipher;
  ttlMs?: number;
  readTimeoutMs?: number;
  now?: () => number;
}

class ReadTimeoutError extends Error {
  override name = 'TimeoutError';
}

interface Agent {
  dispatcher: Dispatcher;
  signature: string;
}

/**
 * Configuração do proxy em memória, com cache por TTL (PXY-08). `resolve(provider)` devolve o
 * dispatcher do proxy para aquele marketplace, ou `undefined` (fetch direto). A leitura é preguiçosa
 * e resiliente: erro/timeout de banco mantém o último valor bom; nunca lança no caminho do fetch.
 *
 * Propagação entre processos (`http`/`worker`): o `PUT` invalida só este processo; o outro pega a
 * config nova em até o TTL (60 s). Documentado, aceito.
 */
export class ProxySettingsProvider {
  private settings: ProxySettings | null = null;
  private loadedAt = 0;
  private signature = ''; // url+user+pass+updatedAt do último build
  private agent: Agent | null = null;
  private inFlight: Promise<void> | null = null;
  private failing = false;
  private readonly log = logger.child({ module: 'ProxySettingsProvider' });
  private readonly ttlMs: number;
  private readonly readTimeoutMs: number;
  private readonly now: () => number;

  constructor(private readonly options: ProxySettingsProviderOptions) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.readTimeoutMs = options.readTimeoutMs ?? READ_TIMEOUT_MS;
    this.now = options.now ?? Date.now;
  }

  /** Dispatcher do proxy para o marketplace, ou `undefined` para fetch direto. */
  async resolve(provider: AffiliateProvider): Promise<Dispatcher | undefined> {
    await this.ensureFresh();
    if (!isProxyEnabledFor(this.settings, provider)) return undefined;
    return this.agent?.dispatcher;
  }

  /** Configuração atual (pode estar velha até o TTL); sem I/O. */
  current(): ProxySettings | null {
    return this.settings;
  }

  /** Força releitura no próximo `resolve`/`ensureFresh` (chamado pelo PUT). */
  invalidate(): void {
    this.loadedAt = 0;
  }

  private async ensureFresh(): Promise<void> {
    const fresh = this.settings !== null && this.now() - this.loadedAt < this.ttlMs;
    if (fresh) return;
    if (this.inFlight) return this.inFlight;
    const run = this.load().finally(() => {
      if (this.inFlight === run) this.inFlight = null;
    });
    this.inFlight = run;
    return run;
  }

  private async load(): Promise<void> {
    let record: ProxySettingsRecord | null;
    try {
      record = await this.readWithTimeout();
    } catch (err) {
      this.warnOnce({ err: (err as Error | null)?.name }, 'proxy settings read failed; keeping last good value');
      return;
    }
    this.settings = record?.settings ?? null;
    this.loadedAt = this.now();
    this.failing = false;
    this.rebuildAgent(record);
  }

  /** (Re)constrói o ProxyAgent só quando a config muda; fecha o antigo para não vazar sockets. */
  private rebuildAgent(record: ProxySettingsRecord | null): void {
    const s = record?.settings;
    if (!s || !s.enabled || !s.url) {
      this.closeAgent();
      return;
    }
    const signature = `${s.url}|${s.username ?? ''}|${record!.updatedAt.getTime()}`;
    if (this.agent && this.signature === signature) return;

    let token: string | undefined;
    if (s.username) {
      let password = '';
      try {
        password = decryptProxyPassword(s, this.options.cipher()) ?? '';
      } catch (err) {
        this.warnOnce({ err: (err as Error | null)?.name }, 'proxy password decrypt failed; using proxy without auth');
      }
      token = `Basic ${Buffer.from(`${s.username}:${password}`).toString('base64')}`;
    }

    this.closeAgent();
    this.agent = { dispatcher: new ProxyAgent({ uri: s.url, token }), signature };
    this.signature = signature;
  }

  private closeAgent(): void {
    if (this.agent) {
      void this.agent.dispatcher.close().catch(() => undefined);
      this.agent = null;
      this.signature = '';
    }
  }

  private readWithTimeout(): Promise<ProxySettingsRecord | null> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ReadTimeoutError('read timed out')), this.readTimeoutMs);
      timer.unref();
    });
    return Promise.race([this.options.repository.get(), timeout]).finally(() => clearTimeout(timer));
  }

  private warnOnce(obj: Record<string, unknown>, msg: string): void {
    if (this.failing) return;
    this.failing = true;
    this.log.warn(obj, msg);
  }
}
