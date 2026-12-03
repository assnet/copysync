# Tasks — Proxy HTTP para marketplaces

Prefixo: **PXY**. Dependências entre colchetes. `[P]` = paralelizável.

---

## Fase 0 — Dependência

### T00 · Adicionar `undici` como dependência [PXY-06]

**O quê:** `undici` não é importável só por rodar Node 22. Adicionar em `api/package.json`
`dependencies` (não dev), undici 6.x. `pnpm install`.

**Onde:**
- `api/package.json`
- `pnpm-lock.yaml`

**Feito quando:**
- `import { ProxyAgent } from 'undici'` resolve no `tsc` e em runtime
- Versão 6.x (compatível com o fetch global do Node 22)

**Gate:** `tsc --noEmit` + `node -e "require('undici').ProxyAgent"` resolve

---

## Fase 1 — Domínio e infraestrutura do proxy

### T01 · Tipos e regra pura do proxy [PXY-01, PXY-07]

**O quê:** Criar `api/src/shared/proxy/ProxySettings.ts` com interface `ProxySettings` e função
pura `isProxyEnabledFor(settings, provider)`.

**Onde:**
- `api/src/shared/proxy/ProxySettings.ts` (novo)

**Feito quando:**
- Interface exportada; senha cifrada como **base64 string** (`passwordCiphertextB64`,
  `passwordIvB64`, `passwordTagB64`, `passwordKeyVersion`) — Buffer não serializa em jsonb
- `marketplaces: AffiliateProvider[]` (importa o enum de `integrations/domain/enums/`)
- Função pura testável: `true` se `enabled && (marketplaces vazio || provider in marketplaces)`
- Teste unitário cobre: desabilitado, habilitado global, habilitado por marketplace, provider fora

**Gate:** `tsc --noEmit`

---

### T02 · Repositório Prisma [depende: T01] [PXY-01, PXY-04]

**O quê:** Criar `PrismaProxySettingsRepository` que lê/grava na key `"proxy"` de `platform_settings`.
Cifra a senha com `ISecretCipher` (AAD `platform:proxy`). Decifra na leitura. `save()` com
`expectedUpdatedAt` (CAS → 409).

**Onde:**
- `api/src/shared/proxy/PrismaProxySettingsRepository.ts` (novo)
- `api/src/shared/proxy/IProxySettingsRepository.ts` (novo, contrato)

**Reusa:**
- `SecretCipherFactory.get()` para cifra/decifra
- Padrão de `PrismaWorkerScalingSettingsRepository` para CAS

**Feito quando:**
- `load()` lê o JSON, converte base64→Buffer e decifra a senha (ou null se não existe)
- `save(settings, expectedUpdatedAt)` cifra a senha, converte Buffer→base64, grava no JSON; 409 em conflito
- Senha nula = campos `*B64` null no JSON
- Nunca grava Buffer cru no jsonb (vira `{"type":"Buffer"}`)
- Teste de integração com banco

**Gate:** `tsc --noEmit`

---

### T03 · Provider com cache [depende: T02] [PXY-08]

**O quê:** Criar `ProxySettingsProvider` singleton com cache de 60 s. `.current()` devolve config.
`.invalidate()` reseta TTL. `.dispatcherFor(provider)` devolve `undici.Dispatcher | undefined`.

**Onde:**
- `api/src/shared/proxy/ProxySettingsProvider.ts` (novo)

**Reusa:**
- Padrão de `workerScalingSettingsProvider` (cache em memória, refresh assíncrono)
- `undici.ProxyAgent` para criação do dispatcher

**Feito quando:**
- Cache respeita TTL 60 s; releitura assíncrona não bloqueia
- `dispatcherFor()` cria `ProxyAgent` com auth se username/password presentes
- Reutiliza instância do `ProxyAgent` enquanto `updatedAt` não muda
- `invalidate()` força releitura no próximo `.current()`
- Sem estado global leaking (cleanup do ProxyAgent ao trocar config)

**Gate:** `tsc --noEmit`

---

### T04 · Factory de fetch com proxy e fallback [depende: T03] [PXY-02, PXY-03]

**O quê:** Criar `createMarketplaceFetch(provider, proxyProvider)` que retorna `typeof fetch`.
Com proxy: tenta com `dispatcher`. Erro de proxy → retry sem proxy + log warn.

**Onde:**
- `api/src/shared/proxy/createMarketplaceFetch.ts` (novo)

**Feito quando:**
- Proxy habilitado e ativo para provider → fetch com dispatcher
- Proxy desabilitado → fetch nativo direto (sem overhead)
- Erro de conectividade do proxy (ECONNREFUSED, timeout, 407, 502, 503) → retry com fetch nativo
- Log warn no fallback com motivo (sem credencial)
- Erro do destino (404, 500 da loja) NÃO dispara retry (é resposta legítima)
- Teste unitário com mock de dispatcher

