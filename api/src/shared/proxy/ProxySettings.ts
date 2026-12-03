import { AFFILIATE_PROVIDERS, type AffiliateProvider } from '../../modules/integrations/domain/enums/AffiliateProvider';

/**
 * Configuração do proxy de leitura dos marketplaces (super admin), persistida numa linha de
 * `platform_settings` (key `"proxy"`, coluna `Json`). A senha do proxy é cifrada com
 * `ISecretCipher` (AAD `platform:proxy`) e guardada em **base64** no JSON: `Buffer` cru não
 * serializa em jsonb (viraria `{"type":"Buffer",…}`). Ver `.specs/features/marketplace-proxy/`.
 */
export interface ProxySettings {
  enabled: boolean;
  /** `http://` ou `https://` (SOCKS5 adiado). Vazio = sem proxy mesmo com `enabled`. */
  url: string;
  username: string | null;
  passwordCiphertextB64: string | null;
  passwordIvB64: string | null;
  passwordTagB64: string | null;
  passwordKeyVersion: number | null;
  /** Vazio = todos os marketplaces passam pelo proxy quando `enabled`. */
  marketplaces: AffiliateProvider[];
}

export const EMPTY_PROXY_SETTINGS: ProxySettings = {
  enabled: false,
  url: '',
  username: null,
  passwordCiphertextB64: null,
  passwordIvB64: null,
  passwordTagB64: null,
  passwordKeyVersion: null,
  marketplaces: [],
};

/** Protocolos aceitos na URL do proxy. */
export function isSupportedProxyUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** `true` se um dado marketplace deve passar pelo proxy. Regra pura, sem I/O. */
export function isProxyEnabledFor(settings: ProxySettings | null, provider: AffiliateProvider): boolean {
  if (!settings || !settings.enabled || !settings.url) return false;
  if (settings.marketplaces.length === 0) return true;
  return settings.marketplaces.includes(provider);
}

/** Filtra uma lista crua para só os providers válidos (descarta desconhecidos/duplicados). */
export function sanitizeMarketplaces(raw: unknown): AffiliateProvider[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<AffiliateProvider>();
  for (const v of raw) {
    if (typeof v === 'string' && (AFFILIATE_PROVIDERS as readonly string[]).includes(v)) {
      set.add(v as AffiliateProvider);
    }
  }
  return [...set];
}
