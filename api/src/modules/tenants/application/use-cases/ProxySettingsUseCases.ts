import { ProxyAgent } from 'undici';
import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { InvalidProxySettingsError } from '../../../../shared/errors/internal/ProxySettingsErrors';
import {
  isSupportedProxyUrl,
  sanitizeMarketplaces,
  type ProxySettings,
} from '../../../../shared/proxy/ProxySettings';
import type { IProxySettingsRepository } from '../../../../shared/proxy/IProxySettingsRepository';
import type { ProxySettingsProvider } from '../../../../shared/proxy/ProxySettingsProvider';
import { decryptProxyPassword } from '../../../../shared/proxy/PrismaProxySettingsRepository';
import type { ISecretCipher } from '../../../../shared/security/ISecretCipher';

/** Config exposta na API: sem senha, só `passwordSet`. */
export interface ProxySettingsView {
  enabled: boolean;
  url: string;
  username: string | null;
  passwordSet: boolean;
  marketplaces: string[];
  updatedAt: string | null;
}

function toView(settings: ProxySettings, updatedAt: Date | null): ProxySettingsView {
  return {
    enabled: settings.enabled,
    url: settings.url,
    username: settings.username,
    passwordSet: settings.passwordCiphertextB64 !== null,
    marketplaces: settings.marketplaces,
    updatedAt: updatedAt ? updatedAt.toISOString() : null,
  };
}

export class GetProxySettingsUseCase {
  constructor(private readonly repository: IProxySettingsRepository) {}

  async execute(): Promise<ProxySettingsView> {
    const record = await this.repository.get();
    if (!record) {
      return { enabled: false, url: '', username: null, passwordSet: false, marketplaces: [], updatedAt: null };
    }
    return toView(record.settings, record.updatedAt);
  }
}

export interface UpdateProxySettingsCommand {
  enabled: boolean;
  url: string;
  username: string | null;
  /** `undefined` = mantém; `null` = remove; string = recifra. */
  password?: string | null;
  marketplaces: string[];
  expectedUpdatedAt: string | null;
  actorUserId: string;
}

/** Super admin grava a config do proxy: valida URL, grava com CAS, audita, invalida o cache. */
export class UpdateProxySettingsUseCase {
  constructor(
    private readonly repository: IProxySettingsRepository,
    private readonly audit: IAuditLogRepository,
    private readonly provider: ProxySettingsProvider,
  ) {}

  async execute(cmd: UpdateProxySettingsCommand): Promise<ProxySettingsView> {
    if (cmd.enabled && !isSupportedProxyUrl(cmd.url)) {
      throw new InvalidProxySettingsError('url', 'must be a valid http(s) URL when enabled');
    }
    if (cmd.url && !cmd.enabled && cmd.url.trim() && !isSupportedProxyUrl(cmd.url)) {
      throw new InvalidProxySettingsError('url', 'must be a valid http(s) URL');
    }
    const expectedUpdatedAt = parseExpectedUpdatedAt(cmd.expectedUpdatedAt);
    const marketplaces = sanitizeMarketplaces(cmd.marketplaces);

    const saved = await this.repository.save(
      {
        enabled: cmd.enabled,
        url: cmd.url,
        username: cmd.username,
        password: cmd.password,
        marketplaces,
      },
      cmd.actorUserId,
      expectedUpdatedAt,
    );

    // Auditoria sem valor da senha: só os campos não sensíveis + se há senha.
    await this.audit.create({
      userId: cmd.actorUserId,
      action: 'PROXY_SETTINGS_CHANGED',
      meta: {
        enabled: saved.settings.enabled,
        url: saved.settings.url,
        username: saved.settings.username,
        passwordSet: saved.settings.passwordCiphertextB64 !== null,
        marketplaces: saved.settings.marketplaces,
      },
    });

    this.provider.invalidate();
    return toView(saved.settings, saved.updatedAt);
  }
}

export interface TestProxyResult {
  ok: boolean;
  latencyMs: number | null;
  ip: string | null;
  error?: string;
}

/**
 * Testa a conectividade do proxy (PXY-05): monta um ProxyAgent temporário com a config do corpo
 * (ou a salva, se o corpo não traz senha) e faz um GET no endpoint de IP. Best-effort, timeout
 * curto; o header/credencial do proxy nunca sai no resultado.
 */
export class TestProxyUseCase {
  constructor(
    private readonly repository: IProxySettingsRepository,
    private readonly cipher: () => ISecretCipher,
    private readonly testUrl: string,
    private readonly timeoutMs = 8_000,
    private readonly fetchFn: typeof fetch = (...a) => globalThis.fetch(...a),
  ) {}

  async execute(input: { url: string; username: string | null; password?: string | null }): Promise<TestProxyResult> {
    if (!isSupportedProxyUrl(input.url)) {
      return { ok: false, latencyMs: null, ip: null, error: 'invalid_url' };
    }

    let password = input.password ?? '';
    // Senha não enviada no corpo: usa a salva (recupera cifrada e decifra).
    if (input.password === undefined && input.username) {
      const record = await this.repository.get();
      if (record) {
        try {
          password = decryptProxyPassword(record.settings, this.cipher()) ?? '';
        } catch {
          password = '';
        }
      }
    }

    let token: string | undefined;
    if (input.username) token = `Basic ${Buffer.from(`${input.username}:${password}`).toString('base64')}`;

    const agent = new ProxyAgent({ uri: input.url, token });
    const started = Date.now();
    try {
      const res = await this.fetchFn(this.testUrl, {
        signal: AbortSignal.timeout(this.timeoutMs),
        dispatcher: agent,
      } as RequestInit);
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        return { ok: false, latencyMs, ip: null, error: `status_${res.status}` };
      }
      const ip = extractIp(await res.text());
      return { ok: true, latencyMs, ip };
    } catch (err) {
      return { ok: false, latencyMs: null, ip: null, error: (err as Error | null)?.name ?? 'error' };
    } finally {
      void agent.close().catch(() => undefined);
    }
  }
}

/** Extrai o IP do corpo (`{"ip":"..."}` do ipify, ou texto puro). Nunca lança. */
function extractIp(body: string): string | null {
  try {
    const json = JSON.parse(body) as { ip?: unknown; origin?: unknown };
    const v = json.ip ?? json.origin;
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 64);
  } catch {
    const t = body.trim();
    if (t && t.length <= 64) return t;
  }
  return null;
}

function parseExpectedUpdatedAt(raw: string | null): Date | null {
  if (raw === null) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new InvalidProxySettingsError('expectedUpdatedAt', 'must be an ISO date or null');
  return d;
}