**Gate:** `tsc --noEmit`

---

## Fase 2 — Injeção nos clientes HTTP [P]

### T05 · Injetar fetchFn no KabumCatalogClient [depende: T04] [PXY-03, PXY-10]

**O quê:** Adicionar `fetchFn` como **último** param do construtor. Substituir `fetch(...)` por
`this.fetchFn(...)`.

**Onde:**
- `api/src/modules/campaigns/infrastructure/http/KabumCatalogClient.ts`
- `api/src/modules/campaigns/infrastructure/offersContainer.ts` (injeção)

**Cuidado (verificado):** o construtor atual é `constructor(now = Date.now)` e o teste chama
`new KabumCatalogClient(() => now)`. `fetchFn` entra **depois** de `now`:
`constructor(now = Date.now, fetchFn = defaultFetch)`. Não inverter a ordem (quebra o teste).

**Feito quando:**
- `fetchFn` é o último param, default = `(...a) => globalThis.fetch(...a)` (lê o global na chamada,
  não captura na construção — senão `vi.stubGlobal` do teste não pega)
- Container injeta `createMarketplaceFetch('KABUM', proxyProvider)`
- `KabumCatalogClient.test.ts` passa **sem alteração** (usa o default)

**Gate:** `tsc --noEmit` + `KabumCatalogClient.test.ts` passando

---

### T06 · Injetar fetchFn no HttpProductPageReader [depende: T04] [P] [PXY-03]

**O quê:** Mesmo padrão. Provider determinado em runtime por `detectMarketplace(url)`.

**Onde:**
- `api/src/modules/campaigns/infrastructure/http/HttpProductPageReader.ts`
- `api/src/modules/campaigns/infrastructure/offersContainer.ts`

**Decisão:** O reader lê ML, Amazon, e futuramente Magalu. Como o provider varia por URL, recebe
um `fetchFactory: (provider: AffiliateProvider) => typeof fetch` em vez de um `fetchFn` fixo.
Dentro do `read()`, resolve o provider e obtém o fetch correspondente.

**Feito quando:**
- Constructor aceita factory de fetch por provider
- Container injeta factory que usa `createMarketplaceFetch`
- Cada provider pode ter proxy independente
- Testes passando

**Gate:** `tsc --noEmit`

---

### T07 · Injetar fetchFn nos demais clientes [depende: T04] [P] [PXY-03]

**O quê:** Injetar nos clientes restantes. Os 5 clientes do `offersContainer` **não têm construtor
hoje** (classes sem estado): adicionar `constructor(fetchFn = defaultFetch)`. Mais o
`SheinCatalogClient` do `hunterContainer` (CORRIGIDO: faz fetch pra `br.shein.com`, mesmo destino
do `SheinAffiliateClient`; estava faltando no plano).

**Onde:**
- `api/src/modules/campaigns/infrastructure/http/HttpOfferImageFetcher.ts`
- `api/src/modules/campaigns/infrastructure/http/HttpShortLinkExpander.ts`
- `api/src/modules/campaigns/infrastructure/http/MercadoLivreAffiliateClient.ts`
- `api/src/modules/campaigns/infrastructure/http/SheinAffiliateClient.ts`
- `api/src/modules/campaigns/infrastructure/http/ShopeeAffiliateClient.ts`
- `api/src/modules/campaigns/infrastructure/http/SheinCatalogClient.ts`
- `api/src/modules/campaigns/infrastructure/offersContainer.ts`
- `api/src/modules/campaigns/infrastructure/hunterContainer.ts` (SheinCatalogClient)

**Feito quando:**
- Cada cliente ganha `constructor(fetchFn = (...a) => globalThis.fetch(...a))` e usa `this.fetchFn`
- `offersContainer`: consolidar as instâncias duplicadas (`new ShopeeAffiliateClient()` 3×,
  `new HttpOfferImageFetcher()` 2×, etc.) em singletons `lazy()` e injetar o fetch por provider
- `hunterContainer`: `new SheinCatalogClient(createMarketplaceFetch('SHEIN', proxyProvider))`
- **Shopee injeta fetch que respeita a config** mas não entra no conjunto padrão de `marketplaces`
  (D10): se o admin não marcar Shopee, segue direto
- Testes existentes passando (default global)

**Gate:** `tsc --noEmit` + testes dos clientes passando

---

## Fase 3 — Rota admin e painel

### T08 · Rota admin de proxy settings [depende: T02, T03] [PXY-04, PXY-05]

