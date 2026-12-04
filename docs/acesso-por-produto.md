# Acesso por produto

Cada tenant pode ter um ou mais **produtos** (Afiliados, Chat, Saver, Aquecedor), cada um com plano próprio vindo da central.
O gate de produto decide quais rotas e processos o tenant usa. Plano e tarefas: `.specs/features/product-access/`.
Billing: [`arquitetura-central-billing.md`](arquitetura-central-billing.md). Saver: [`saver.md`](saver.md).
Aquecedor: [`aquecedor-de-chip.md`](aquecedor-de-chip.md).

## Produtos

| Chave | Produto | Plano | Origem do plano |
| --- | --- | --- | --- |
| `AFFILIATES` | Afiliados | `COPYSYNC_LITE/PRO/MAX` | `Tenant.planSlug` + `Tenant.subscriptionExpiresAt` (como sempre) |
| `CHAT` | Chat / CRM | não tem | acompanha `AFFILIATES` (`ACCESS_FOLLOWS`); nenhuma linha `CHAT` é gravada |
| `SAVER` | Saver | `SAVER_LITE/PRO/MAX` | linha em `tenant_products` |
| `WARMER` | Aquecedor de Chip | `WARMER_LITE/PRO/MAX` | linha em `tenant_products` |

Regra pura em `tenants/domain/services/resolveProductAccess.ts`. Nomes em código descrevem o recurso, nunca a marca.

## Regra do legado

- Tabela `tenant_products` (`tenantId`, `product`, `status` ACTIVE|INACTIVE, `planSlug`, `expiresAt`, `source`
  BILLING|ADMIN, `inactiveSince`), única por `(tenantId, product)`. Criada **sem backfill e sem INSERT**.
- **Sem linha**: produto legado (`AFFILIATES`, `CHAT`) = **ativo**; produto novo (`SAVER`, `WARMER`) = **inativo**.
- Com linha: ativo só se `status = 'ACTIVE'`.
- Linha `AFFILIATES` inativa só nasce quando o tenant segue ativo por outro produto (cliente novo só-Saver, ou
  Afiliados cortado com Saver pago). Plano desconhecido que dá acesso conta **a favor de Afiliados**.
- Plano de Afiliados nunca dá produto novo: `SAVER` e `WARMER` exigem a própria linha ativa.

## Modo do gate (`PRODUCT_ACCESS_GATE_MODE`)

`off` (padrão) | `log` | `enforce`, em `shared/config/env.ts`. Governa **só os produtos legados**. Produto novo é
exigido em qualquer modo.

| Modo | Rotas de Afiliados/Chat | Segundo plano e páginas públicas |
| --- | --- | --- |
| `off` | não consulta | não consulta |
| `log` | consulta; sem acesso → `warn` `product access would_block`, segue | não consulta |
| `enforce` | sem acesso → 403 `PRODUCT_UNAVAILABLE` (`meta.product`) | filtra (abaixo) |

Tenant só-Saver só pode existir em produção com `enforce`: em `off`/`log` ele usaria Afiliados (chave ausente =
ilimitado). `SetTenantProductUseCase` e o provisionamento de produto novo logam `error` se o modo não for `enforce`.

## Roteiro de implantação

1. Deploy com `off`. Nada muda.
2. `log` na Render por ≥ 48 h. Conferir zero `would_block` em tenants existentes e `SELECT count(*) FROM tenant_products`
   coerente (somente leitura).
3. `enforce`. Sem tenant de produto novo, reverter = voltar a `off` (a tabela pode ficar).
4. Só então o Saver vai a produção: super admin concede a pilotos e os planos Saver entram na central.
5. Depois do passo 4, sair de `enforce` abre Afiliados para quem só tem Saver. Caso pontual: religar o produto pela
   rota admin. `log` só como último recurso, com o vazamento sabido.

## Gate HTTP

- `shared/http/hooks/productGate.ts`: `preHandler` async que **lança** `AppError` (nunca `send` + `return;`).
- `app/productRoutes.ts`: `withProduct(product, plugin)` insere o gate **logo após `tenantHook`**, num array novo por
  rota (nunca `push`: módulos compartilham um `const preHandler`). Antes de portões por rota, como o do caçador: sem
  produto o tenant vê `PRODUCT_UNAVAILABLE`, não `OFFER_HUNTER_UNAVAILABLE`. Rota sem `tenantHook` não recebe gate.
