# Design — Proxy HTTP para marketplaces

## Arquitetura

```
┌─────────────────────────────────────────────────────────┐
│                      Super Admin                         │
│  /admin/proxy  →  ProxySettingsController                │
│                   ↕ GET/PUT/POST test                    │
└──────────────┬──────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│          ProxySettingsRepository (platform_settings)      │
│  key: "proxy"                                            │
│  value: { enabled, url, username, pw_cipher, pw_iv,      │
│           pw_tag, pw_version, marketplaces }              │
│  Cifra: ISecretCipher, AAD "platform:proxy"              │
└──────────────┬──────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│       ProxySettingsProvider (cache 60 s em memória)       │
│  .current() → ProxySettings | null                       │
│  .invalidate() → força releitura                         │
│  .dispatcherFor(provider) → Dispatcher | undefined       │
└──────────────┬──────────────────────────────────────────┘
               │
     ┌─────────┴─────────┐
     ▼                   ▼
┌──────────┐     ┌──────────────────────┐
│ ProxyAgent │   │ globalThis.fetch(url,  │
│ (undici 6) │   │  { dispatcher })       │ ← fetch global É o undici; aceita dispatcher
└──────────┘     └──────────────────────┘
     │                   │
     ▼                   ▼
┌──────────────────────────────────────────────────────────┐
│          Clientes HTTP de marketplace                     │
│  offersContainer:  KabumCatalogClient ·                   │
│    HttpProductPageReader · HttpOfferImageFetcher ·        │
│    HttpShortLinkExpander · SheinAffiliateClient ·         │
│    MercadoLivreAffiliateClient · ShopeeAffiliateClient    │
│  hunterContainer:  SheinCatalogClient                     │
│                                                           │
│  Recebem: fetchFn/factory (último param; default = global)│
│  Fallback: erro de proxy → retry com fetch nativo         │
└──────────────────────────────────────────────────────────┘
```

## Componentes

### 0. Dependência `undici` (CORRIGIDO)

`undici.ProxyAgent` **não** é importável só por rodar Node 18+. O Node usa undici internamente
para o `fetch` global, mas não expõe o pacote para `import`/`require` (confirmado: `import('undici')`
falha em Node 22/24 sem instalação). O `fetch` global **aceita** `{ dispatcher }` (é o fetch do
undici por baixo), mas construir o `ProxyAgent` exige o pacote instalado.

**Ação:** adicionar `undici` como dependência explícita em `api/package.json` (`dependencies`,
não `devDependencies` — roda em produção). Versão: a mesma major que o Node 22 embute (undici 6.x)
para o dispatcher ser compatível com o `fetch` global.

**Tipos:** `@types/node` 22 traz `undici-types`, então `RequestInit` global já tem
`dispatcher?: Dispatcher` — `globalThis.fetch(url, { dispatcher })` tipa sem cast. Se houver
mismatch entre o `Dispatcher` do pacote `undici` e o de `undici-types`, usar
`as unknown as Dispatcher` no ponto da factory (contido em `createMarketplaceFetch`).

### 1. `ProxySettings` (domínio)

```
shared/proxy/ProxySettings.ts
```

```ts
// Persistido em platform_settings.value (jsonb): Buffer NÃO serializa em jsonb
// (viraria {"type":"Buffer",...}). Senha cifrada vai como base64 string.
interface ProxySettings {
  enabled: boolean;
  url: string;                       // http:// | https:// (socks5:// adiado)
  username: string | null;
  passwordCiphertextB64: string | null; // base64 do ciphertext (ISecretCipher)
  passwordIvB64: string | null;          // base64 do iv
  passwordTagB64: string | null;         // base64 do tag
  passwordKeyVersion: number | null;
  marketplaces: AffiliateProvider[]; // vazio = todos
}
```

Regra pura `isProxyEnabledFor(settings, provider)`: `enabled && (marketplaces vazio || provider in marketplaces)`.

`AffiliateProvider` vem de `integrations/domain/enums/`. `shared/proxy/` importar esse enum é
aceitável (proxy é corte transversal, vários módulos consomem); documentar em D7.