**O quê:** Criar controller e rotas:
- `GET /admin/proxy-settings` → config sem senha
- `PUT /admin/proxy-settings` → valida, cifra, salva, invalida cache
- `POST /admin/proxy-settings/test` → testa conectividade

**Onde:**
- `api/src/modules/tenants/presentation/routes/proxySettings.routes.ts` (novo)
- `api/src/modules/tenants/presentation/controllers/ProxySettingsController.ts` (novo)
- `api/src/modules/tenants/application/use-cases/ProxySettingsUseCases.ts` (novo)
- `api/src/app/routes.ts` (registrar)

**Reusa:**
- `superAdminHook` para auth
- Padrão de `workerScaling` routes para CAS

**Feito quando:**
- GET devolve `{ enabled, url, username, passwordSet, marketplaces, updatedAt }`
- PUT valida schema (URL com protocolo aceito, marketplaces válidos), salva, invalida cache.
  **Não** testa conectividade no PUT (CORRIGIDO: salvar não depende de serviço externo no ar)
- PUT com `password: null` remove senha; com string cifra
- POST test faz GET em endpoint de IP (constante `PROXY_TEST_URL`, default `api.ipify.org`),
  usa a config do **corpo** (ou a salva), timeout curto, devolve `{ ok, latencyMs, ip }` ou
  `{ ok: false, error }`; best-effort
- 409 em conflito de `expectedUpdatedAt`
- Senha nunca na resposta, log ou evento

**Gate:** `tsc --noEmit`

---

### T09 · Painel admin de proxy [depende: T08] [P] [PXY-09]

**O quê:** Tela `/admin/proxy` no painel.

**Onde:**
- `app/src/pages/admin/AdminProxyPage.tsx` (novo; convenção `AdminXxxPage`, como `AdminWorkersPage`)
- `app/src/features/admin/proxy/` (novo, components + services + strings)
- `app/src/routes/` (adicionar rota admin, espelhar `AdminWorkersPage`)
- menu admin (mesmo lugar onde `AdminWorkersPage`/`AdminCostsPage` entram)

**Feito quando:**
- Switch liga/desliga funcional
- Campo URL com validação visual de protocolo
- Campos usuário/senha (senha mascarada, botão "Alterar")
- Checkboxes de marketplaces com labels e ícones
- Botão "Testar conexão" com loading, latência e IP de retorno
- Feedback de erro (422, 409)
- i18n completo (pt-BR e en)
- Dark mode e light mode
- Responsivo (funciona em celular)

**Gate:** `tsc --noEmit` no app/

---

## Fase 4 — Documentação e deploy

### T10 · Documentação [depende: T08]

**O quê:** Criar `docs/proxy-marketplaces.md`. **Atualizar `docs/marketplaces-pesquisa.md`**
(CORRIGIDO): a linha 59 lista "proxy" como proibido; adicionar a distinção do PXY-11 (proxy pra
trocar IP de datacenter é aceito; proxy pra furar captcha/WAF/desafio segue proibido).

**Onde:**
- `docs/proxy-marketplaces.md` (novo)
- `docs/marketplaces-pesquisa.md` (editar "O que não fazer")
- `AGENTS.md` (adicionar referência)

**Feito quando:**
- Doc cobre: o que é, como configura, o que faz e não faz, onde está, deploy, o que não fazer,
  propagação ≤ 60 s entre `http`/`worker`
- `marketplaces-pesquisa.md` não contradiz mais a feature
- AGENTS.md referencia o doc

**Gate:** doc revisado

---

### T11 · Atualizar versão e CHANGELOG [depende: T05-T09]

**O quê:** Bump de versão em `api/package.json` e `app/package.json`. Entrada no CHANGELOG.

**Feito quando:**
- Versão incrementada (minor)
- CHANGELOG com seção descrevendo todos os arquivos impactados

---

## Resumo de dependências

```
T00 ──→ T01 ──→ T02 ──→ T03 ──→ T04 ──┬──→ T05 [P]
                                       ├──→ T06 [P]
                                       ├──→ T07 [P]
                                       └──→ T08 ──→ T09 [P]
                                                 ──→ T10
T05-T09 ──→ T11
```

## Estimativa

| Fase | Tasks | Esforço |
|---|---|---|
| 0 — Dependência | T00 | Trivial |
| 1 — Domínio + infra | T01-T04 | Médio (sequencial) |
| 2 — Injeção clientes | T05-T07 | Médio (constructors novos + consolidar container) |
| 3 — Admin + painel | T08-T09 | Médio (paralelo) |
| 4 — Doc + versão | T10-T11 | Leve |

Total: ~12 tasks, 5 fases. Fase 2 e partes da 3 são paralelizáveis.