- Classificação em `app/routes.ts`: `AFFILIATES` (ofertas, caçador, fila, grupos de disparo, monitoramento, rodízio,
  vitrine, story, credenciais, extensão, IA do tenant), `CHAT` (chat e WebSocket), `SAVER` (`/saver`),
  `WARMER` (`/warmer`, menos `GET /warmer/access`). Sem gate: auth,
  tenants, me, users, sessions, subscription, uploads, provisioning, billing, admin e públicas.
- **Super admin passa** (piloto no próprio tenant sem plano; no Aquecedor passa, mas conta sem o produto tem 0 vagas).
  Sem `tenantContext` (rota pública do plugin): passa.
- No Aquecedor a audiência roda **antes** do `tenantHook` e deste gate: fechada = 404, sem revelar o produto.
- No Saver a audiência roda **depois** deste gate (`saverAudienceHook`). Fechada ("Só super admin") = super admin e
  contas com o produto `SAVER` ativo, como no Aquecedor: conta liberada pelo super admin vê e usa. Conta sem o produto
  recebe o 403 `PRODUCT_UNAVAILABLE` daqui, como sempre. `GET /saver/access` (fora do gate): fechada, só membro de conta
  com o produto ativo. Detalhe em [`saver.md`](saver.md), "Audiência".
- **Falha de leitura**: produto legado segue em qualquer modo, com log `error` (pico de banco não derruba Afiliados de
  todo tenant); produto novo → 503 genérico `SERVICE_TEMPORARILY_UNAVAILABLE` (nunca libera às cegas).
- Leitor: `CachedProductAccessReader` (cache por processo, TTL 45 s, só cache de leitura). Composição em
  `tenants/infrastructure/productAccessContainer.ts`.

## Segundo plano e páginas públicas

Só `enforce` filtra. `backgroundProductAccessReader()` devolve `AlwaysGranted` fora de `enforce` e, em `enforce`, o
leitor com cache envolto em `FailOpenProductAccessReader` (falha = liberado + `warn`). Produto inativo = linha
`AFFILIATES` com `status <> 'ACTIVE'`.

| Ponto | Com Afiliados inativo |
| --- | --- |
| Rodízio público e vitrine pública | `unavailable` / 503 genérica |
| Claim do envio de ofertas (`PrismaOfferDispatchRepository`) | filtro no mesmo SQL do tenant suspenso (`affiliatesInactiveFilter.ts`): item fica `QUEUED`, sem falha nem laço |
| Sync de membros do rodízio | mesmo `where` exclui o tenant |
| Captura do monitoramento | `ignored` (sessão segue conectada: é do tenant) |
| Chat (ingestão e listeners) | `ProductAwareChatEntitlementGate` em `enforce`, com ou sem `CHAT_INGEST_ENTITLEMENT_GATE_ENABLED`: Chat inativo = chat desligado ([`chat-ingestao-por-entitlement.md`](chat-ingestao-por-entitlement.md)) |
| Caçador, processamento de capturas | sem filtro (envio barrado no claim) |
| Motor do Aquecedor | em **qualquer** modo do gate: conta sem linha `WARMER` ativa fica fora do planejamento e tem os números pausados (`PLAN_LIMIT`); falha de leitura = fora do ciclo, nada pausado. Sessão dedicada segue conectada |
| Sessões, adoção, `HubOutboxWorker`, retenção da extensão, `/redirect/<slug>` | nada: sessão é do tenant, não do produto |

**Extensão por cookie**: rotas de sync ML e Shein não têm `tenantContext`. `extensionAffiliatesHook`, logo após
`extensionAuthHook`, checa `AFFILIATES` pelo `extensionSession.mlTenantId` → 403 `PRODUCT_UNAVAILABLE`. Logout,
`/me` e heartbeat nunca bloqueiam.

## Billing por produto

- `resolvePlan(planSlug, permissions)` (`tenants/domain/planCatalog.ts`) → `{ product, planSlug }`. Afiliados: igual a
  antes (`resolveEffectivePlanSlug`). Saver: permissão `SAVER_{TIER}` (a mais alta vence), senão slug
  `copysync-saver-{lite|pro|max}-{mensal|anual}` ou interno `SAVER_{TIER}`. Aquecedor: o mesmo com `warmer`/`WARMER_{TIER}`.