**Decisão de armazenamento (CORRIGIDO):** os outros ciphers do projeto (`affiliate_credentials`,
`AiPlatformProvider`) usam colunas `Bytes` dedicadas. Aqui a config inteira vive em uma linha de
`platform_settings` (coluna `Json`), então os blobs cifrados vão em base64 **dentro** do JSON.
Não criar tabela nem migration: `platform_settings` já existe. A cifra converte `Buffer ↔ base64`
na borda do repositório.

### 2. `ProxySettingsRepository` (infraestrutura)

```
shared/proxy/PrismaProxySettingsRepository.ts
```

CRUD em `platform_settings` key `"proxy"`. Cifra/decifra a senha com `ISecretCipher`
(AAD `platform:proxy`). `save()` com `expectedUpdatedAt` (CAS).

### 3. `ProxySettingsProvider` (infraestrutura)

```
shared/proxy/ProxySettingsProvider.ts
```

Singleton. Cache de 60 s. `.current()` devolve a config (ou null). `.invalidate()` reseta o TTL.
`.dispatcherFor(provider: AffiliateProvider)` retorna `undici.Dispatcher` se o proxy deve ser
usado para aquele provider, ou `undefined` (fetch direto).

Factory interna: cria `ProxyAgent` com a URL + auth do proxy. Reutiliza a instância enquanto a
config não muda (comparação por `updatedAt`); ao trocar, fecha o `ProxyAgent` antigo (`.close()`)
para não vazar sockets.

**Propagação multi-processo (CORRIGIDO):** `http` e `worker` são processos separados na Render.
O `PUT` invalida só o cache do processo que atendeu a requisição; o outro processo pega a nova
config em até 60 s (TTL). Isso é aceitável e **documentado**: mudança de proxy vale em ≤ 60 s em
todos os processos. Não usar `LISTEN/NOTIFY` (overengineering para config que muda raramente).

### 4. `createMarketplaceFetch` (shared/proxy)

```
shared/proxy/createMarketplaceFetch.ts
```

```ts
function createMarketplaceFetch(
  provider: AffiliateProvider,
  proxyProvider: ProxySettingsProvider,
): typeof fetch
```

Devolve um `fetch` wrapper:
1. Tenta com `dispatcher` do proxy (se habilitado para o provider)
2. Se erro de conectividade/proxy → retry com fetch nativo + log warn
3. Se proxy desabilitado → fetch nativo direto

### 5. Injeção nos clientes (CORRIGIDO)

**Estado atual (verificado):** 5 dos 7 clientes **não têm construtor** (`ShopeeAffiliateClient`,
`MercadoLivreAffiliateClient`, `SheinAffiliateClient`, `HttpShortLinkExpander`,
`HttpOfferImageFetcher`). Só `KabumCatalogClient` tem (`constructor(now = Date.now)`, `now` como
**1º** parâmetro) e `HttpProductPageReader` não tem. O `offersContainer` instancia os clientes
**inline e duplicado** (`new ShopeeAffiliateClient()` 3×, `new HttpProductPageReader()` 3×,
`new HttpOfferImageFetcher()` 2×). Os testes usam `vi.stubGlobal('fetch', fn)` e chamam
`new Client()` (Kabum: `new KabumCatalogClient(() => now)`).

**Regra de injeção (não quebrar testes nem chamadas posicionais):**

1. `fetchFn` é **sempre o último** parâmetro opcional; nunca antes de um parâmetro já existente
   (ex.: Kabum vira `constructor(now = Date.now, fetchFn = defaultFetch)`, preservando
   `new KabumCatalogClient(() => now)`).
2. O default **não captura** `globalThis.fetch` na construção (o `vi.stubGlobal` troca o global
   depois). Default = wrapper que lê o global no momento da chamada:
   ```ts
   const defaultFetch: typeof fetch = (...a) => globalThis.fetch(...a);
   ```
   Assim os testes que mockam o global seguem passando com `new Client()` (sem proxy).
3. O método usa `this.fetchFn(...)` no lugar de `fetch(...)`.

**Container:** consolidar as instâncias duplicadas em singletons `lazy()` (como `kabum`/`shein` já
são), e injetar `createMarketplaceFetch(provider, proxyProvider)` uma vez por singleton. Isso reduz
as 9 instanciações inline e dá um único ponto de injeção por cliente.

