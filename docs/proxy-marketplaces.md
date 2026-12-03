# Proxy de leitura dos marketplaces

A API roda na Render (Oregon, US). Requisições a lojas brasileiras (catálogo Kabum, vitrine Magalu,
página Amazon/ML) podem receber 403/captcha por IP de datacenter estrangeiro. O proxy residencial
brasileiro troca só o IP de saída: a requisição continua legítima. **Não** é para contornar
proteção anti-bot (ver "O que não fazer"). Super admin configura; nunca é obrigatório (fallback
direto). Specs: `.specs/features/marketplace-proxy/`.

## Como configura (super admin)

Tela `/admin/proxy` (`AdminProxyPage`): liga/desliga, URL (`http://` ou `https://`), usuário/senha
(opcionais, senha cifrada), e os marketplaces que passam pelo proxy (vazio = todos). Botão "Testar
conexão" mostra latência e IP de saída. Salvar não testa conectividade (o teste é o botão).

Rotas (`/api/admin/proxy-settings`, `authHook` + `superAdminHook`):

| Método | Faz |
| --- | --- |
| `GET /` | `{ enabled, url, username, passwordSet, marketplaces, updatedAt }` — nunca a senha |
| `PUT /` | grava com CAS (`expectedUpdatedAt`, 409 em conflito); `password` ausente mantém, `null` remove, string cifra; audita `PROXY_SETTINGS_CHANGED` sem a senha; invalida o cache |
| `POST /test` | testa a config do corpo (ou a salva); `{ ok, latencyMs, ip, error? }`; best-effort |

## Onde está

| Camada | Caminho |
| --- | --- |
| Domínio (tipos + regra pura) | `api/src/shared/proxy/ProxySettings.ts` (`isProxyEnabledFor`, `isSupportedProxyUrl`, `sanitizeMarketplaces`) |
| Contrato | `api/src/shared/proxy/IProxySettingsRepository.ts` |
| Repositório | `api/src/shared/proxy/PrismaProxySettingsRepository.ts` (key `proxy` em `platform_settings`; senha cifrada base64; `decryptProxyPassword`) |
| Cache + dispatcher | `api/src/shared/proxy/ProxySettingsProvider.ts` (`resolve(provider)`, TTL 60 s, `ProxyAgent` do undici) |
| Factory de fetch | `api/src/shared/proxy/createMarketplaceFetch.ts` (proxy + fallback direto) |
| Container | `api/src/shared/proxy/proxyContainer.ts` (`marketplaceFetch(provider)`, singletons) |
| Use cases | `api/src/modules/tenants/application/use-cases/ProxySettingsUseCases.ts` |
| Rotas | `api/src/modules/tenants/presentation/routes/proxySettings.routes.ts` |
| Painel | `app/src/pages/admin/AdminProxyPage.tsx` · `app/src/features/proxyAdmin/` |

## Como funciona

- `platform_settings` key `proxy` (coluna `Json`). A config inteira vive numa linha; a senha cifrada
  com `ISecretCipher` (AAD `platform:proxy`) e guardada em **base64** no JSON (Buffer não serializa
  em jsonb). CAS por `updatedAt`, igual ao worker scaling.
- `ProxySettingsProvider` (singleton do processo) lê com cache de 60 s, resiliente (erro/timeout de
  banco mantém o último valor bom). Constrói e reaproveita um `undici.ProxyAgent`; fecha o antigo ao
  trocar a config.
- `createMarketplaceFetch(provider, provider_obj)` devolve um `fetch` que: usa o dispatcher do proxy
  quando ligado para aquele marketplace (`isProxyEnabledFor`); erro de conexão do proxy reexecuta
  **direto** (nada foi enviado); status de falha de proxy (407/502/503/504) só reexecuta em GET/HEAD
  (não repete POST). Nunca bloqueia por falha de proxy.
- Clientes HTTP (`KabumCatalogClient`, `HttpProductPageReader`, `ShopeeAffiliateClient`,
  `MercadoLivreAffiliateClient`, `SheinAffiliateClient`, `SheinCatalogClient`, `HttpShortLinkExpander`)
  recebem o `fetch` por injeção no construtor (último parâmetro; default = global). Ligados no
  `offersContainer` e `hunterContainer`.
- **Shopee** recebe o fetch que respeita a config, mas fica **fora** do conjunto padrão (API oficial
  não geobloqueia): só passa pelo proxy se o super admin a marcar.
- **Imagens** (`HttpOfferImageFetcher`) vão sempre diretas: CDNs sem geobloqueio observado.
- **Propagação entre processos** (`http`/`worker`): o `PUT` invalida só o processo que atendeu; o
  outro pega a config nova em até 60 s (TTL). Aceito.

## Deploy

1. `prisma migrate deploy` (`20261203090000_add_audit_action_proxy_settings`: enum `AuditAction`).
2. `CREDENTIALS_ENCRYPTION_KEY` já cifra a senha do proxy (mesma chave das credenciais de afiliado).
3. Opcional: `PROXY_TEST_URL` (default `https://api.ipify.org?format=json`) para o botão de teste.
4. Super admin configura em `/admin/proxy` e testa a conexão.

## O que não fazer

- Não usar `HTTP_PROXY`/`HTTPS_PROXY` globais do processo (afetariam Baileys, SSE, healthcheck).
- Não aplicar proxy a Baileys, SSE, WebSocket ou healthcheck: só aos clientes de marketplace.
- Não tornar o proxy obrigatório: fallback direto sempre.
- Não usar o proxy para contornar captcha/WAF/desafio ativo: loja com desafio segue "indisponível".
- Não expor a senha em log, resposta ou banco em claro.
- Não ler `platform_settings` a cada fetch (cache de 60 s no provider).
- Não instalar lib de proxy pesada: só `undici` (dependência explícita; não é importável só por
  rodar Node 22, embora o `fetch` global aceite `{ dispatcher }`).