- Evento de Afiliados: caminho de antes, sem mudança de ordem. Evento de produto novo: upsert da linha, preset sem as
  chaves compartilhadas, merge; nunca escreve `Tenant.planSlug`/`subscriptionExpiresAt`.
- Cliente novo só-Saver: `ProvisionTenantUseCase` com `initialProducts` cria o tenant com `planSlug` nulo, linha do
  produto ativa e `AFFILIATES` inativa, na mesma transação.
- Corte e reconciliação: `pickGrantingByProduct` decide por produto. Linha `source=ADMIN` nunca é desativada.

## Concessão manual

`PUT /admin/tenants/:tenantId/products/:product` (só super admin), corpo `{ status, planSlug? }` →
`SetTenantProductUseCase`: grava `source=ADMIN`, aplica o preset (sem compartilhadas), refaz o merge, `AuditLog`
`TENANT_PRODUCT_CHANGED`, invalida o cache. `planSlug` obrigatório ao ligar produto novo e precisa ser do próprio
produto. `CHAT` não é aceito. Serve para pilotos do Saver e do Aquecedor antes de os planos existirem na central.
A tela de cada produto acha a conta por `SearchTenantsByProductUseCase` (`tenants`, ≥ 2 letras, até 20, qualquer conta,
com `productActive`/`planSlug` do produto pedido): `GET /admin/warmer/tenants` e `GET /admin/saver/tenants/search`.
Produto novo com tela de liberação reusa essa busca; não criar outra por módulo.

## Chaves compartilhadas

`whatsapp_sessions` e `telegram_sessions` (`SHARED_KEYS`, `tenants/domain/sharedEntitlements.ts`) são do tenant. Só
`writeMergedSharedEntitlements` (`tenants/infrastructure/productEntitlements.ts`) as grava: união dos presets dos
produtos com acesso (maior vence; `null` = ilimitado vence tudo). O plano de Afiliados no merge vem **sempre de
`Tenant.planSlug`** (a linha `AFFILIATES` só guarda status). Afiliados ativo sem plano (legado ilimitado) = não grava
nada. Usado por admin, propagação de preset, webhook e reconciliação. Os presets `WARMER_*` trazem 0/0: nunca aumentam nem tiram
sessão de outro produto. `warmer_extra_numbers` é da conta, fora de preset e de `/admin/plan-entitlements`.

## Admin de presets por produto

`/admin/plan-entitlements` lista os planos de todos os produtos (`ALL_PLAN_SLUGS`). Cada chave tem `product` e
`editablePlans`: só é editável nos planos do produto dono (Shein e Caçador = Afiliados). `PUT
/admin/plan-entitlements/:planSlug/:key` com plano de outro produto → 400; a tela mostra "—" sem controle. A propagação
de preset de produto novo vai por `tenant_products.planSlug` (linha ativa), pula `SHARED_KEYS` e roda o merge.

A tela mostra **uma tabela por produto** (`row.product`), cada uma só com os planos daquele produto: as 9 colunas de plano
numa tabela só espremiam a coluna "Recurso". Chave de outro produto nem aparece na tabela.

### Limites do Saver e vagas do Aquecedor

Editáveis desde `adminEditableEntitlements.ts` (tipo por chave; `GET` devolve `type`, `unlimitedPlans` e `tenantCounts`):

| Chave | Planos | Tipo | Faixa | Ilimitado |
| --- | --- | --- | --- | --- |
| `saver_groups` | `SAVER_*` | inteiro | 0–10.000 | sim |
| `saver_contacts` | `SAVER_*` | inteiro | 0–10.000.000 | sim |
| `saver_group_scans_per_day` | `SAVER_*` | inteiro | 0–500 | não (teto protege o número do cliente) |
| `saver_auto_refresh_enabled` | `SAVER_*` | booleano | — | — |
| `warmer_numbers` | `WARMER_*` | inteiro | 1–500 | não |

- **Ilimitado** = `allowUnlimited: true` na definição da chave. Só nessas a rota aceita `{ "value": null }` e grava JSON
  `null` (no Saver ausente = 0, `null` = ilimitado). `null` em qualquer outra chave → 400. O corpo do `PUT` não tem `type`
  no schema de propósito: o Ajv do Fastify converteria `""` em `null` e `null` em `false`; o use case valida o tipo exato.
