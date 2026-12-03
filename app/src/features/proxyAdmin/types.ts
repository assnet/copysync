/** Marketplaces em que o proxy de leitura pode ser aplicado (valores fixos da API). */
export type ProxyMarketplace =
  | 'SHOPEE'
  | 'MERCADO_LIVRE'
  | 'AMAZON'
  | 'SHEIN'
  | 'KABUM'
  | 'MAGALU'
  | 'ALIEXPRESS';

/** Ordem de exibição dos marketplaces no formulário. */
export const PROXY_MARKETPLACES: readonly ProxyMarketplace[] = [
  'SHOPEE', 'MERCADO_LIVRE', 'AMAZON', 'SHEIN', 'KABUM', 'MAGALU', 'ALIEXPRESS',
];

/** Resposta de `GET`/`PUT /admin/proxy-settings`. A senha nunca volta: só `passwordSet`. */
export interface ProxySettingsView {
  enabled: boolean;
  url: string;
  username: string | null;
  /** Há senha salva (o valor em si nunca é devolvido). */
  passwordSet: boolean;
  /** Vazio = o proxy vale para todos os marketplaces. */
  marketplaces: ProxyMarketplace[];
  /** ISO; `null` = nunca salvo. */
  updatedAt: string | null;
}

/**
 * Corpo de `PUT /admin/proxy-settings`. `password` ausente mantém a atual; `null` remove;
 * string define uma nova.
 */
export interface UpdateProxySettingsInput {
  enabled: boolean;
  url: string;
  username: string | null;
  password?: string | null;
  marketplaces: ProxyMarketplace[];
  /** `updatedAt` lido no GET (409 se outro admin salvou antes). */
  expectedUpdatedAt: string | null;
}

/** Corpo de `POST /admin/proxy-settings/test`. */
export interface TestProxyInput {
  url: string;
  username: string | null;
  password?: string | null;
}

/** Resultado do teste de conexão pelo proxy. */
export interface TestProxyResult {
  ok: boolean;
  latencyMs: number | null;
  ip: string | null;
  error?: string;
}