O `HttpProductPageReader` atende vários providers por URL: recebe uma **factory**
`(provider) => typeof fetch` (não um fetch fixo), resolvida dentro do `read()` por
`detectMarketplace(url)`. Ver T06.

### 6. Rota admin

```
tenants/presentation/routes/proxySettings.routes.ts
```
(padrão do projeto: rotas admin em `tenants/presentation/`, como `planEntitlementAdmin.routes.ts`)

- `GET /admin/proxy-settings` → lê e devolve sem senha
- `PUT /admin/proxy-settings` → valida schema, cifra senha, salva com CAS, invalida cache.
  **Não testa conectividade no PUT** (CORRIGIDO): salvar não depende de serviço externo estar no ar;
  o teste é explícito pelo `POST .../test`. Valida só formato da URL (protocolo aceito).
- `POST /admin/proxy-settings/test` → cria ProxyAgent temporário, faz GET num endpoint de IP,
  devolve `{ ok, latencyMs, ip }`. Endpoint de teste em constante configurável (`PROXY_TEST_URL`,
  default `https://api.ipify.org?format=json`); best-effort, timeout curto. O teste usa a config
  **enviada no corpo** (ou a salva, se o corpo não traz), para o admin validar antes de salvar.

### 7. Painel (`app/`)

```
app/src/pages/admin/AdminProxyPage.tsx
app/src/features/admin/proxy/
  ├── components/
  │   ├── ProxySettingsForm.tsx
  │   ├── ProxyTestButton.tsx
  │   └── MarketplaceCheckboxes.tsx
  ├── services/
  │   └── proxySettingsService.ts
  └── strings.ts (i18n)
```

## Decisões

| # | Decisão | Razão |
|---|---|---|
| D1 | `undici` como **dependência explícita** (`dependencies`), undici 6.x | ProxyAgent não é importável só por rodar Node 22; o fetch global aceita `{dispatcher}` |
| D2 | SOCKS5 adiado; só `http://`/`https://` no proxy | `socks-proxy-agent` entra depois se preciso; sem dep agora |
| D3 | Senha cifrada em base64 no JSON de `platform_settings` | Config inteira em 1 linha; sem tabela/migration nova; Buffer não serializa em jsonb |
| D4 | Cache 60 s com invalidação no PUT; propagação ≤ 60 s entre processos | Mesmo padrão de `workerScalingSettings`; evita query por fetch |
| D5 | Fallback direto transparente | Proxy fora = operação continua; nunca bloqueia |
| D6 | `fetchFn`/factory como **último** param opcional; default lê o global na chamada | Não quebra chamadas posicionais nem `vi.stubGlobal`; container é o ponto de injeção |
| D7 | Config em `shared/proxy/`, importa `AffiliateProvider` de `integrations` | Corte transversal; vários módulos consomem |
| D8 | `marketplaces` vazio = todos | Configuração mais simples pro caso comum |
| D9 | PUT não testa conectividade; teste só no `POST .../test` | Salvar não depende de serviço externo no ar |
| D10 | Shopee **fora** do proxy por padrão | API oficial, não bloqueia datacenter US; proxy seria overhead |

## Protocolo SOCKS5

Adiado. Se necessário: instalar `socks-proxy-agent` (npm), detectar `socks5://` em
`ProxySettingsProvider` e criar `SocksProxyAgent` em vez de `ProxyAgent`. Sem mudança nos clientes.

## Fluxo de dados

```
Super admin PUT /admin/proxy-settings
  → valida schema
  → cifra senha (ISecretCipher, AAD "platform:proxy")
  → upsert platform_settings key "proxy" com expectedUpdatedAt
  → invalida ProxySettingsProvider.cache
  → 200

Cliente HTTP (ex: KabumCatalogClient.getProduct)
  → fetchFn = createMarketplaceFetch('KABUM', proxyProvider)
  → proxyProvider.dispatcherFor('KABUM')
    → cache.current()
    → isProxyEnabledFor(settings, 'KABUM') ? proxyAgent : undefined
  → fetch(url, { dispatcher }) ou fetch(url) se undefined
  → erro de proxy? → retry sem dispatcher + log warn
  → resposta normal
```