- `GET`: `plans[plano] = null` vale para "sem preset" **e** para ilimitado; quem separa é `unlimitedPlans` (planos com
  JSON `null` gravado). Tela: opção "Ilimitado" (Switch) embaixo do campo. Ligar pede confirmação e grava `null`;
  desligar só libera o campo, e o número vale ao salvar.
- `tenantCounts[plano]` = contas que a propagação alcança (mesmo critério de `setForPlan`); a confirmação diz quantas mudam.
- Propagação: a mesma das outras chaves (`setForPlan`: preset + `tenant_entitlements` das contas com o plano **ativo** +
  `PLAN_ENTITLEMENT_CHANGED`, uma transação). Não existe valor próprio por conta para `saver_*`: toda conta ativa do plano
  recebe o valor. No Aquecedor o valor próprio é outra chave (`warmer_extra_numbers`), que a propagação não toca.
- Reduzir abaixo do uso **não apaga nada**: a propagação só escreve preset e entitlement. Saver: grupos e contatos ficam,
  pedido novo acima do limite = `PLAN_LIMIT_REACHED`. Aquecedor: a manutenção pausa os ativos além do limite
  (`pauseExcess`, motivo `PLAN_LIMIT`) e retoma quando volta a caber.
- Chave editável deixa de ser sobrescrita pelo seed (`prisma/seed.ts` só cria): mudar `SAVER_PLAN_PRESETS`/
  `WARMER_PLAN_PRESETS` no código não altera banco que já tem o preset.

Não fazer: aceitar `null` em chave sem `allowUnlimited`; pôr `type` no `value` do corpo do `PUT`; tratar `plans[p] = null`
como ilimitado sem olhar `unlimitedPlans`; liberar ilimitado em `saver_group_scans_per_day`; ler o limite do Saver do
preset do código em recurso novo (o piloto `SAVER_MAX` ainda usa a constante, não o preset do banco).

**Vitrines acompanham o preset gravado**: `/saver/plans` e `/warmer/plans` leem `GET /saver/plans` e `GET /warmer/plans`
(limites de cada plano direto de `plan_entitlement_presets`, sem preço e sem dado de conta). As duas rotas ficam fora do
gate de produto (em `UNGATED_PRODUCT_ROUTE_EXCEPTIONS`) e aplicam no handler a guarda do `/access` do produto (membro da
conta + audiência). Leitura genérica: `IPlanPresetReader`/`PrismaPlanPresetReader` em `tenants`; a regra de
ausente/`null` é de cada produto. O catálogo do painel é só o padrão enquanto carrega ou em falha. Detalhes em
[`saver.md`](saver.md) e [`aquecedor-de-chip.md`](aquecedor-de-chip.md).

## Leitura e painel

- `GET /tenants` (e `GET /me`): `tenants[].products: ProductKey[]` (aditivo).
- `GET /subscription`: `products[]` (`product`, `planSlug`, `tier`, `expiresAt`, `source`) e `limits[].product`; os
  campos antigos seguem descrevendo Afiliados ([`assinatura.md`](assinatura.md)).
- Painel `app/src/features/products/`: `useProductAccess`, `ProductRoute` (sem acesso → vitrine do produto),
  `resolveHomePath`, `PRODUCT_HOME`, `PRODUCT_PLANS_PATH`. Enquanto `tenantsLoaded` é falso, mostra carregamento.
  Tenant carregado sem `products` (API antiga) = `['AFFILIATES','CHAT']`.
- `apiClient.ts`: 403 `PRODUCT_UNAVAILABLE` → vitrine do produto. Menu: produto sem acesso aparece com cadeado e só o
  item Planos ([`navegacao-produtos.md`](navegacao-produtos.md)).

## O que não fazer

- Backfill em `tenant_products`, ou gravar linha `CHAT`.
- Renomear ou reaproveitar `Tenant.planSlug` para outro produto.
- Gate dentro de `resolveMembership` ou `push` no `preHandler` compartilhado.
- Ligar `enforce` sem a janela em `log`; vender produto novo fora de `enforce`.
- Gravar `whatsapp_sessions`/`telegram_sessions` fora do merge, ou ler o plano de Afiliados da linha `AFFILIATES`.
- Liberar produto novo quando a leitura falha; bloquear legado quando a leitura falha.
- Preço ou regra de cobrança aqui: o produto vem só do `planSlug`/`permissions` da central.
- Marca em chave, tipo ou rota (`AFFILIATES`, `SAVER`, `WARMER`, nunca `COPYSYNC_…` em nome novo).
