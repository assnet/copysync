# Changelog

Todas as mudanças notáveis neste projeto serão documentadas neste arquivo.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

---

## [Unreleased]

### Added

#### Backend (api/) — proxy de leitura dos marketplaces ([`docs/proxy-marketplaces.md`](../docs/proxy-marketplaces.md))

- **`shared/proxy/*`** (novo, api 0.107.0) — proxy HTTP configurável só por super admin para a leitura dos marketplaces (Render em US recebe 403/captcha de lojas BR). `ProxySettings` (tipos + `isProxyEnabledFor`/`isSupportedProxyUrl`/`sanitizeMarketplaces`), `PrismaProxySettingsRepository` (key `proxy` em `platform_settings`, senha cifrada em base64 via `ISecretCipher` AAD `platform:proxy`, CAS por `updatedAt`), `ProxySettingsProvider` (cache 60 s, `undici.ProxyAgent`, resiliente a erro de banco), `createMarketplaceFetch` (fetch com proxy + fallback direto: erro de conexão reexecuta direto; 407/502/503/504 só em GET/HEAD), `proxyContainer` (`marketplaceFetch(provider)`).
- **`shared/proxy/*` → clientes HTTP** — `KabumCatalogClient`, `HttpProductPageReader`, `ShopeeAffiliateClient`, `MercadoLivreAffiliateClient` (+ `mercadoLivreBootstrap`), `SheinAffiliateClient`, `SheinCatalogClient`, `HttpShortLinkExpander` recebem `fetch` injetado (último param; default global). `offersContainer`/`hunterContainer` consolidam instâncias em singletons e injetam o proxy por marketplace. Shopee fora do conjunto padrão (API oficial não geobloqueia); imagens sempre diretas.
- **`modules/tenants/.../ProxySettingsUseCases.ts`**, **`presentation/routes/proxySettings.routes.ts`**, **`presentation/schemas/proxySettings.schema.ts`**, **`infrastructure/proxySettingsContainer.ts`** — rotas `/admin/proxy-settings` (`GET`/`PUT`/`POST test`), só super admin. `PUT` com CAS (`expectedUpdatedAt`, 409), senha nunca devolvida nem logada, auditoria `PROXY_SETTINGS_CHANGED` sem a senha; `POST /test` prova a conectividade e devolve latência + IP de saída.
- **`shared/errors/internal/ProxySettingsErrors.ts`** (novo) — `INVALID_PROXY_SETTINGS` (400), `PROXY_SETTINGS_CONFLICT` (409).
- **`prisma/schema.prisma`**, migration **`20261203090000_add_audit_action_proxy_settings`** — enum `AuditAction` ganha `PROXY_SETTINGS_CHANGED`.
- **`shared/config/env.ts`** — `PROXY_TEST_URL` (default `https://api.ipify.org?format=json`) para o teste de conexão.
- **`package.json`** — `undici ^6.21.0` como dependência (ProxyAgent não é importável só por rodar Node 22).

#### Painel (app/) — `proxyAdmin` ([`docs/proxy-marketplaces.md`](../docs/proxy-marketplaces.md))

- **`pages/admin/AdminProxyPage.tsx`**, **`features/proxyAdmin/*`**, **`services/adminProxy.service.ts`**, **`routes/AppRoutes.tsx`**, **`features/navigation/model.ts`** — tela `/admin/proxy` (super admin): liga/desliga, URL, usuário/senha (cifrada, "Alterar"/"Remover"), marketplaces (vazio = todos), botão "Testar conexão" com latência e IP. Dark/light e responsivo; textos em `strings.ts`.

#### Painel (app/) — `tutorials` ([`docs/tutoriais.md`](../docs/tutoriais.md))

- **`features/tutorials/*`**, **`routes/AppRoutes.tsx`**, **`features/navigation/model.ts`** — aba **Tutoriais** em Afiliados (`/affiliates/tutorials`, app 0.120.0): vitrine de 13 aulas em 3 trilhas, hero com aula em destaque, painel de trilha guiada (anel/barra), busca (`/`), filtros por estado e trilha, copiar link (`?aula=`), player em diálogo com retomada no ponto salvo e navegação anterior/próxima. Progresso (`progress.ts`) fica no navegador, por usuário, via `usePersistedState` escopo `browser`; conclusão automática aos 90% ou pelo botão. Ponto lido do iframe por `postMessage` (`youtubeBridge.ts`), sem carregar script do YouTube (CSP intacto). Aulas 7, 9 e 10 entram com vídeo em app 0.122.1 (as 13 aulas reproduzíveis).

---

## [0.109.0] — 2026-12-04 — Saver: painel do super admin e audiência por produto

### Added

#### Backend (api/) — `saver`: painel do super admin e audiência por produto (api 0.109.0, [`docs/saver.md`](../docs/saver.md))

- **`modules/saver/presentation/routes/saverAdmin.routes.ts`**, **`presentation/schemas/saver.schema.ts`** — rotas novas em `/api/admin/saver` (só super admin; as de contatos não mudam): `GET /overview`, `GET /accounts` (cursor keyset assinado, filtros `plan`/`status`/`search`), `GET /accounts/:tenantId`, `GET /tenants/search`, `GET`/`PUT /settings`. Nenhuma devolve contato.
- **`application/use-cases/SaverAdminUseCases.ts`**, **`domain/contracts/ISaverAdminReader.ts`**, **`infrastructure/repositories/PrismaSaverAdminReader.ts`** — visão geral (motor, contas por plano/situação/origem, grupos, contatos, fila, sessões em pausa, extrações e exportações de 14 dias em `America/Sao_Paulo`) e contas com uso × limite, sessões e última extração. Leituras sob `statement_timeout` de 3 s (503 `SAVER_OVERVIEW_UNAVAILABLE`), sem índice novo. O total de contatos vem de `IPlatformSaverContactRepository.countAll()`, o único repositório que lê a base sem tenant.
- **`domain/services/saverEngineSettings.ts`**, **`application/use-cases/SaverEngineSettingsUseCases.ts`**, **`infrastructure/repositories/PrismaSaverEngineSettingsRepository.ts`**, **`infrastructure/RefreshingSaverEngineSettingsProvider.ts`** — configuração do motor em `platform_settings.saver_engine`: `extractionPaused` (chave geral), `scanGapSeconds`, `pauseMinutes`, `maxAttempts`, `backoffBaseSeconds`, `itemMaxAgeHours`, `contactsAlertThreshold`, com faixas validadas (`SAVER_SETTINGS_INVALID`, `meta.field`), `expectedUpdatedAt` (409 `SAVER_SETTINGS_CONFLICT`), auditoria `SAVER_SETTINGS_UPDATED` com a diferença e provider com refresh de 30 s.
- **`prisma/schema.prisma`**, migration **`20261204100000_add_audit_action_saver_settings`** — enum `AuditAction` ganha `SAVER_SETTINGS_UPDATED` (só inclusão).
- **`modules/tenants/application/use-cases/SearchTenantsByProductUseCase.ts`**, **`domain/contracts/ITenantProductSearch.ts`**, **`infrastructure/repositories/PrismaTenantProductSearch.ts`** — busca de contas para liberar um produto, genérica por `ProductKey`; o Saver usa com `SAVER`.
- **`shared/errors/internal/SaverExportErrors.ts`** — `SaverSettingsInvalidError`, `SaverSettingsConflictError`, `SaverAdminReadUnavailableError`.

#### Backend (api/) — `tenants`: limites do Saver e do Aquecedor editáveis por plano ([`docs/acesso-por-produto.md`](../docs/acesso-por-produto.md))

- **`modules/tenants/domain/adminEditableEntitlements.ts`**, **`domain/entitlementKeys.ts`** — `saver_groups`, `saver_contacts`, `saver_group_scans_per_day` e `saver_auto_refresh_enabled` (planos `SAVER_*`) e `warmer_numbers` (planos `WARMER_*`) entram na allowlist de `/admin/plan-entitlements`, cada chave só nos planos do produto dono. `null` (ilimitado) só é aceito em `saver_groups` e `saver_contacts`; leituras por dia seguem com teto de 500.
- **`application/use-cases/SetPlanEntitlementUseCase.ts`**, **`infrastructure/repositories/PrismaPlanEntitlementPresetRepository.ts`**, **`presentation/routes/planEntitlementAdmin.routes.ts`** — `PUT` aceita JSON `null` nas chaves com ilimitado e propaga para as contas com o plano ativo, sem apagar nada de quem já usa mais que o novo limite.
- **`application/use-cases/ListAdminPlanEntitlementsUseCase.ts`**, **`domain/contracts/IPlanEntitlementPresetRepository.ts`** — `GET` devolve `product`, `editablePlans`, `unlimitedPlans` (separa ilimitado de plano sem preset) e `tenantCounts` (contas ativas por plano, para a confirmação do painel).

#### Backend (api/) — `saver`, `warmer` e `tenants`: vitrines leem os limites gravados dos planos ([`docs/saver.md`](../docs/saver.md), [`docs/aquecedor-de-chip.md`](../docs/aquecedor-de-chip.md))

- **`modules/tenants/domain/contracts/IPlanPresetReader.ts`**, **`infrastructure/repositories/PrismaPlanPresetReader.ts`** (novos) — leitura genérica de `plan_entitlement_presets` por planos e chaves, sem dado de conta; a regra de ausente/`null` fica com cada produto.
- **`modules/saver/application/use-cases/ListSaverPlanLimitsUseCase.ts`** (novo), **`presentation/routes/saver.routes.ts`**, **`presentation/schemas/saver.schema.ts`**, **`infrastructure/saverContainer.ts`** — `GET /saver/plans` → `{ plans: [{ planSlug, groups, contacts, groupScansPerDay, autoRefreshEnabled, whatsappSessions }] }` para LITE/PRO/MAX (`null` = ilimitado; chave sem preset = 0/desligado; `whatsappSessions` `null` = preset sem número). Só `authHook` + a guarda de `/saver/access` (membro da conta e audiência; fora dela 403 `SAVER_UNAVAILABLE`). Sem preço e sem dado de conta (schema fechado).
- **`modules/warmer/application/use-cases/ListWarmerPlanLimitsUseCase.ts`** (novo), **`domain/services/warmerLimits.ts`** (`readWarmerPlanNumbers`), **`presentation/routes/warmer.routes.ts`**, **`presentation/schemas/warmer.schema.ts`**, **`infrastructure/warmerPanelContainer.ts`** — `GET /warmer/plans` → `{ plans: [{ planSlug, numbers }] }` (ausente, nulo ou inválido = 0; número extra é da conta e não entra). Só `authHook` + a guarda de `/warmer/access` (fora dela 404 `WARMER_UNAVAILABLE`).
- **`app/productRoutes.ts`** — `GET /saver/plans` e `GET /warmer/plans` entram em `UNGATED_PRODUCT_ROUTE_EXCEPTIONS`: quem não tem o plano precisa ver a vitrine; as demais rotas dos produtos seguem atrás do gate.
- **`modules/saver/application/use-cases/SaverAdminUseCases.ts`**, **`domain/contracts/ISaverAdminReader.ts`**, **`infrastructure/repositories/PrismaSaverAdminReader.ts`** — `planLimits` do detalhe da conta no admin passa a sair da mesma função da vitrine (`saverPlanLimitsOf`) e `planPresets` delega ao leitor genérico (aceita chaves extras). Resposta de `GET /admin/saver/accounts/:tenantId` inalterada.
- Testes: `ListSaverPlanLimitsUseCase.test.ts`, `ListWarmerPlanLimitsUseCase.test.ts`, `saver.routes.test.ts`, `warmer.routes.test.ts` e, no Postgres descartável, `saverPlans.routes.int.test.ts` e `warmerPlans.routes.int.test.ts` (o preset editado pela rota real de `/admin/plan-entitlements` aparece na vitrine e é o que a conta recebe).

### Changed

#### Backend (api/) — `saver` e `warmer`

- **`modules/saver/application/use-cases/ProcessNextSaverItemUseCase.ts`**, **`infrastructure/jobs/SaverExtractionJob.ts`**, **`createSaverExtractionJob.ts`** — intervalo entre leituras, pausa por limite de taxa, tentativas, backoff, idade máxima do item e limiar de alerta deixam de ser constantes fixas e são lidos da configuração a cada tick. As constantes ficam como padrão: sem configuração gravada o comportamento é o mesmo (coberto por teste). Com `extractionPaused` o passo não pega item; nada é cancelado. O job liga o provider e só extrai depois da primeira leitura boa.
- **`modules/saver/presentation/hooks/saverAudienceHook.ts`** — com "Só super admin" ligado, membro de conta com o produto `SAVER` ativo vê (`GET /saver/access`) e usa o módulo, como no Aquecedor; antes só o super admin passava e a conta liberada à mão não enxergava o Saver. Conta sem o produto e o piloto do super admin não mudam.
- **`modules/saver/application/use-cases/GetSaverOverviewUseCase.ts`**, **`infrastructure/saverContainer.ts`** — `queueRunning` do resumo do tenant passa a ser flag do job **e** chave geral desligada (leitura do banco a cada pedido; falha de leitura vale só a flag).
- **`modules/warmer/application/use-cases/SearchWarmerTenantsUseCase.ts`**, **`infrastructure/warmerPanelContainer.ts`** — a busca de contas do Aquecedor passa a usar a genérica de `tenants`; `PrismaWarmerTenantSearch.ts` removido. Contrato de `GET /admin/warmer/tenants` inalterado.

### Fixed

#### Backend (api/) — `saver`: revisão do painel do super admin

- **`infrastructure/repositories/PrismaSaverAdminReader.ts`**, **`application/use-cases/SaverAdminUseCases.ts`** — `GET /admin/saver/accounts` não conta contatos por página (`usage.contacts.used` = `null` na lista); o detalhe `GET /admin/saver/accounts/:tenantId` traz a contagem (ou `contactsUnavailable` quando ela não vem a tempo) e `planLimits` com os presets reais de cada plano.

## [0.108.3] — 2026-12-04 — Aquecedor: padrões do motor iguais à configuração de produção

### Changed

#### Backend (api/) — `warmer` ([`docs/aquecedor-de-chip.md`](../docs/aquecedor-de-chip.md))

- **`modules/warmer/domain/services/engineSettings.ts`** — `DEFAULT_ENGINE_SETTINGS` passa a ser a configuração que o dono salvou em produção em 2026-12-04: subida de 30 dias em 5 fases (até o dia 5, 12, 21, 30 e manutenção; 6–12, 12–25, 25–45, 35–60 e 40–75 mensagens/dia; 2/3/6/9/4 contatos novos/dia; mídia 0/2/3/4/6 %) e janela 06:00–23:30. `enabled` segue `false`. Quem já salvou a configuração não muda: o padrão só vale sem linha gravada, para campo ausente ou em linha inválida.
- **`modules/warmer/domain/services/engineSettingsFixture.ts`** (novo) — rampa (viradas nos dias 3, 7 e 14) e janela (08:00–22:00) fixas dos testes de regra; `warmerEngineFakes.ts`, `warmerPanelFakes.ts`, `rampPolicy.test.ts`, `engineSettings.test.ts` e `app/warmerEngine.int.test.ts` deixam de depender dos padrões, que ganham um teste próprio. Nenhuma asserção removida.

## [0.108.2] — 2026-12-03 — Aquecedor: plano de fases no resumo da conta (app 0.132.0)

### Added

- **`modules/warmer/domain/services/rampPolicy.ts`** — `rampPlan(phases)`: faixa de dias de cada fase (`phase`, `fromDay`, `untilDay`; a última, manutenção, com `untilDay` nulo), sem volume.
- **`modules/warmer/application/use-cases/GetWarmerOverviewUseCase.ts`**, **`presentation/schemas/warmer.schema.ts`** — `GET /warmer/overview` devolve `plan.phases` para o mostrador de evolução do painel. O schema de saída segue fechado: mensagens por dia, parceiros e mídia das fases não chegam ao cliente (WARM-16); os testes do use case e da rota falham se vazar campo.

## [0.108.1] — 2026-12-03 — Aquecedor aparece para conta com o plano

### Changed

- **`modules/warmer/presentation/hooks/warmerAudienceHook.ts`** — com a audiência "Só super admin", `/warmer/*` e `GET /warmer/access` liberam também o membro de conta com o produto `WARMER` ativo. Antes, o plano dado em "Liberar conta" não aparecia para o cliente. Sem o produto ou sem vínculo: 404, como antes.

## [0.108.0] — 2026-12-03 — Aquecedor de Chip: motor e API (app 0.131.0)

### Added

#### Backend (api/) — `warmer` ([`docs/aquecedor-de-chip.md`](../docs/aquecedor-de-chip.md))

- **`modules/warmer/`** (novo) — produto `WARMER`: os números dos assinantes trocam mensagens só entre si, em ritmo humano. Nasce visível só ao super admin e com o motor desligado.
- **`domain/services/*`** — regras puras: ritmo, rampa por dias ativos, janela, estratégias `COVERAGE`/`RING`/`AFFINITY`, disjuntor, nota de saúde, detector de restrição, mapa de trocas, saneamento de texto e configuração do motor (`engineSettings.ts`, validada campo a campo).
- **`PlanWarmerDialoguesUseCase.ts`**, **`ExecuteDueWarmerSendUseCase.ts`**, **`ExecuteDueWarmerReadUseCase.ts`**, **`RecordWarmerInboundUseCase.ts`**, **`RecordWarmerReceiptUseCase.ts`**, **`RunWarmerMaintenanceUseCase.ts`** — planejador único lendo números de todos os workers, executor por dono da sessão (`FOR UPDATE SKIP LOCKED`), recebimento, recibos e manutenção. Envio tentado nunca é repetido.
- **`DetectWarmerRestrictionUseCase.ts`**, **`ResolveWarmerRestrictionUseCase.ts`**, **`RecordWarmerSendRejectedUseCase.ts`**, **`HandleWarmerSessionDownUseCase.ts`** — possível restrição pausa o número, que só volta por decisão humana, com uma conversa de teste. Falha com um parceiro só não acusa ninguém.
- **`warmerEngineContainer.ts`**, **`jobs/*`**, **`listeners/WarmerEngineListener.ts`**, **`app/processJobs.ts`**, **`app/server.ts`** — motor do processo (`warmerEngine`), só `worker`/`all`; frequência guardada em `job_leases`.
- **`AiWarmerDialogueWriter.ts`**, **`WarmerDialogueContent.ts`**, **`WarmerMediaAssetUseCases.ts`** — roteiros, IA da plataforma com orçamento diário e acervo de mídia.
- **`NotifyWarmerUseCase.ts`**, **`HubWarmerNotifier.ts`**, **`hubEmailMapping.ts`** — quatro templates da central (1.111.0), 1 por número, tipo e público a cada 24 h, nunca com telefone.
- **`warmer.routes.ts`**, **`warmerAdmin.routes.ts`** — `/warmer/*` (audiência antes do gate: 404) e `/admin/warmer/*` (super admin).
- **`shared/config/env.ts`** — `WARMER_AUDIENCE` (só valor inicial) e `WARMER_ENGINE_JOB_ENABLED` (padrão `false`; ligar no `http` e no `worker`).

#### Backend (api/) — outros módulos

- **`tenants`** (`planPresets.ts`, `planCatalog.ts`, `resolveProductAccess.ts`, `entitlementKeys.ts`, `featureAudience.ts`, `subscriptionLimits.ts`) — planos `WARMER_LITE/PRO/MAX` (1/5/15 números), `warmer_extra_numbers` por conta, audiência `warmer` e vagas em uso em `GET /subscription`.
- **`sessions`** (`SessionIngestionMode.ts`, `productSessionFilter.ts`, `PrismaSessionRepository.ts`) — `ingestionMode` em todo item de sessão; a sessão só de aquecimento fica fora de `whatsapp_sessions` e dos leitores de Afiliados, Chat e Saver.
- **`messaging`** (`socketProfile.ts`, `BaileysMessagingEngineAdapter.ts`) — perfil leve de socket, sem histórico, grupos, contatos nem download. `FULL` inalterado. `sticker` em `OutboundMediaKind` (Telegram recusa).
- **`chat`** (`IChatIngestSuppression.ts`, `SuppressedIncomingMediaPolicy.ts`) — conversa de aquecimento não vira contato, conversa, mensagem nem mídia. Falha de leitura não suprime.
- **`assistants`** (`IPlatformAiTextGenerator.ts`, `PlatformAiTextService.ts`) — texto da própria plataforma, sem conta; consumo só no log `platform ai usage`.

#### Migrations (aditivas)

- `20261204090000_add_session_ingestion_mode`, `20261204090100_create_warmer_tables`, `20261204090200_add_audit_actions_warmer`, `20261204090300_add_warmer_plan_presets`, `20261204090500_seed_warmer_scripts` `20261204090600_add_warmer_checkout_redirect_links` (seis `/redirect/warmer-*`).

### Changed

- **`BaileysErrorTranslator.ts`** — limite de taxa no envio tem erro próprio (`EngineRateLimitedError`); `SendMessageUseCase` o devolve como 503, então chat e fila de ofertas não mudam.
- **`BaileysMessagingEngineAdapter.ts`**, **`InternalMessagingEvent.ts`** — recusa do WhatsApp depois do envio emite `MESSAGE_FAILED` com `reason` e `errorCode` (antes era ignorada); `SESSION_DISCONNECTED` informa `wasConnected`.

### Fixed

- **`PrismaSessionRepository.ts`** — `lastDisconnectedAt` era empurrado a cada reconexão que falhava; agora marca a queda uma vez por episódio.

---

## [0.106.2] — 2026-12-01 — Sessões WhatsApp surdas: ack da stanza `<status>`

### Fixed

#### Backend (api/) — `messaging` ([`docs/sessoes-e-chat-diagnostico.md`](../docs/sessoes-e-chat-diagnostico.md), seção 16)

- **`engines/baileys/ackStatusStanza.ts`** (novo), **`BaileysMessagingEngineAdapter.ts`** — o WhatsApp entrega Status como stanza `<status>`, que a lib não responde. Sem o ack o servidor travava a fila da sessão (conectada, sem receber mensagem: monitoramento parado em 6 de 24 sessões) e derrubava o stream a cada 50 min (`Stream Errored (ack)`). O adapter agora responde `<ack class="status">` em todo socket.

---

## [0.106.1] — 2026-11-30 — Sessões WhatsApp: versão do cliente recusada (405)

### Fixed

#### Backend (api/) — `messaging` ([`docs/sessoes-e-chat-diagnostico.md`](../docs/sessoes-e-chat-diagnostico.md), seção 15)

- **`engines/baileys/baileysWaVersion.ts`** (novo), **`BaileysMessagingEngineAdapter.ts`** — o WhatsApp passou a recusar a versão de cliente vinda de `fetchLatestBaileysVersion` (`405 Connection Failure`): as 24 sessões caíram e nenhuma reconectava nem gerava QR. A versão agora vem do próprio WhatsApp Web (`sw.js`), com cache de 1 h, prazo de 5 s e fallbacks; um `405` derruba o cache.
- **`BaileysMessagingEngineAdapter.ts`** — com a adoção ligada, esgotar as 5 tentativas de reconexão (93 s) deixa a sessão `DISCONNECTED` para o ticker readotar com backoff, em vez de `FAILED` sem volta.
- **`BaileysErrorTranslator.ts`** — `disconnectStatusCode` expõe o código do fechamento.

### Added

- **`shared/config/env.ts`** — `BAILEYS_WA_VERSION` (opcional): trava manual da versão em emergência.

---

## [0.106.0] — 2026-11-30 — Marca d'água "Logo + nome" com 3 estilos (app 0.129.0)

### Added

#### Backend (api/) — `campaigns` ([`docs/imagem-das-ofertas.md`](../docs/imagem-das-ofertas.md))

- **`prisma/migrations/20261130090000_add_offer_watermark_combined_layout`** — valor `COMBINED` em `OfferWatermarkKind`, enum `OfferWatermarkLayout` (`CREST | TAG | PILL`) e coluna `offer_watermarks.layout` NOT NULL default `TAG`. Só aditiva.
- **`domain/services/computeCombinedWatermarkGeometry.ts`** (novo), **`offerWatermarkRules.ts`**, **`computeWatermarkPlacement.ts`** — bloco logo + nome dimensionado pela altura (Brasão .12/.16/.20; Etiqueta e Cápsula .07/.09/.11 do lado menor) e proporções internas fixas por estilo.
- **`infrastructure/adapters/SharpOfferWatermarkCompositor.ts`** — `renderCombinedBlock`: Brasão (logo em cima, nome abaixo), Etiqueta (logo em círculo com anel branco, nome à direita), Cápsula (pílula escura translúcida, sem sombra). Inter 800 via satori/resvg.
- **`TenantOfferImageDecorator.ts`**, **`UpdateOfferWatermarkSettingsUseCase.ts`**, schema/presenter — `GET`/`PUT /offer-watermark` com `layout`; 422 `OFFER_WATERMARK_INVALID_INPUT` (`meta.field: 'layout'`); `COMBINED` só aplica com logo **e** nome, senão foto sem marca (nunca bloqueia o envio).

#### Painel (app/) — `offerWatermark`

- **`OfferWatermarkPage.tsx`**, **`components/LayoutPicker.tsx`** (novo), **`components/WatermarkOverlay.tsx`**, **`rules.ts`**, **`types.ts`**, **`strings.ts`** — tipo "Logo + nome" com upload, nome e seletor de 3 estilos com miniatura; prévias (tela e gerador) desenham o estilo com os mesmos números da API; rascunho antigo sem `layout` cai em Etiqueta.

### Changed

- Regra "logo OU texto, nunca os dois" passa a "logo, texto ou logo + nome" (`docs/imagem-das-ofertas.md`, `AGENTS.md`).

---

## [0.105.2] — 2026-11-27 — Prévia da oferta com marca d'água e aviso de loja fora do plano (app 0.128.2)

### Added

#### Painel (app/) — `offers` ([`docs/gerador-de-ofertas.md`](../docs/gerador-de-ofertas.md))

- **`features/offers/utils/offerStore.ts`**, **`hooks/useVisibleOfferStores.ts`**, **`components/OfferGeneratorForm.tsx`**, **`utils/offerErrors.ts`**, **`pages/offers/OfferGeneratorPage.tsx`** — link de loja visível mas fora do plano (`marketplaceAvailability[loja].enabled === false`) deixa de cair em "Loja não reconhecida": chip de aviso "{Loja} · disponível no plano X" (planos derivados de `plans` como o selo de Credenciais), geração bloqueada e ações "Ver planos" e "Falar com o suporte" (`/redirect/suporte`). Mesmo aviso no 403 `PLAN_FEATURE_UNAVAILABLE` de loja. Loja escondida pela audiência "Só super admin" segue desconhecida.
- **`features/offers/strings.ts`** — ajuda e "Loja não reconhecida" listam só as lojas visíveis; `OFFER_URL_UNSUPPORTED` com texto neutro.

### Fixed

#### Painel (app/) — `offers` / `offerWatermark` ([`docs/imagem-das-ofertas.md`](../docs/imagem-das-ofertas.md))

- **`features/offers/components/OfferChatPreview.tsx`**, **`OfferResultPanel.tsx`** — a prévia do gerador mostrava a foto sem a marca d'água, embora o envio a aplique; o dono não conseguia testar a marca antes de disparar. Agora, com marca ativa, a prévia desenha a marca sobre a área real da foto (`object-fit: contain` → `utils/containedPhotoRect.ts`) nos ramos cartão de link e mídia. Sem marca, visual igual.
- **`features/offerWatermark/components/WatermarkOverlay.tsx`** (novo) — camada da marca extraída de `WatermarkPreview.tsx` e usada pelas duas prévias; posição por `computeWatermarkPlacement` (`rules.ts`) com x em % da largura e y em % da altura (antes só largura, certo apenas para foto quadrada).
- **`features/offerWatermark/hooks/useOfferPreviewWatermark.ts`** (novo) — lê `GET /offer-watermark` a cada montagem só com a audiência visível; marca só se ligada e com logo/texto (espelha `applies(tenantId)`); 403/404/erro = sem marca. Nada guardado no navegador.
- **`features/offerWatermark/strings.ts`** — aviso do Telegram passa a dizer que a prévia do gerador mostra a marca, no formato de cartão de link.

---

## [0.105.1] — 2026-11-25 — Gerador reconhece link da Kabum (app 0.128.1)

### Fixed

#### Painel (app/) — `offers`

- **`features/offers/utils/offerStore.ts`** — o detector de loja do gerador não tinha a Kabum: link `kabum.com.br` (ou Awin 17729 com destino Kabum) caía em "Loja não reconhecida" antes de chegar à API. Agora reconhece, mas só quando a loja está nas lojas visíveis da conta (audiência "Só super admin" aplicada); fora dela segue desconhecida.
- **`features/offers/hooks/useVisibleOfferStores.ts`**, **`pages/offers/OfferGeneratorPage.tsx`**, **`components/OfferGeneratorForm.tsx`** — lojas visíveis lidas de `visibleProviders` da lista de credenciais; carregando ou em erro = as 4 de sempre.

---

## [0.105.0] — 2026-11-25 — Kabum, foto oficial e marca d'água própria das ofertas (app 0.128.0)

Tudo nasce **só para super admin** (flag "Só super admin" em `/admin/plan-entitlements`, valor inicial ligado).
Plano: `.specs/features/affiliate-marketplaces-expansion/`.

### Added

#### Backend — `integrations` / `tenants` ([`docs/integracoes-credenciais-afiliado.md`](../docs/integracoes-credenciais-afiliado.md))

- **`AffiliateProvider.ts`**, **`schema.prisma`** — `KABUM`, `MAGALU`, `ALIEXPRESS` (Magalu e AliExpress só fundação: o composer ainda recusa).
- **`entitlementKeys.ts`**, **`planPresets.ts`**, **`adminEditableEntitlements.ts`**, **`subscriptionLimits.ts`** — `marketplace_{kabum,magalu,aliexpress}_enabled` (só MAX), `offer_clean_image_enabled` (PRO/MAX), `offer_watermark_enabled` (MAX).
- **`featureAudience.ts`** (domínio e infra), **`FeatureAudienceGate.ts`** (novo), **`MarketplaceAudienceGate.ts`** (novo) — as 5 chaves no catálogo de audiência, valor inicial constante `true`, lido a cada uso.
- **`affiliateProviderFields.ts`**, **`UpsertAffiliateCredentialUseCase.ts`**, **`ListAffiliateCredentialsUseCase.ts`**, **`affiliateCredential.routes.ts`** + schema — campos das 3 lojas; Magalu aceita URL da loja (vira slug); AliExpress `appKey` + `secret` cifrados como `appKey:appSecret`; listagem omite loja oculta de `items` e de `marketplaceAvailability`; `marketplaceAudienceHook` nas 7 rotas por `:provider` responde o 400 de provider inexistente.
- **`GetTenantSubscriptionUseCase.ts`** — item da loja/recurso oculto omitido da assinatura.

#### Backend — `campaigns` ([`docs/afiliado-kabum.md`](../docs/afiliado-kabum.md), [`docs/gerador-de-ofertas.md`](../docs/gerador-de-ofertas.md))

- **`detectMarketplace.ts`**, **`parseProductRef.ts`**, **`verifyAffiliateLink.ts`**, **`shouldKeepPastedLink.ts`**, **`isShortLink.ts`** — regras puras das 3 lojas; `awin1.com` só com `awinmid=17729` e `ued` em `kabum.com.br`; `tidd.ly` segue não suportado.
- **`KabumCatalogClient.ts`** + **`IKabumCatalogClient.ts`** (novos) — catálogo público da Kabum (oferta ativa, preço à vista, original só se maior, foto `images.kabum.com.br`), 8 s, ≤ 256 KiB, `redirect: 'manual'`.
- **`kabumAffiliateUrl.ts`** (novo), **`TenantAffiliateLinkComposer.ts`**, **`ResolveProductDataUseCase.ts`**, **`GenerateOfferUseCase.ts`**, **`HttpOfferImageFetcher.ts`**, **`HttpProductPageReader.ts`**, **`offersContainer.ts`** — Kabum de ponta a ponta: link Awin com o Publisher ID, link Awin do próprio tenant mantido; leitor de página devolve `null` sem rede para as 3 lojas.
- **`ResolveAffiliateProductUseCase.ts`** + chamadores (gerador, vitrine, story, caçador) — `caller` obrigatório (`user` com `isSuperAdmin` | `background`); loja oculta → `OFFER_URL_UNSUPPORTED` antes de plano e rede.
- **`BuildTenantAffiliateLinkUseCase.ts`**, **`GroupMonitorConfigUseCases.ts`** (`credentialAlerts`) — monitoramento: loja com flag ligada sem plano ou credencial = `unsupported`, sem alerta.

#### Backend — imagem das ofertas ([`docs/imagem-das-ofertas.md`](../docs/imagem-das-ofertas.md))

- **`GroupMonitor.ts`**, **`monitorSettings.ts`**, **`GroupMonitorDTO.ts`**, **`PrismaGroupMonitorMapper.ts`**, **`groupMonitoring.schema.ts`**/**`.routes.ts`**, **`ProcessPendingCapturedOffersUseCase.ts`** — `useProductImage`: foto oficial do produto no lugar da capturada (plano + opção; sem foto oficial segue a capturada); gravação exige plano e audiência.
- **`OfferWatermark.ts`**, **`offerWatermarkRules.ts`**, **`computeWatermarkPlacement.ts`**, **`PrismaOfferWatermarkRepository.ts`** + mapper (novos) — marca por tenant: logo OU texto, posição, tamanho, opacidade.
- **`SharpOfferWatermarkCompositor.ts`**, **`TenantOfferImageDecorator.ts`**, **`OfferWatermarkMediaStore.ts`** (novos), **`OfferPreviewImage.ts`**, **`IOfferPreviewImage.ts`** (`build(tenantId, imageUrl)`) — marca aplicada no envio (texto por satori + resvg, Inter 800); falha → foto sem marca + log.
- **`ChatOfferMessageSender.ts`**, **`SendStoredMediaMessageUseCase.ts`**, **`chatMediaContainer.ts`** — Telegram com marca sai como foto marcada com legenda (≤ 1024 caracteres); decoração opcional no `copyAndPromote`. `MEDIA_IMAGE_MODE_ENABLED` segue `false`.
- **`offerWatermark.routes.ts`**, **`offerWatermarkAudienceHook.ts`**, **`OfferWatermarkPresenter.ts`**, schema, **`{Get,UpdateOfferWatermarkSettings,SetOfferWatermarkImage,RemoveOfferWatermarkImage}UseCase.ts`**, **`SharpOfferWatermarkLogoProcessor.ts`**, **`OfferWatermarkErrors.ts`** (novos), **`app/routes.ts`**, **`app/productRoutes.ts`** — `/api/offer-watermark` (`GET /access` nunca 403; `GET`/`PUT /`; `PUT`/`DELETE /image` por `chunkedUpload`); audiência = 404, plano = 403, operador só lê.

#### Frontend — app 0.128.0

- **`features/settings/*`** (`affiliateProviders.ts`, card, diálogo, hook, `strings.ts`), **`services/affiliateCredential.service.ts`**, **`public/assets/marketplaces/kabum.svg`** — card Kabum (Publisher ID, guia, regras do programa); card só renderiza para loja em `marketplaceAvailability` (API antiga: 4 lojas antigas); campo extra opcional no diálogo, ainda sem `usePersistedState`; `Blurred` do identificador em todas as lojas.
- **`plans/planGate.ts`**, **`PlansHero.tsx`**, **`offers/utils/offerErrors.ts`**, **`storefront/*`**, **`offerStory/*`**, **`subscription/strings.ts`**, **`planEntitlementsAdmin/strings.ts`** — bloqueio de plano com texto próprio, lojas novas fora de `/plans`, rótulos das 5 chaves.
- **`supportChat/routes.ts`** — `/affiliates/credentials` em `SUPPORT_CHAT_HIDDEN_PATHS` (botão cobria lixeira e "Ativa" no celular).
- **`features/monitoring/*`** (`MonitoringSettingsForm.tsx`, `utils/settingsDraft.ts` v7, `strings.ts`) — switch "Usar a foto oficial do produto", oculto fora da audiência, travado com selo PRO fora do plano.
- **`features/offerWatermark/*`**, **`navigation/*`**, **`AppLayout.tsx`**, **`AppRoutes.tsx`**, **`privacyFlags.ts`** — página `/offer-watermark` (logo ou texto, posição, tamanho, opacidade, prévia ao vivo, aviso do Telegram); item "Marca d'água" em Afiliados só com acesso; flag de privacidade `offerWatermark.logo`.

- **`offerWatermarkAudienceHook.ts`**, **`computeWatermarkPlacement.ts`** (modo `height`), **`SharpOfferWatermarkCompositor.ts`**, **`offerWatermark/rules.ts`** + **`WatermarkPreview.tsx`**, **`supportChat/routes.ts`** — correções do QA: `GET /access` = só audiência (PRO vê a página com selo MAX); texto medido pela altura das letras sem sombra (5/7/9 % do lado menor), frase longa não fica minúscula; botão de suporte sobe em `/offer-watermark`.

### Migrations (rodam no boot da Render, `start:migrate`)

- `20261124090000_add_kabum_affiliate_provider`, `…090100_add_magalu_affiliate_provider`, `…090200_add_aliexpress_affiliate_provider` (enum).
- `…090300_add_marketplace_expansion_entitlements`, `…090400_add_offer_image_entitlements` (dados: presets + backfill `ON CONFLICT DO NOTHING`).
- `…090500_add_monitor_use_product_image` (coluna `useProductImage`, padrão `false`), `…090600_create_offer_watermarks` (tabela + enums).

### Breaking Changes

- Nenhuma de contrato público: campos e rotas novos são aditivos. `marketplaceAvailability` passa a omitir loja oculta (já era opcional no app). Deploy: API antes do app.

---

## [0.104.1] — 2026-11-21 — Monitoramento desligado descarta a fila (app 0.127.1)

### Fixed

#### Backend — `campaigns` ([`docs/fila-de-envio.md`](../docs/fila-de-envio.md) §2.2.3)

- **`PrismaOfferDispatchRepository.ts`** — desligar o monitoramento não parava os envios já na fila: `claimDue` só olhava a janela de postagem da configuração, não `enabled` (cliente reclamou; 26 envios saíram em 34 min após desligar, só parou ao excluir a sessão). Claim agora barra configuração desligada e o novo `skipForDisabledMonitors(limit)` fecha os `QUEUED` como `SKIPPED/MONITOR_DISABLED` (CTE `FOR UPDATE OF d SKIP LOCKED`, cross-tenant, mesma resolução de configuração do claim).
- **`ProcessDueOfferDispatchesUseCase.ts`** — lote chamado a cada tick depois do de sessão excluída. Decisão de produto: desligar perde a fila, religar não reenvia.
- **`offerDispatchReasons.ts`**, **`IOfferDispatchRepository.ts`**, **`offerTestFakes.ts`** — motivo `MONITOR_DISABLED` e contrato; testes unitário e de integração (Postgres descartável). Sem migration.

#### Frontend — `monitoring` / `offers`

- **`MonitoringSettingsForm.tsx`**, **`monitoring/strings.ts`** — aviso ao desligar: a fila da sessão é descartada ao salvar.
- **`offers/strings.ts`** — rótulo "O monitoramento foi desligado antes do envio" na fila.

---

## [0.104.0] — 2026-11-17 — Uso dos recursos (P3): adoção, recorrência, retenção e visitas de tela (app 0.127.0)

### Added

#### Backend — metrics ([`docs/uso-dos-recursos.md`](../docs/uso-dos-recursos.md))

- **`featureEligibility.ts`**, **`PrismaFeatureEligibilityReader.ts`**, **`IFeatureEligibilityReader.ts`** (novos) — contas com direito a cada recurso hoje: produto ativo pela linha do produto fonte (`accessSourceOf` + `resolveProductAccess`) e entitlement de `FEATURE_ENTITLEMENT_KEYS` (vitrine/Story/Caçador só `true`, IA só `false` bloqueia, Telegram ausente = ilimitado), preset do plano quando a conta não tem a chave. Uma instrução, sem nome.
- **`featureUsageRetention.ts`** (novo), **`aggregateFeatureUsage.ts`**, **`GetFeatureUsageSummaryUseCase.ts`**, **`featureUsage.schema.ts`**, **`featureUsagePresenter.ts`** — no resumo, por recurso: `eligibleTenants`, `adoption` (≤ 1, `null` sem contas com direito), `recurringTenants` (≥ N dias distintos, `recurringDays` 2/3/5, padrão 3) e `retainedTenants` (`null` sem período anterior completo). No detalhe saem `null`.
- **`screenViewCatalog.ts`**, **`RecordPageViewUseCase.ts`**, **`usagePageViews.routes.ts`** (novos), **`rateLimitPresets.ts`**, **`app/routes.ts`**, **`app/productRoutes.ts`** — `POST /usage/page-views` (rota da conta, classe `TENANT`, 60/min por conta, sempre 204): lista fechada de 15 telas `view:*`, `markOnce` idempotente por dia × conta × tela no `feature_usage_daily` (`ACCESS`), fail-open; super admin não grava; sem usuário, URL ou IP.
- **`GetFeatureUsageScreensUseCase.ts`**, **`PrismaPageViewReader.ts`**, **`IPageViewReader.ts`** (novos), **`featureUsage.routes.ts`** — `GET /admin/usage/screens` (super admin): uma linha por tela (`tenants`, `tenantDays`), agregada no banco, sempre do agregado (teto 400 dias), mesmo portão e orçamento.
- **`contracts/feature-usage/screens.response.json`** (novo), **`catalog.json`** (`screenKeys`), **`summary*.response.json`**, **`README.md`** — campos novos.

#### Frontend — featureUsage (app 0.127.0)

- **`hooks/usePageViewReporter.ts`**, **`screenViews.ts`**, **`services/usagePageViews.service.ts`** (novos), **`app/AppLayout.tsx`** — envio da visita da tela ativa, no máximo 1 por dia (Brasília, `serverNow()`) × conta × tela por aba, nunca para super admin; erro ignorado.
- **`components/ScreensTab.tsx`**, **`hooks/useUsageScreens.ts`**, **`RatioValue.tsx`** (novos), **`PlanMatrixTable.tsx`**, **`FeatureRankingChart.tsx`**, **`UsageFiltersBar.tsx`**, **`rules.ts`** (`SCREEN_FEATURE`), **`strings.ts`**, **`AdminUsagePage.tsx`**, **`AppRoutes.tsx`** — aba Telas (abriu × usou), adoção e recorrência no ranking e na matriz, seletor de recorrência.

### Notas

- Sem migration: visitas usam `feature_usage_daily` (P2). A aba Telas só tem dado depois do deploy (coleta desde a primeira visita).
- Contrato HTTP novo e aditivo (campos no resumo, duas rotas); fixtures atualizadas.


### Correções da revisão

- **`featureEligibility.ts`** — direito respeita a audiência "Só super admin" (Caçador, Saver: só conta interna), Caçador exige `offer_hunter_finds_per_day > 0` e `INTERNAL_ONLY_FEATURES` (`chat_send`: só conta interna enquanto o menu do Chat for só de super admin). A amarração com o menu saiu do teste da api (lia `app/`): `contracts/feature-usage/catalog.json` ganhou `internalOnlyFeatures`, conferido pela api e pelo teste do menu no painel.
- **`GetFeatureUsageScreensUseCase.ts`**, schema e presenter — `population.byFamily` em `/admin/usage/screens`; o "Do recorte" divide pela família da tela.
- Painel (app 0.127.0) — aba Telas com teto próprio de 400 dias e resumo da coluna cruzada com estado próprio; leitura lenta acima de 90 dias oferece "Usar 90 dias"; aviso de dado antigo com relógio a cada 60 s.

### Correções do teste visual

- **`featureUsageRetention.ts`**, **`aggregateFeatureUsage.ts`**, schema e presenter — adoção = contas que usaram **e** têm direito ÷ contas com direito (antes somava quem usou sem direito e passava de 100 %: "3 de 1 conta"). Campos novos no item do resumo: `adoptedTenants` e `usedWithoutEligibility` (`null` no detalhe); o painel mostra "+N usaram sem direito".
- **`GetFeatureUsageSummaryUseCase.ts`** (`chooseUsageSource`), **`GetFeatureUsageDetailUseCase.ts`** — `liveReason` no resumo e no detalhe: `NO_AGGREGATE`, `NOT_COVERED`, `STALE` ou `PENDING` (`null` com `daily`); códigos em `catalog.json` (`liveReasonCodes`). O selo "Leitura direta" do painel mostra o motivo.
- **`RollupFeatureUsageUseCase.ts`**, **`PrismaFeatureUsageRollupStateRepository.ts`**, **`aggregateFeatureUsage.ts`** — `liveSince` no estado do rollup (dia do primeiro tick inteiro, gravado uma vez, protegido no SQL do merge); no agregado `EXISTING_ONLY` vale para período que começa antes dele (estado sem o campo: sempre). Sem migration (`platform_settings`).
- **`contracts/feature-usage/`** — `screenProducts` no catálogo (produto de cada tela, conferido com `SCREEN_VIEW_CATALOG`).
- Painel (app 0.127.0) — concordância de número ("1 dia-conta", "voltou"/"voltaram"), eixo Y só com inteiros nos gráficos de contagem, aba ativa visível ao estreitar a janela sem recarregar (`useSelectedTabInView`), telas de mesmo nome com o produto no rótulo ("Configurações · Saver").

---

## [0.103.0] — 2026-11-17 — Uso dos recursos (P2): agregado diário, contador de Story e chat e períodos até 400 dias (app 0.126.0)

### Added

#### Backend — metrics ([`docs/uso-dos-recursos.md`](../docs/uso-dos-recursos.md))

- **`prisma/migrations/20261117170000_create_feature_usage_daily`**, **`20261117173000_add_feature_usage_daily_tenant_index`** — tabela `feature_usage_daily` (PK dia × conta × recurso × tipo, `uses`), índices `(featureKey, day)` e `(tenantId)`, FK com cascade. Aditivas, tabela nova.
- **`RollupFeatureUsageUseCase.ts`**, **`jobs/FeatureUsageRollupJob.ts`**, **`featureUsageRollupStart.ts`** (novos) — consolidação a cada 15 min só no `worker`/`all` com `FEATURE_USAGE_ROLLUP_ENABLED` (default `false`; 1º tick 15 min após o boot). Lease `feature-usage-rollup` renovado antes de cada leitura e gravação (recusado = tick abortado); grupos de fonte independentes; janela de `finalizedThrough + 1` até hoje (≤ 7 dias por tick; `finalizedThrough` anda se algum grupo deu certo e nunca passa de anteontem); reprocesso (dia, grupo) ≤ 30; revisita 1 dia/tick de hoje − 2 a hoje − 30; backfill por grupo ≤ 7 dias por tick até `FIRST_DATA` ou `RETENTION` (400 dias), marco `backfilledFrom`/`backfillStopReason` com `backfillPendingKeys`; retenção de 400 dias 1×/24 h. Estado inteiro em `platform_settings["feature_usage_rollup"]`.
- **`PrismaFeatureUsageDailyRepository.ts`**, **`PrismaDailyFeatureUsageReader.ts`**, **`PrismaFeatureUsageRollupStateRepository.ts`** (novos) — `replaceDay` (só chaves `LIVE` do dia, por `unnest`, numa transação), `increment`, leitura do agregado, marco e corte em `platform_settings`.
- **`GetFeatureUsageSummaryUseCase.ts`** (`chooseUsageSource`), detalhe e lista — agregado quando cobre o período, sem recurso pedido em `backfillPendingKeys`, e o menor frescor dos grupos pedidos < 45 min (`source: daily`, teto 400 dias); velho ou pendente: fonte viva até 90 dias com log `warn`, acima 503. Resposta com `source`, `freshAt` e `range.maxDays`.
- **`IFeatureUsageRecorder.ts`**, **`RecordFeatureUsageUseCase.ts`** (novos) — contador fail-open (sem `await`, erro = log `warn`, teto de 20 gravações em voo por processo com aviso amostrado). Recurso novo `chat_send` (`RECORDED`); `offer_story` passa a `CUTOVER`: corte gravado uma vez em `platform_settings["feature_usage_cutover"]` na primeira escrita (dia seguinte a ela).
- **`SendMessageUseCase.ts`**, **`SendMediaMessageUseCase.ts`**, **`chat.routes.ts`** — `origin` obrigatório (`PANEL` × `AUTOMATION`); `chat_send` só conta envio do painel aceito pela engine com id externo (texto no envio; mídia no despacho, na transição `PENDING → SENT`).
- **`RenderOfferStoryUseCase.ts`** — arte gerada = 1 uso de `offer_story`, com ou sem título da IA.
- **`IJobLease.ts`**, **`PrismaJobLease.ts`** — renovação do lease pelo dono (`IJobLeaseRenewal`).
- **`contracts/feature-usage/summary.daily.response.json`**, **`feature-detail.daily.response.json`** (novos), **`catalog.json`** — `chat_send` e exemplos com `source: daily`/`freshAt`.

#### Frontend — featureUsage (app 0.126.0)

- **`UsageSummaryGate.tsx`**, **`rules.ts`**, **`usageMaxDays.ts`**, **`strings.ts`**, **`types.ts`** — fonte e frescor na linha de contexto (aviso de dado antigo acima de 30 min, antes do corte de 45 min da API), presets 180 e 365 dias quando `range.maxDays` permite, rótulo de `chat_send`.

### Notas

- Migrations aditivas no boot; restart da API necessário. O job **só liga pela flag** `FEATURE_USAGE_ROLLUP_ENABLED`, só no `worker`; checklist em `docs/uso-dos-recursos.md` ("Ligar na Render").
- O contador grava desde o deploy, com ou sem a flag. Qualquer processo que escreva no banco de produção grava o corte do Story: nunca rodar a API local contra produção.
- Mudança de contrato interno: `origin` obrigatório nos use cases de envio do chat (emissores atualizados no mesmo conjunto).


### Correções da revisão

- **`RollupFeatureUsageUseCase.ts`**, **`IFeatureUsageRollupStateRepository.ts`**, **`PrismaFeatureUsageRollupStateRepository.ts`** — grupos de fonte independentes (erro num grupo não trava marca, frescor nem backfill dos outros); reprocesso (dia, grupo) ≤ 30 em `platform_settings`, revisita 1 dia/tick com `revisitCursor`; frescor do grupo só sem falha na janela e **sem item pendente no reprocesso**; reprocesso cheio grava o piso `groups[].reprocessFrom` (log `error`) e o recalcula 1 dia/tick até a faixa da revisita (o dia descartado podia ficar abaixo de hoje − 30 e nunca ser revisto); cursor legado `backfillCursor` só no estado sem `groups` (grupo novo começa de anteontem) e o grupo com falha guarda o início.
- **`PrismaFeatureUsageDailyRepository.ts`** — `replaceDay` confere o corte no SQL e agora cria a linha de cortes (`ON CONFLICT DO NOTHING`, `"updatedAt"` explícito) antes do `FOR SHARE`: sem a linha a trava não valia no primeiro corte. Ordem fixa (cortes → agregado), sem deadlock com `claimCutover`. Teste de integração.
- **`IFeatureUsageRecorder.ts`**, **`PrismaFeatureUsageRollupStateRepository.ts`** (`addDrops`), **`aggregateFeatureUsage.ts`** — descartes do teto gravados em `platform_settings["feature_usage_dropped"]` no máximo 1×/min por processo; motivo `DROPPED` só com descarte dentro do período.
- **`DispatchOutboundMediaUseCase.ts`** — mídia do painel conta no despacho (`PENDING → SENT`, `origin = PANEL`), não na fila, e só com id externo não vazio da engine (mesmo critério do texto).
- **`docs/uso-dos-recursos.md`**, **`docs/arquitetura-escala.md`** — reescritos conforme o código.
---

## [0.102.0] — 2026-11-17 — Uso dos recursos (P1): ranking dos recursos mais usados para o super admin (app 0.125.0)

### Added

#### Backend — metrics ([`docs/uso-dos-recursos.md`](../docs/uso-dos-recursos.md))

- **`metrics/domain/services/featureUsageCatalog.ts`** (novo) — catálogo fechado de 16 recursos (chave, produto, família de plano, tipos do evento, fonte, motivos possíveis de cobertura parcial, retenção). Rótulo fica no painel.
- **`featureUsagePeriod.ts`**, **`aggregateFeatureUsage.ts`** (novos) — período e buckets em `America/Sao_Paulo`; toda a conta em função pura: contas que usaram, alcance, tendência (`null` sem base), quebra por tipo e por plano (duas famílias, Afiliados e Saver), série, nunca usados, recorte por tipo, top contas. Sem total de usos entre recursos (somaria criação e envio da mesma oferta). Total anterior de contas nulo só quando algum recurso **com dado** não tem base.
- **`PrismaLiveFeatureUsageReader.ts`**, **`featureUsagePeriodSql.ts`**, **`PrismaUsageTenantDirectory.ts`** (novos) — uma instrução por fonte (`offers`, `offer_dispatches`, `offer_hunt_runs`, `ai_usage_logs`, `link_rotations`, `link_clicks`, `storefront_offers`, `sessions`, `saver_extractions`, `audit_logs`, `login_events`), em sequência, dia por texto com dois `AT TIME ZONE`, `count(*)::int`, só colunas de classificação (exceção: `meta.completed` de `SAVER_EXPORTED`); primeiro dado por `MIN`; guarda de 100 mil linhas; plano por família via `resolveProductAccess`; conta interna = membro super admin.
- **`featureUsageReadTimeout.ts`** (novo) — orçamento de 2 s por pedido (transação por instrução com `SET LOCAL statement_timeout` do que resta + temporizador que cobre a espera por conexão) e `usageReadGate`: uma leitura de uso por processo; leitura sobreposta **espera** em fila FIFO de até 4 dentro do próprio orçamento (fila cheia ou tempo esgotado = 503) em vez de ser recusada na hora. A vaga volta no máximo 30 s depois do fim do orçamento mesmo com consulta órfã pendente (log `warn`; evita portão preso por socket morto) — recomendado `socket_timeout` na `DATABASE_URL` da Render.
- **`GetFeatureUsageSummaryUseCase.ts`**, **`GetFeatureUsageDetailUseCase.ts`**, **`ListFeatureUsageTenantsUseCase.ts`**, **`featureUsageTenantCursor.ts`** (novos) — teto de 90 dias; detalhe fora do recorte de tipo/plano responde 200 zerado com `inScope: false` e a lista `{ items: [], nextCursor: null }` (404 só chave inexistente); lista de 25 contas por cursor keyset assinado, válido só para as mesmas datas resolvidas (virar o dia invalida a página seguinte e o painel recomeça com aviso); 1ª página audita `USAGE_METRICS_VIEWED` (sem nome), esperando no máximo 500 ms.
- **`featureUsage.routes.ts`**, **`featureUsage.schema.ts`**, **`featureUsagePresenter.ts`**, **`featureUsageContainer.ts`**, **`app/routes.ts`**, **`app/productRoutes.ts`** — `GET /admin/usage/summary`, `/admin/usage/features/:featureKey` e `/tenants` (`authHook` + `superAdminHook`), padrões no schema.
- **`shared/errors/internal/UsageMetricsErrors.ts`** (novo) — `USAGE_METRICS_RANGE_INVALID` (400), `USAGE_METRICS_FEATURE_NOT_FOUND` (404), `USAGE_METRICS_CURSOR_INVALID` (400), `USAGE_METRICS_READ_UNAVAILABLE` (503).
- **`contracts/feature-usage/`** (novo, raiz) — 4 JSON + README; testes da API (catálogo e presenter) e do painel leem os mesmos arquivos por caminho.
- **`prisma/migrations/20261117150000_add_audit_action_usage_metrics`** — `USAGE_METRICS_VIEWED` em `AuditAction`.
- **`prisma/migrations/20261117160000_add_usage_read_indexes`** — `offers(createdAt)` e `offer_dispatches(status, updatedAt)` com `IF NOT EXISTS`. Criação medida em Postgres 16 local (Apple M5, linhas sintéticas; Render não medido): `offer_dispatches` 250 mil linhas em 64–74 ms, `offers` 60 mil em 10 ms; abaixo de 2 s, migration normal no boot. Acima de 2 s no futuro: `CREATE INDEX CONCURRENTLY IF NOT EXISTS` antes do deploy. `MIN` do primeiro dado em `login_events`/`ai_usage_logs` ~6–7 ms com 200 mil linhas, sem índice novo.

#### Frontend — featureUsage (app 0.125.0)

- **`pages/admin/AdminUsagePage.tsx`**, **`features/featureUsage/*`**, **`services/adminUsage.service.ts`** (novos) — tela `/admin/usage` (Visão geral, Por plano, detalhe em `/admin/usage/features/:key`): KPIs, ranking, tendência, matriz recurso × plano, nunca usados, contas que mais usam com nome sob `usage.tenantName`, CSV do resumo, filtros em `usePersistedState`; fila única de leituras por aba, timeout de 8 s por leitura e fila limpa no logout.
- **`navigation/model.ts`**, **`privacy/privacyFlags.ts`**, **`routes/AppRoutes.tsx`**, **`infraCosts/components/CursorResetNotice.tsx`** — item "Uso dos recursos" na seção Plataforma, flag de privacidade, rotas e aviso de cursor extraído para reuso.

### Notas

- Suposições conferidas no código: `SENT` só gravado por `markResult` (`updatedAt` = fim do envio); ofertas, envios, execuções do Caçador e IA sem limpeza; `login_events` podada em 30 dias e `link_clicks` em 90; vitrine e Gestor de Links apagados de verdade pelo usuário (medem o que ainda existe).
- Limitação conhecida: com o tipo `ACCESS` marcado e período maior que 15 dias, o total anterior de contas fica sem base (retenção de 30 dias de `login_events`).
- Migrations aditivas; restart da API necessário (migrations no boot).

---

## [0.101.0] — 2026-11-17 — Saver: indicadores e filtro por DDI/DDD na base de contatos da plataforma (app 0.124.0)

### Added

#### Backend — saver ([`docs/saver.md`](../docs/saver.md), "Base de contatos da plataforma")

- **`saver/domain/services/phoneRegions.ts`** (novo) — função pura de DDI (1 a 3 dígitos, nunca começa por 0) e DDD do Brasil; dobra a contagem por prefixo em totais e rankings.
- **`PlatformSaverContactsUseCases.ts`**, **`saverAdmin.routes.ts`**, **`SaverPresenter.ts`** — `GET /admin/saver/contacts/summary` (só super admin): total da base, encontrados com os filtros, com telefone, só LID, ranking de países e, com Brasil, de DDDs. Auditado como `SAVER_PLATFORM_VIEWED` (`kind: summary`, sem o texto da busca). Leitura acima de 3 s = 503 `SAVER_SUMMARY_UNAVAILABLE`; a lista segue funcionando.
- **`PrismaPlatformSaverContactRepository.ts`**, **`platformSaverContactCursor.ts`**, **`saver.schema.ts`** — filtros `ddi` e `ddd` (prefixo do telefone; `ddd` só com `ddi = 55`) em lista, exportação CSV e resumo; entram no escopo do cursor assinado.
- **`prisma/migrations/20261117140000_add_saver_contacts_phone_pattern_index`** — índice `text_pattern_ops` em `saver_contacts.phone` para a busca por prefixo. Migration aditiva.

#### Frontend — saverAdmin

- **`PlatformContactsSummary.tsx`**, **`usePlatformContactsSummary.ts`** (novos) — faixa de indicadores e distribuição por país/DDD; clicar numa barra aplica o filtro.
- **`PlatformPhoneFilters.tsx`** (novo), **`PlatformContactsFilters.tsx`**, **`types.ts`** — filtro de país (lista + outro código) e de DDD; "DDD só com Brasil" garantido em `normalizePlatformFilters`, na escrita e na leitura do estado persistido.
- **`PlatformContactsFooter.tsx`** (novo), **`PlatformContactsTable.tsx`** — rodapé "Mostrando X de Y" e tabela redesenhada (telefone com DDI/DDD em destaque, selo "Só LID", cartões no celular).

---

## [0.100.4] — 2026-11-17 — Saver: número oculto (fontes locais, aviso de sessão não admin) e tela Grupos (app 0.123.5)

### Fixed

- **`app/AppLayout.tsx`** (app 0.123.6) — barra de rolagem duplicada em telas longas (ex.: `/saver`): o `main` passa a ser `position: relative`, então textos ocultos de acessibilidade (`position: absolute`) não escapam mais para a janela.

### Added

#### Backend — saver / messaging ([`docs/saver.md`](../docs/saver.md), "Número oculto")

- **`engines/baileys/group/resolveLocalLidPhones.ts`** (novo), **`BaileysMessagingEngineAdapter.ts`** — `getGroupMembers` completa o telefone de membro só-LID pelo mapa LOCAL da sessão (`lidMapping.getPNsForLIDs`: cache + key store `lid-mapping`, sem rede), em blocos de 500; falha = membro segue sem telefone. Motivo: grupo de avisos com 957 membros veio com 953 só-LID. Nenhuma consulta nova ao WhatsApp por membro (risco de banimento).
- **`ISaverKnownContactReader.ts`**, **`PrismaSaverKnownContactReader.ts`**, **`enrichWithKnownContacts.ts`** (novos), **`ProcessNextSaverItemUseCase.ts`**, **`saverContainer.ts`**, **`createSaverExtractionJob.ts`** — antes do `mergeGroupRead`, membro só-LID ganha o telefone e membro sem nome ganha o nome que o MESMO tenant já tem em `chat_contacts` (leitura por `tenantId`, sem importar o módulo de chat). Falha na consulta não derruba a leitura.
- **`mergeGroupRead.ts`** — `SaverReadMember.tenantName`: nome conhecido pelo tenant entra só no vínculo, nunca em `saver_contacts.name` (SAVER-46).
- **`ListSaverSessionGroupsUseCase.ts`**, **`SaverPresenter.ts`**, **`saver.schema.ts`** — `selfIsAdmin` (`boolean | null`) na listagem de grupos da sessão (= `canInvite` do engine; no WhatsApp, sessão é admin).

#### Painel (app/) — saver

- **`GroupSelectionTable.tsx`**, **`SelectionActionBar.tsx`**, **`groupList.ts`**, **`strings.ts`**, **`types.ts`** — selo "Você é admin", aviso "Números ocultos: esta sessão não é admin" em comunidade/avisos (Tooltip com a causa), linha de aviso na barra de seleção e filtro rápido "Sou admin".
- **`SaverGroupsPage.tsx`** — em "Grupos salvos", quando ≥ 80 % dos membros de um grupo vieram ocultos, o aviso explica a causa provável (sessão que leu não é admin).


### Changed

#### Painel (app/) — saver

- **`GroupSelectionTable.tsx`** — a lista "Ler grupos de uma sessão" tinha rolagem própria (`maxHeight` + `overflowY`) dentro da página que também rola: duas barras. Agora cresce na página (única rolagem), com "Mostrar mais" de 50 em 50, filtros rápidos em chips com contagem (Todos · Não lidos · Já salvos · Comunidades), ordenação (Nome · Mais membros), linha com avatar de iniciais (`GroupAvatar`), nome com `OverflowTooltipText`, selos que descem no celular e comunidade "pai" desabilitada com motivo discreto. Filtro, ordenação e quantidade exibida em `usePersistedState`.
- **`SelectionActionBar.tsx`** (novo), **`saverStyle.ts`** (novo) — contagem, membros, "Limpar seleção" e "Salvar contatos" presos ao rodapé (`sticky`) enquanto houver grupo marcado; `SectionCard` com `overflow: visible` para o sticky funcionar.
- **`SavedGroupsTable.tsx`** — tabela com avatar, nome sem corte mudo (tooltip só quando cortado e sem borrão), selo de tipo quando a sessão aberta informa e cartões abaixo de `md`; aviso de números ocultos compacto (`SaverGroupsPage.tsx`).
- **`groupList.ts`** (novo) — busca, filtros, contagens e ordenação puros, com teste.
- **`supportChat/routes.ts`** — `/saver` em `SUPPORT_CHAT_RAISED_PATHS`: o botão de suporte sobe e não cobre a barra.

---

## [0.100.3] — 2026-11-17 — Saver: membros e comunidades nos grupos da sessão (app 0.123.3)

### Added

#### api — messaging / saver

- **`IMessagingEngine.ts`** — `ParticipatingGroupInfo` ganha `memberCount?` e `kind?` (`GROUP` | `COMMUNITY` | `COMMUNITY_ANNOUNCE`). Baileys preenche na mesma `groupFetchAllParticipating` (`size ?? participants.length`, `isCommunity`/`isCommunityAnnounce`); Telegram só `participantsCount` do diálogo. Remoto: ida e volta coberta em `engineCallCodec.test.ts`. Demais consumidores sem mudança.
- **`saverGroupKind.ts`** (novo) — comunidade "pai" não tem membros próprios: `selectable: false`, `unselectableReason: COMMUNITY_PARENT`.
- **`ListSaverSessionGroupsUseCase.ts`**, **`SaverPresenter.ts`**, **`saver.schema.ts`** — `GET /saver/sessions/:id/groups` devolve `memberCount`, `kind`, `selectable`, `unselectableReason`.
- **`RequestSaverExtractionUseCase.ts`** — pedido com comunidade "pai" → 400 `VALIDATION_ERROR` antes de gravar; o grupo de avisos segue liberado.

#### app — saver

- **`GroupSelectionTable.tsx`** — "N membros" (pt-BR, `—` com Tooltip quando desconhecido), selo Comunidade/Avisos da comunidade com Tooltip, comunidade "pai" desabilitada com o motivo; "marcar todos" ignora ela.
- **`SaverGroupsPage.tsx`**, **`groupMembers.ts`** — total de membros dos marcados ao lado do limite por pedido ("Pelo menos" quando algum total falta).
- **`CopyGroupNameButton.tsx`** (novo) — copiar nome do grupo (Clipboard API com fallback `execCommand`, aviso de copiado/erro) na lista da sessão e em "Grupos salvos"; não alterna a seleção; com `saver.groupNames` borrado copia o nome real, mas Tooltip e `aria-label` não o mostram.
- Doc: `docs/saver.md` (seção "Grupos da sessão: membros e comunidades").

## [0.100.2] — 2026-11-17 — Piloto do Saver com limites do MAX (app 0.123.2)

### Fixed

#### api — saver

- **`saverLimits.ts`** — `isSaverPilot` e `effectiveSaverLimits` (puras): super admin em tenant sem o produto `SAVER` usa o preset `SAVER_MAX`. Antes os limites vinham dos entitlements ausentes (= 0) e o piloto do SAVER-47 recebia `PLAN_LIMIT_REACHED`.
- **`saverEffectiveLimits.ts`** (novo) — `loadSaverLimits` lê entitlements e, só para super admin, o produto (`IProductAccessReader`, sem cache novo).
- **`GetSaverOverviewUseCase.ts`** — limites efetivos e campo `pilot` (presenter e schema).
- **`RequestSaverExtractionUseCase.ts`**, **`SaverConfigUseCases.ts`** — validam `saver_groups`/`saver_group_scans_per_day` e `saver_auto_refresh_enabled` pelos limites efetivos.
- **`ProcessNextSaverItemUseCase.ts`** — item `requestedBySuperAdmin` em tenant sem produto grava sem teto de `saver_contacts`; com produto, teto do tenant.

#### app — saver

- **`SaverLimitBanner.tsx`**, **`SaverGroupsPage.tsx`**, **`strings.ts`** — com `pilot`, aviso "Modo piloto do super admin" com os limites do MAX; contagens e botão "Salvar contatos" funcionam (sem "0 de 0").

---

## [0.100.1] — 2026-11-17 — Checkout do Saver por link de redirecionamento (app 0.123.1)

### Added

- **Migration `20261117130000_add_saver_checkout_redirect_links`** — 6 links `saver-{lite|pro|max}-{mensal|anual}` para os checkouts Cakto do Saver; só acrescenta (`ON CONFLICT (slug) DO NOTHING`), nunca altera slug existente.

### Changed

- **`features/saver/plans/catalog.ts`**, **`strings.ts`** — anual da vitrine igual ao checkout da Cakto: "12x de R$ 23,90 no cartão ou R$ 231,38 à vista por ano" (LITE; PRO 32,90/318,45; MAX 39,90/386,30). A Cakto repassa a tarifa do parcelamento.
- **`features/saver/plans/SaverPlanCard.tsx`**, **`catalog.ts`** (`saverCheckoutPath`) — o botão da vitrine deixa de abrir o suporte e passa a abrir `/redirect/saver-<tier>-<período>` ("Assinar <plano>").

---

## [0.100.0] — 2026-11-17 — Acesso por produto e módulo Saver (app 0.123.0)

### Added

#### tenants / integrations — acesso por produto ([`docs/acesso-por-produto.md`](../docs/acesso-por-produto.md))

- **`resolveProductAccess.ts`**, **`planCatalog.ts`**, **`sharedEntitlements.ts`** — regra pura de produto (`AFFILIATES`, `CHAT`, `SAVER`): legado sem linha = ativo (sem backfill), produto novo sem linha = inativo; `resolvePlan(planSlug, permissions)` delega Afiliados a `resolveEffectivePlanSlug` e reconhece `copysync-saver-*`/`SAVER_{TIER}`; chaves compartilhadas (`whatsapp_sessions`, `telegram_sessions`) = maior entre os produtos ativos.
- **Migrations `20261117110000_create_tenant_products`, `20261117110100_add_audit_action_tenant_product_changed`** — tabela `tenant_products` (só `CREATE TABLE`, sem INSERT) e `TENANT_PRODUCT_CHANGED`.
- **`productGate.ts`**, **`app/productRoutes.ts`** — gate HTTP logo após `tenantHook` por `withProduct` + `ROUTE_PRODUCT_MAP`, atrás de `PRODUCT_ACCESS_GATE_MODE=off|log|enforce` (padrão `off`). Produto novo sempre exigido; legado só em `enforce`; falha de leitura bloqueia só produto novo (503); super admin passa. Teste falha se rota de produto ficar sem âncora.
- **`ApplyBillingEventUseCase.ts`**, **`ProvisionTenantUseCase.ts`**, **`PrismaBillingReconcileRepository.ts`**, **`productBilling.ts`** — webhook, provisionamento e reconciliação por produto; caminho de Afiliados sem linha de produto inalterado; linha `source=ADMIN` nunca desativada; preset de produto novo sem as chaves compartilhadas + merge.
- **`PUT /admin/tenants/:tenantId/products/:product`** (`SetTenantProductUseCase`) — concessão manual pelo super admin, auditada. `GET /tenants`, `/me`, login e `GET /subscription` ganham `products`.
- Segundo plano e públicas (envio de ofertas, sync de membros, captura, ingestão do chat, rodízio e vitrine públicos, extensão por cookie) respeitam Afiliados/Chat inativo em `enforce`.
- `/admin/plan-entitlements`: cada recurso só é editável nos planos do produto dono (400 no PUT cruzado).

#### saver — módulo Saver ([`docs/saver.md`](../docs/saver.md))

- **Migrations `20261117120000_create_saver_tables`, `20261117120100_add_audit_actions_saver`, `20261117120200_add_saver_plan_presets`** — tabelas do Saver (base de contatos da plataforma única por telefone/LID, vínculos por grupo do tenant, extrações, fila, liberações, config) e presets `SAVER_LITE/PRO/MAX`.
- **`IMessagingEngine.getGroupMembers`** (Baileys; Telegram não suportado; remoto) e `ENGINE_RATE_LIMITED` só na leitura de grupo.
- **`modules/saver/*`** — resumo, grupos da sessão, pedido/cancelamento/remoção com limites sob advisory lock por tenant, passo da extração com teto `saver_contacts` transacional e pausas com teto de 24 h, manutenção de extrações órfãs (sessão excluída), exportação CSV/vCard por stream auditada, config e liberação de exportar, base da plataforma só super admin (cursor keyset assinado, nome da conta, exportação auditada).
- **`SaverExtractionJob`** — só no `worker`, sob `SAVER_EXTRACTION_WORKER_ENABLED` (padrão `false`; ligar no `http` e no `worker`).
- Audiência `saver` (`SAVER_AUDIENCE`, padrão `super_admin`; flag em `/admin/plan-entitlements`): fora da audiência = 403 `SAVER_UNAVAILABLE`. Plano de Afiliados nunca dá Saver.

#### Painel (app/)

- **`features/products/*`**, menu por produto com cadeado, `ProductRoute`/`ProductHomeRedirect`, 403 `PRODUCT_UNAVAILABLE` leva à vitrine, assinatura com um cartão por produto.
- **`features/saver/*`**, **`features/saverAdmin/*`** — Saver no menu (só com audiência), Grupos, Exportar, Configurações, Planos (`/saver/plans`) e Base de contatos (`/admin/saver`), com privacidade, i18n e claro/escuro.

### Fixed

- **`PrismaTenantUsageReader.ts`** — `GET /subscription` passa a trazer o uso das chaves `saver_*` (grupos, contatos, leituras em 24 h).
- **`SubscriptionPlanCard.tsx`**, **`SubscriptionLimitsTable.tsx`** — plano ativo mostra "Trocar de plano"; tenant só-Saver não vê aba Telegram; limite sem contador mostra "—".
- **`SaverGroupsPage.tsx`**, **`SaverPlansPage.tsx`** — conta sem plano Saver vê "plano não inclui" (modo piloto para super admin) em vez de "0 de 0"; exportação nunca vira "todos" por marcação obsoleta; super admin troca plano na vitrine.
- **`productAccess.ts`** — super admin vê todos os produtos destravados no painel (a API já o deixava passar).

### Changed

- **`BaileysErrorTranslator.ts`** — `translateGroupReadError` traduz limite de taxa para 429 só na leitura de grupo; envio e pareamento seguem 503.

#### Ordem de deploy

1. Deploy com `PRODUCT_ACCESS_GATE_MODE=off` (padrão), `SAVER_EXTRACTION_WORKER_ENABLED=false`, `SAVER_AUDIENCE=super_admin`. Nada muda para clientes.
2. `log` na Render ≥ 48 h sem `would_block` em tenants existentes; depois `enforce`.
3. Só então ligar a fila do Saver e conceder o Saver a pilotos.

---

## [0.99.0] — 2026-11-16 — Nível do tenant pelas permissões da assinatura

### Added

#### integrations / tenants ([`docs/arquitetura-central-billing.md`](../docs/arquitetura-central-billing.md))

- **`planPresets.ts`**, **`billing.routes.ts`**, **`ApplyBillingEventUseCase.ts`**, **`HubSubscriptionsClient.ts`**, **`subscriptionReconcile.ts`** — o nível do tenant passa a vir das permissões da assinatura: `resolveEffectivePlanSlug` (permissão `COPYSYNC_*` mais alta; sem nenhuma reconhecida, o `planSlug`). Antes `permissions` era descartado na borda, então editar as permissões de uma assinatura na central não mudava o nível. Agora a rota leva o campo ao use case, o cliente da central o copia de `GET /integrations/subscriptions` e evento, corte pela união e reconciliação usam a mesma função. Permissão desconhecida gera `warn` sem derrubar o evento; central sem o campo segue pelo `planSlug` (os 7 planos `copysync` de produção já trazem a permissão do próprio nível: nenhum tenant muda de nível).

- **`ApplyBillingEventUseCase.test.ts`** — trava a suspensão e a reativação feitas pelo admin da central: `subscription.canceled` sem outra assinatura válida leva o tenant a `CANCELLED` sem apagar dados; `subscription.activated` volta a `ACTIVE`; `adminBlockedAt` continua vencendo. Doc: seção "Suspensão pelo admin da central" e contrato da renovação Cakto por aplicação.

#### Ordem de deploy

- Subir esta versão **antes** da API da central 1.96.0 (que passa a emitir `subscription.updated` quando as permissões de uma assinatura mudam).

## [0.98.2] — 2026-11-16 — Caçador: super admin sem a janela de 48 h do ranking

### Changed

#### campaigns ([`docs/cacador-de-ofertas.md`](../docs/cacador-de-ofertas.md))

- **`rankingReuse.ts`**, **`SendRankingItemUseCase.ts`**, **`SendRankingRemainderUseCase.ts`**, **`OfferHuntHistoryUseCases.ts`**, **`offerHunt.routes.ts`** — super admin (pelo token, `ignoreAgeLimit`) envia itens do ranking de execução com mais de 48 h; o GET da execução devolve `rankingReusable: true` para ele (botões liberados no painel, sem mudança no app) e o "Enviar todos" (só super admin) não expira. Demais usuários seguem com a janela de 48 h.

---

## [0.98.1] — 2026-11-16 — Story: selo igual ao % do cupom

### Fixed

#### offer-story ([`docs/story-de-oferta.md`](../docs/story-de-oferta.md))

- **`computeStoryPrice.ts`** — com cupom em %, o "De" riscado passa a ser o preço atual sem cupom (antes: o preço original da loja). O selo De→Por somava o desconto da loja ao do cupom: cupom 50% em produto de 75,91 por 63,00 saía "-59%". Agora sai "-50%", De 63,00 → Por 31,50. Sem % de cupom nada muda.
- **`offerStorySample.ts`** — amostra das miniaturas com cupom sem %, para o selo continuar coerente com o preço pronto da amostra (miniaturas iguais, sem regenerar).

---

## [0.98.0] — 2026-11-16 — Caçador: repetidos de outra busca no detalhe da execução

### Added

#### campaigns ([`docs/cacador-de-ofertas.md`](../docs/cacador-de-ofertas.md))

- **`OfferHuntHistoryUseCases.ts`** (`GetOfferHuntRunUseCase`) — `GET /offer-hunts/:id/runs/:runId` devolve `repeatedProductIds`: itens do ranking já entregues por outra execução da caçada dentro de `repeatAfterDays` (mesma regra do `SendRankingRemainderUseCase`, por marca). Só calculado com ranking reaproveitável (≤ 48 h); senão vazio. O painel mostra o selo em vez do botão "Enviar".

---

## [0.97.0] — 2026-11-16 — Caçador: reaproveitar o ranking e audiência por flag no admin

### Added

#### campaigns ([`docs/cacador-de-ofertas.md`](../docs/cacador-de-ofertas.md), spec `.specs/features/hunter-ranking-reuse/`)

- **`SendRankingItemUseCase.ts`** — `POST /offer-hunts/:id/runs/:runId/ranking/:productId/send`: envia manualmente uma oferta "fora do corte" do ranking (execução ≤ 48 h), com os portões da marca, link/preço atualizados e repetição respeitada; achado com `fromRanking = true`, que **não** conta no teto `offer_hunter_finds_per_day` nem no "enviadas" da execução; chave de envio `hunt:<findId>` (idempotente com aprovar/retomada).
- **`SendRankingRemainderUseCase.ts`** — `POST …/ranking/send-all` só para super admin (403 para os demais): envia todas as não escolhidas, devolve `{ sent, skipped }`, para em erro de portão ou de entrega devolvendo o parcial.
- **`GET /offer-hunts/:id/runs/:runId`** — `sentProductIds` e `rankingReusable`.

#### tenants

- **`SetFeatureAudienceUseCase.ts`** / **`PUT /admin/plan-entitlements/:key/audience`** — flag "Só super admin" por recurso (hoje o Caçador) em `platform_settings.feature_audience`, lida a cada pedido, com auditoria; `OFFER_HUNTER_AUDIENCE` vira só valor inicial.

### Breaking Changes

- Nenhuma. **Migration**: `20261117100000_offer_hunt_find_source` (`offer_hunt_finds.fromRanking`).

## [0.96.1] — 2026-11-16 — Caçador: prévia do link nas ofertas do Mercado Livre

### Fixed

#### campaigns

- **`HuntFindDelivery.ts`** — ofertas do caçador no Mercado Livre saíam sem foto e, portanto, sem prévia do link (produção: 28 de 31 ofertas `HUNTER`/ML sem `imageUrl` desde 2026-11-13; Shein normal). A entrega pegava a foto só do `ResolveAffiliateProductUseCase`, cuja leitura de `produto.mercadolivre.com.br/MLB-…` volta sem foto. Agora, sem foto no Resolve, usa a foto do achado (catálogo do hub, só https em host da marca), gravada no storage como no gerador.

## [0.96.0] — 2026-11-13 — Excluir Página de Ofertas e descarte de envios de sessão excluída

### Added

#### storefront ([`docs/pagina-de-ofertas.md`](../docs/pagina-de-ofertas.md), spec `.specs/features/storefront-delete/`)

- **`DeleteStorefrontUseCase.ts`** / **`POST /api/storefront/delete`** — exclui a página inteira: só `ADMIN` do tenant ou super admin, senha do usuário logado, transação com lock na página que libera o subdomínio **sem reserva** (`IPublicSlugRegistry.releaseWithoutReservation`), apaga página e ofertas e audita `STOREFRONT_DELETED` (slug, ofertas, imagens, `bySuperAdmin`); imagens removidas do storage após o commit.
- **`GET /api/storefront`** — `canDelete`; conta sem plano mas com página recebe 200 com `planLocked: true` e `storefront.offersCount` (só para poder excluir; demais rotas seguem 403).

#### auth ([`docs/seguranca-login.md`](../docs/seguranca-login.md))

- **`ConfirmUserPasswordUseCase.ts`** / **`PrismaPasswordConfirmationRepository.ts`** — confirmação de senha para ação sensível: tentativa reservada antes do bcrypt, 401 `INVALID_CREDENTIALS` genérico, 5 erros em 15 min → 429 `PASSWORD_CONFIRMATION_LOCKED` com `Retry-After`.

### Fixed

#### campaigns / sessions ([`docs/fila-de-envio.md`](../docs/fila-de-envio.md))

- **`PrismaOfferDispatchRepository.ts`** / **`ProcessDueOfferDispatchesUseCase.ts`** / **`DeleteSessionUseCase.ts`** — envio `QUEUED` de sessão excluída vira `SKIPPED`/`SESSION_DELETED` na hora (ao excluir a sessão e por lote no tick) e não ocupa vaga do claim; antes esperava ~6 h.

### Breaking Changes

- Nenhuma. **Migrations**: `20261116100000_add_audit_action_storefront_deleted`, `20261116100100_create_password_confirmation_attempts`, `20261116100200_sessions_deleted_partial_index`.

## [0.95.1] — 2026-11-13 — Sugestão da IA do caçador, config do gerador com sessão excluída e percentual único no Story

### Fixed

#### campaigns

- **`AiHuntConfigSuggester.ts`** / **`SuggestHuntConfigUseCase.ts`** — "Gerar com IA" falhava quando o provedor de IA recusava/caía (visto em produção: `success=false`, sem tokens) e o painel mostrava erro genérico. 1 nova tentativa em indisponibilidade (não em timeout/429), log com motivo/status, qualquer falha devolve a reserva do teto 5/dia; amostra com pausas menores e orçamento de 20 s.
- **`huntConfigPrompt.ts`** / **`hunterAiLimits.ts`** — `maxOutputTokens` 700 → 1500 (o JSON com motivos passava do limite); JSON cortado é fechado; número/booleano como texto e categoria pelo nome passam a valer (capacidades seguem estritas).
- **`MercadoLivreHubClient.ts`** — bootstrap reaproveitado por 60 s na mesma sessão (amostra: 7 requisições em vez de 12).
- **`PrismaOfferGeneratorConfigRepository.ts`** — `find`/`listGroups` ignoram sessão com `deletedAt`: a config do gerador não devolve mais sessão excluída nem os grupos dela (salvar falhava com 404 `NOT_FOUND`); com parte das sessões excluída, a oferta sai pelas vivas.

#### offer-story

- **`storyLayoutModel.ts`** — a arte mostra um único percentual, o do selo (preço cheio → preço final com cupom); o % do cupom só vira rótulo quando não há selo. Antes selo (ex.: 89%) e chip do cupom (-80%) divergiam.
- **`storyHeadline.ts`** / **`RenderOfferStoryUseCase.ts`** — título de IA com percentual ou número fora do nome do produto é descartado.

## [0.95.0] — 2026-11-13 — Caçador multimarca (Mercado Livre) e IA de configuração

### Added

#### campaigns ([`docs/cacador-de-ofertas.md`](../docs/cacador-de-ofertas.md), spec `.specs/features/offer-hunter-multi/`)

- **`HuntProvider.ts`** / **`IHuntProviderAdapter`** / **`HuntProviderRegistry`** — caçada com marca (`SHEIN`, `MERCADO_LIVRE`), capacidades por marca (filtros, ordenações, hosts de foto, id do produto), sessão, URL do produto e fonte de catálogo por adaptador; `GET /options?provider=` e `GET /options/providers`.
- **`MercadoLivreHubClient.ts`** / **`mercadoLivreHubMapper.ts`** — busca do hub de afiliados ML (`POST /affiliate-program/api/hub/search`, sonda da Render aprovada 2026-11-13): categoria, ganhos extras, mais vendidos, ordenação, páginas de 18; comissão do chip do hub; sem chip → tabela oficial por categoria marcada `commissionEstimated` ou cartão descartado.
- **`mercadoLivreBootstrap.ts`** — bootstrap ML compartilhado; no hub só redirect para login recusa a sessão (403/WAF = indisponível); nunca segue redirect sem https.
- **`SuggestHuntConfigUseCase`** / **`POST /offer-hunts/ai-suggest`** — IA preenche os filtros da marca (intenção ou "IA escolhe o produto" com amostra de até 5 consultas), validação por capacidade, nada salvo; teto 5 sugestões/dia por conta (`offer_hunt_ai_suggestions`).
- **`marketplaceRiskNotice.ts`** — aviso de risco do caçador para Mercado Livre (versão 2026-11-13); escopo `OFFER_HUNTER` fail-closed para marca sem aviso.

### Changed

- **`scoreHuntCandidate.ts`** — fatores por capacidade e renormalização; sem comissão secundária usa 100% da primária; notas Shein idênticas (teste de 500 casos).
- **`RunOfferHuntUseCase`** / **`HuntFindDelivery`** / presenter — sem marca fixa; repetição por `provider + productId`; teto 10/dia somando marcas.

### Breaking Changes

- Nenhuma de contrato existente (`goodsId` mantido nas respostas por compatibilidade). **Migrations**: `20261115100000_offer_hunter_multi_provider`, `20261115100100_offer_hunt_ai_suggestions`.

## [0.94.0] — 2026-11-12 — Caçador: recusas por filtro, comissão de 1ª compra, ranking guardado, envio real e reenvio

### Added

#### campaigns ([`docs/cacador-de-ofertas.md`](../docs/cacador-de-ofertas.md))

- **`matchHuntFilters.ts`** (`huntFilterRejections`, `countHuntRejections`) / **`RunOfferHuntUseCase.ts`** — cada execução grava em `offer_hunt_runs.rejectedBy` quantos candidatos cada filtro local barrou (todas as chaves, dado ausente conta) + `repeated`; sai no `Run` e no `POST /:id/run`. Explica o "0 no filtro" sem mudar o passa/não passa.
- **`RunOfferHuntUseCase.ts`** / **`PrismaOfferHuntMapper.ts`** (`rankingOf`/`rankingToData`) — ranking da execução (até 15, lista fechada, sem link/token) gravado em `offer_hunt_runs.ranking` e exposto no `Run`; o item ganhou desconto, comissões 1ª compra/recompra/extra, vendas, avaliações e nota.
- **`PrismaOfferHuntFindRepository.ts`** / **`OfferHuntPresenter.ts`** — `Find` ganha `dispatchStatus`, `sentAt` e `destination { groupName, sessionName }` (disparo mais recente da oferta, `tenantId` em todo filtro), `resendCount` e `lastResentAt`. O `SENT` do achado segue = "entregue à fila".
- **`ResendHuntFindUseCase.ts`** / **`HuntFindDelivery.resend`** / rota `POST /api/offer-hunts/finds/:findId/resend` — reenvio de achado já entregue para o destino atual, link/preço/foto atuais, `sourceKey` `hunt:<findId>:r<ms>`; não conta no teto do dia nem na guarda de 24. 409 `OFFER_HUNT_RESEND_NOT_DELIVERED` (sem oferta) e `OFFER_HUNT_RESEND_PENDING` (disparo na fila ou reenvio há < 60 s, CAS em `lastResentAt`).
- **`OfferHunterInfoUseCases.ts`** — `GET /settings` devolve `groupName` do grupo de destino.

### Changed

- **`HuntCandidate.ts`** / **`matchHuntFilters.ts`** / **`validateHuntDefinition.ts`** — filtro de comissão de 1ª compra com operador (`commissionOperator` `GT`/`GTE`/`LT`, enum `HuntCommissionOperator`) sobre `minCommissionPercent` 0–50 (acima = 422). Sem % → operador null; % sem operador → `GTE`.
- **`RunOfferHuntUseCase.ts`** / **`validateHuntDefinition.ts`** / **`huntPresets.ts`** / **`OfferHunterInfoUseCases.ts`** — a faixa da Shein (`commRate`/`categoryRate`) filtra a comissão de **recompra**: o caçador não chama mais `categoryRate`, ignora `commissionBand` gravada (inclusive em caçada antiga), grava sempre `ANY` e `GET /options` devolve `commissionBands: []`. "Maior comissão" = `GTE 15` local.

### Breaking Changes

- Nenhum contrato removido: `commissionBand` no corpo é aceito e ignorado; campos novos são aditivos.
- Migrations: `20261114100500_add_offer_hunt_run_rejections`, `20261114100600_add_offer_hunt_commission_operator` (enum + backfill `GTE` onde havia % e faixa → ANY), `20261114100700_add_offer_hunt_run_ranking`, `20261114100800_add_offer_hunt_find_resend`. Só na Render (boot do container).

### Fixed

- **`PrismaOfferDispatchRepository.ts`/`EnqueueOfferUseCase.ts`/`OfferSendControlUseCases.ts`** — oferta do Caçador (`HUNTER`) tratada como manual igual ao gerador: no claim, vencida sai antes das capturas do monitoramento da sessão, e no LIMIT do tick a faixa com envio manual na cabeça vem antes; no agendamento (`openNotBefore` com `MANUAL_OFFER_ORIGINS`) não fica atrás de captura agendada no futuro; gap, janela e 1 por sessão mantidos (incidente 2026-11-13, 3.465 capturas à frente).

### Fixed (revisão)

- **`ResendHuntFindUseCase.ts`** / **`HuntFindDelivery.ts`** — reenvio não duplica: claim atômico incrementa `resendCount`, `sourceKey` determinístico `hunt:<findId>:r<n>` (retry reusa); bloqueado com `SEND_TIMEOUT` recente; teto de 10 reenvios/dia por conta (429 `OFFER_HUNT_RESEND_DAILY_LIMIT`).
- **`PrismaOfferDispatchRepository.ts`** — fila justa: até metade das vagas do tick para manuais; com 1 vaga, monitoramento atrasado > 600 s vai antes (sem starvation).
- **`offerHunt.routes.ts`** — ranking sob demanda: lista de execuções traz `hasRanking`; `GET /:id/runs/:runId` devolve o ranking.
- **Migration `20261114100600`** — não regrava `commissionBand` (irreversível); `minCommissionPercent` legado limitado a 50.

## [0.93.2] — 2026-11-12 — Caçador: 1ª busca imediata

### Fixed

#### campaigns

- **`huntSchedule.ts`** (`huntRunDueAt`) / **`OfferHuntCrudUseCases.ts`** — criar, editar e retomar agendavam `agora + intervalo`, então a 1ª busca esperava o intervalo inteiro (ex.: 1 h). Agora `max(agora, última busca + intervalo)` dentro da janela: caçada nova busca no próximo tique do job; caçada que acabou de rodar não é antecipada.

## [0.93.1] — 2026-11-12 — Super admin aceita o aviso do Caçador de Ofertas

### Changed

#### integrations

- **`AcceptMarketplaceRiskUseCase.ts`** — super admin pode aceitar o aviso no escopo `OFFER_HUNTER` (a prévia só aparece para ele); aceite gravado com o id dele e `bySuperAdmin: true` na auditoria. No aviso Shein do link (`AFFILIATE_LINK`) segue 403.

## [0.93.0] — 2026-11-12 — Caçador de Ofertas (Shein, MAX, prévia super admin)

### Added

#### campaigns — Caçador de Ofertas ([`docs/cacador-de-ofertas.md`](../docs/cacador-de-ofertas.md))

- **`SheinCatalogClient.ts`** / **`ISheinCatalogClient.ts`** — catálogo de comissão da Shein (`seller/activity/category|categoryRate|goods/list|goods/search`) com 5 headers fixos, sem anti-bot; `goodsList: null` = fonte indisponível.
- **`domain/services/hunter/`** — filtros locais, nota 0–100 com fatores (`HUNT_SCORE_WEIGHTS`), predefinições, agenda, validação e prompt da IA (funções puras).
- **`RunOfferHuntUseCase.ts`** — portões (plano Shein → caçador → credencial → aceite `OFFER_HUNTER` → saldo → 24 execuções/dia), até 3 páginas, repetição dentro do lock do teto, IA opcional com fallback, pausa por 3 falhas/credencial recusada.
- **`AiHuntCandidateRanker.ts`** — 1 chamada `IAiTextGenerator` por execução, títulos como dado não confiável, saída validada.
- **`HuntFindDelivery.ts`** / **`HuntFindDecisionUseCases.ts`** — entrega via Resolve (`riskScope: OFFER_HUNTER`) + `OfferTextComposer` + `EnqueueOffer` (`origin HUNTER`, `sourceKey hunt:<findId>`); aprovação por CAS, achado preso > 15 min retomável.
- **`OfferHuntSchedulerJob.ts`** — job no `worker` com lease, 3 por tique e 1 por tenant; flag `OFFER_HUNTER_JOB_ENABLED` (padrão `false`, só na Render).
- **`offerHunt.routes.ts`** — `/api/offer-hunts` (CRUD, run manual 10/min, histórico com cursor assinado, aprovar/dispensar, uso, opções, destino, `/access`); portão `OFFER_HUNTER_AUDIENCE` (`super_admin` padrão | `entitled`).
- **Repositórios Prisma do caçador** — teto diário atômico (advisory lock), claim por CAS, histórico preservado ao excluir caçada.

#### tenants

- **`entitlementKeys.ts`** / **`planPresets.ts`** — `offer_hunter_enabled` (MAX) e `offer_hunter_finds_per_day` (MAX 10; ausente = 0).
- **`adminEditableEntitlements.ts`** / **`SetPlanEntitlementUseCase.ts`** / **`planEntitlementAdmin.routes.ts`** — admin de planos edita chave inteira com faixa (0–100), mesma propagação e auditoria.
- **`PrismaTenantUsageReader.ts`** / **`subscriptionLimits.ts`** — uso do gerador sem ofertas `HUNTER`; uso diário de ofertas garimpadas.

#### integrations

- **`MarketplaceRiskScope`** — aceite de risco com escopo (`AFFILIATE_LINK` padrão, `OFFER_HUNTER`), unique por escopo; fluxos atuais sem mudança.

### Changed

- **`PrismaOfferRepository.ts`** — `offer_generations_per_day` não conta ofertas `origin = HUNTER`.
- **`IBroadcastGroupUsageReader`** — destino do caçador entra na união de `broadcast_groups`.

### Breaking Changes

- Nenhuma de contrato existente. **Migrations**: `20261114100000_add_offer_hunter_entitlements`, `…100100_add_offer_origin_hunter`, `…100200_create_offer_hunter_tables`, `…100300_add_risk_acceptance_scope`, `…100400_add_offer_hunt_find_image` (rodam no boot da Render). Envs novas: `OFFER_HUNTER_AUDIENCE`, `OFFER_HUNTER_JOB_ENABLED`.

## [0.92.1] — 2026-11-12 — Link Shein compartilhado pelo app

### Fixed

#### campaigns

- **`HttpShortLinkExpander.ts`** (`onelinkTarget`) — `onelink` gerado pelo botão Compartilhar do app da Shein dava `OFFER_URL_UNSUPPORTED` ("Link não suportado") mesmo com plano e credencial. Causa: nesse formato o `input#url` aponta para o salto do app (`api-shein.shein.com/h5/sharejump/appjump`), fora da allowlist. Agora, quando o `input#url` não é aceito, o produto vem do `goods_id` do `input#deeplink` e vira `br.shein.com/product-p-<id>.html` (montada só com dígitos; nada é requisitado).

**Migration Prisma**: não. **Breaking**: não.

## [0.92.0] — 2026-11-12 — Ordem dos grupos e intervalo zerado no gerador de ofertas

### Added

#### campaigns

- **`migrations/20261113200000_add_offer_destination_position`** / **`schema.prisma`** — `offer_destinations.position` (ordem de envio dos grupos do gerador dentro da sessão). Linhas antigas recebem a ordem de gravação (`createdAt`, desempate pelo id da conversa).
- **`PrismaOfferGeneratorConfigRepository.ts`** — grava `position` na ordem de `conversationIds` e lê por `position`. Antes a leitura ordenava por `createdAt`, que é o mesmo instante para todos os grupos (gravados numa transação), então a ordem era indefinida.

### Changed

#### campaigns

- **`OfferGeneratorConfigUseCases.ts`** / **`offer.schema.ts`** — intervalo entre envios aceita 0 (0–3600 s), como o monitoramento. A fila já tratava `gapSeconds` 0.

**Migration Prisma**: sim (aditiva, com default). **Breaking**: não.

## [0.91.2] — 2026-11-12 — Id do Postgres da Render com sufixo

### Fixed

#### metrics

- **`infraCostRenderResources.ts`** — o "Service ID" do Postgres na Render vem com sufixo (`dpg-<id>-a`); o padrão só aceitava `dpg-<id>`, e sem o sufixo a API da Render devolve 404 (`not_found` com `key: postgres` em produção, horas dos recursos sem linha). Aceita um segmento extra e tolera aspas em volta do valor inteiro da env. URL `redis://…` no lugar do id continua ignorada com `invalid_id` (sem logar o valor).

## [0.91.1] — 2026-11-12 — Aviso do job de custos diz qual recurso falhou

### Fixed

#### metrics

- **`InfraCostSnapshotJob.ts`** — o aviso `infra cost hour without render reading` passa a trazer `key` (api/worker/static/postgres/redis) do recurso que falhou, nunca o id. Em produção vinha só `reason: not_found`, sem dizer qual id da `INFRA_COST_RENDER_RESOURCES` corrigir. Aviso único por sequência agora considera motivo + chave.

## [0.91.0] — 2026-11-12 — Preço mensal fixo opcional por modelo de IA

### Added

#### metrics

- **`infraCostSettings.ts` / `infraCostCalculator.ts`** — `aiModelPrices[].billing` (`tokens` padrão; ausente = tokens, compatível com o salvo) e `monthlyUsd`. Mensal entra no fixo, proporcional às horas como os itens fixos; por cliente é rateado pelos tokens do modelo no mês (`tenantRates.aiMonthlyUsdPerToken` na lista paginada). Sem tokens no mês vai para o compartilhado com o aviso novo `ai_monthly_unused`. `totals.ai` passa a contar só a IA rateada a clientes (evita contar o mensal sem uso duas vezes no fechamento). `CloseInfraCostMonth` congela o modo.

## [0.90.1] — 2026-11-12 — Cotação na hora quando não há nenhuma

### Fixed

#### metrics

- **`infraFxFetchState.ts` / `InfraCostSnapshotJob.ts`** — sem cotação salva (tabela vazia ou a última com mais de 4 dias), o job busca a cotação na hora, em qualquer horário, e grava o `referenceDate` da fonte. Antes só buscava após 16h30 UTC e o painel ficava sem cotação logo após ligar o job. Lease, `fx.auto` e limite de tentativas iguais; a busca das 16h30 segue normal.

## [0.90.0] — 2026-11-12 — Custos por cliente e histórico (P3)

Custo de IA da plataforma por cliente, fechamento mensal congelado pelo job e rotas por cliente e de histórico. Rotas
seguem só com tabelas locais. Doc: `docs/custos-infraestrutura.md`.
**Migration Prisma**: sim (`create_infra_cost_months`: `infra_cost_months`, `infra_cost_month_tenants` com índice
`(month, totalUsd desc, tenantId)`). **Breaking**: não (rotas e campos novos).

### Added

#### API — `metrics`

- **`presentation/routes/infraCosts.routes.ts`** (+ schema, presenter) — `GET /api/admin/costs/tenants?month=&plan=&cursor=` (página de 50, cursor keyset assinado; inválido/expirado/de outro escopo → 400 `INFRA_COST_CURSOR_INVALID`) e `GET /api/admin/costs/history` (meses fechados dos 12 anteriores); só super admin.
- **`application/use-cases/ListInfraCostTenantsUseCase.ts`**, **`infraCostTenantCursor.ts`** — mês aberto pela conta do resumo e custo só da página (ordem `lower(nome), tenantId`); mês fechado congelado (ordem `totalUsd desc, tenantId`), com `sharedBasis`, `unallocated` e `excluded`.
- **`application/use-cases/GetInfraCostHistoryUseCase.ts`**, **`infrastructure/repositories/PrismaInfraCostReportReader.ts`** — total e por plano em USD e BRL pela cotação congelada; `statement_timeout` 2 s → 503 `INFRA_COST_READ_UNAVAILABLE`.
- **`application/use-cases/CloseInfraCostMonthUseCase.ts`**, **`infrastructure/jobs/InfraCostSnapshotJob.ts`** — passo de fechamento depois da banda e do build: espera até 24 h (força às 23:00 UTC com `usage_incomplete`), mês esquecido fecha depois (até 12, um por tick), idempotente; preços, cotação (`closingMethod`, `fx_fallback`) e `allocation` congelados.
- **`domain/services/infraCostCalculator.ts`**, **`infrastructure/repositories/PrismaInfraCostUsageReader.ts`** — IA da plataforma por tenant (`source = PLATFORM`, `success`) × `aiModelPrices`; `model_without_price` e `ai_tokens_missing` (token nulo fora dos tokens, nunca 0); Σ contratadas 0 rateia por sessão-hora, sem base = `shared_unallocated`.

### Fixed

- **`application/use-cases/GetInfraCostSummaryUseCase.ts`**, **`infrastructure/infraCostsContainer.ts`** (+ schema, presenter) — `GET /summary?month=<fechado>` recalculava com os preços atuais e divergia do histórico e da lista por cliente; agora lê a conta e a cotação congeladas (`infra_cost_months.totals.calculation`), `generatedAt` = fechamento e `closed: true` (campo novo, `false` nos outros casos). Avisos do fechamento no schema (`usage_incomplete` com `metrics`). JSON congelado ilegível recalcula com `closed: false`.

## [0.89.0] — 2026-11-12 — Custos proporcionais ao tempo (P2)

Job horário de snapshot dos custos no `worker` e custo do mês somado hora a hora, com projeção, sessão-hora e cotação
PTAX automática. Rotas seguem só com tabelas locais. Doc: `docs/custos-infraestrutura.md`.
**Migration Prisma**: sim (`create_infra_cost_snapshots`: `infra_resource_hours`, `tenant_session_hours`,
`infra_fx_rates`, `infra_usage_daily`). **Breaking**: não (campos novos no resumo).

### Added

#### API — `metrics`

- **`infrastructure/repositories/PrismaInfraCostSnapshotRepository.ts`** — `upsert` por `(hour, resourceKey)`, sessão-hora e banda com guarda `lastHour` (troca de dono não dobra), retenção de 400 dias em lotes.
- **`infrastructure/jobs/InfraCostSnapshotJob.ts`** — `INFRA_COST_SNAPSHOT_ENABLED` (default `false`), só `worker`/`all`; leases `infra-cost-snapshot`, `infra-fx-rate`, `infra-cost-build`, `infra-cost-retention`; instâncias do worker pelas amostras (Render como fallback); hora sem leitura não é inventada.
- **`infrastructure/sources/RenderInfraResourcePlanReader.ts`**, **`shared/config/infraCostRenderResources.ts`** — leitura da Render com timeout 5 s e `Retry-After`; `INFRA_COST_RENDER_RESOURCES` com prefixo por chave e fallback `WORKER_SCALER_SERVICE_ID`.
- **`infrastructure/sources/BcbPtaxFxRateSource.ts`**, **`BcbSgsFxRateSource.ts`**, **`domain/services/infraFxFetchState.ts`** — cotação 1×/dia após 16h30 UTC, PTAX → SGS → última, no máximo 1 nova tentativa 1 h depois.
- **`infrastructure/repositories/PrismaInfraTenantUsageReader.ts`**, **`PrismaInfraCostUsageReader.ts`** — sessão-hora e contratadas por tenant; horas, banda e build do mês.

### Changed

- **`domain/services/infraCostCalculator.ts`**, **`application/use-cases/GetInfraCostSummaryUseCase.ts`** (+ schema, presenter) — `basis: 'hours'` (Σ por hora, `missing_hours`, `plan_without_price`, `config_drift`), `totals.projected`, `idleCapacity`, `perSession.connected.sessionHours`/`perSessionHour`, `plans[].projectedShare`/`projectedCostPerTenant`; `?month=` aceita mês passado com dado (sem dado ou futuro → 400 `INFRA_COST_MONTH_UNAVAILABLE`).

## [0.88.0] — 2026-11-12 — Custos da infraestrutura (P1)

Super admin: configuração de preços (USD) em `platform_settings["infra_costs"]` e resumo do custo do mês corrente por
item, workspace, sessão e plano, em USD e BRL (cotação manual). Foto do momento × mês cheio, só tabelas locais (nunca
chama a Render). Doc: `docs/custos-infraestrutura.md`.
**Migration Prisma**: sim (`add_audit_action_infra_costs`). **Breaking**: não.

### Added

#### API — `metrics`

- **`domain/services/infraCostSettings.ts`** — tipo, parse (faixas, `key` única, limites, campo desconhecido → 400 `INVALID_INFRA_COST_SETTINGS` com `field`), valores iniciais e origem `default`/`saved`.
- **`domain/services/infraCostCalculator.ts`**, **`fxRate.ts`** — custo por item (fixo, por instância, uso, armazenamento), workspace, plano vizinho, marginal por sessão, rateio por contratadas (padrão) e conectadas, tenant médio, não alocadas só com amostra ≤ 10 min (`sessions_sample_stale`, `sessionsSampledAt` na resposta), `totalIsPartial`, avisos; cotação só por override.
- **`infrastructure/repositories/PrismaInfraCostSettingsRepository.ts`** — `get`/`save` com 409 `INFRA_COST_SETTINGS_CONFLICT`.
- **`infrastructure/repositories/PrismaInfraCostLiveReader.ts`** — última amostra de sessões (1 h) e instâncias **atuais** do worker (15 min, ≤ 2 min da mais nova); `statement_timeout` 2 s.
- **`infrastructure/repositories/infraCostReadTimeout.ts`** — timeout de leitura vira 503 `INFRA_COST_READ_UNAVAILABLE`, sem SQL nem erro do banco.
- **`application/use-cases/*InfraCost*UseCase.ts`**, **`presentation/routes/infraCosts.routes.ts`** (+ schema, presenter) — `GET`/`PUT /admin/costs/settings`, `GET /admin/costs/summary?month=` (outro mês → 400 `INFRA_COST_MONTH_UNAVAILABLE`); teto do worker lido do provider a cada chamada.
- **`shared/audit/IAuditLogRepository.ts`**, migration `add_audit_action_infra_costs` — `INFRA_COST_SETTINGS_CHANGED` com antes/depois.

## [0.87.0] — 2026-11-12 — Instâncias do worker no consumo

`GET /admin/ops/metrics/latest` devolve `workerInstances`: por instância viva do serviço worker, CPU %/RAM % da última
amostra da Render (corte de 2 min da instância atual) casados com o batimento (`sessions`, `pendingLogins`,
`maxSessions`, `rssMb`, `seenAt`). Casamento pelo sufixo da instância (`srv-<id>-<sufixo>`) como segmento inteiro do
host no `workerId` (`<HOSTNAME>-<pid>-<nonce>`). Doc: `docs/ops-metricas.md`.
**Migration Prisma**: não. **Breaking**: não (campo novo).

### Added

#### API — `metrics`

- **`domain/services/workerInstancesPolicy.ts`** — `matchWorkerInstances`/`workerIdHostSegments` (puras): amostra sem batimento e batimento sem amostra viram linha com o lado faltante `null`; sufixo parecido não casa; batimento mais novo vence; sem `WORKER_SCALER_SERVICE_ID` = vazio.
- **`application/use-cases/GetOpsMetricsLatestUseCase.ts`** — monta `workerInstances` com as linhas já lidas (`latestSince` + `listAlive`); nada novo no banco, sem Render.
- **`presentation/presenters/opsMetricsPresenter.ts`**, **`schemas/opsMetrics.schema.ts`** — contrato do campo.
- Testes da política (1 e 2 instâncias, sufixo parecido, sem amostra, sem batimento, instância trocada por deploy), do use case e da rota.

## [0.86.0] — 2026-11-12 — Worker separado da API no consumo

Com a api em `PROCESS_ROLE=http` e o serviço worker à parte, as amostras da Render do worker (`srv-<idDoWorker>-<sufixo>`)
caíam como `api` na aba Consumo. Novo `kind` `worker_service`: `srv-` igual a `WORKER_SCALER_SERVICE_ID` ou com prefixo
`<id>-`. Sem a env (ou inválida), comportamento antigo. Doc: `docs/ops-metricas.md`.
**Migration Prisma**: não. **Breaking**: não (valor novo no enum `kind` das respostas).

### Added

#### API — `metrics`

- **`domain/services/opsMetricsSeriesPolicy.ts`** — `opsResourceKind` recebe `workerServiceId` e devolve `worker_service` para o serviço e as instâncias (`-` no prefixo: `srv-ab` não casa `srv-abc`); `opsWorkerServiceId` confere `^srv-[a-z0-9]+$`.
- **`application/use-cases/GetOpsMetricsSeriesUseCase.ts`**, **`GetOpsMetricsLatestUseCase.ts`** — id do serviço worker opcional no construtor.
- **`infrastructure/samplerResourceIds.ts`**, **`infrastructure/opsMetricsContainer.ts`** — o sampler coleta também o `WORKER_SCALER_SERVICE_ID` válido (sem duplicar com `RENDER_RESOURCE_IDS`): o worker e as réplicas entram sem mexer na lista.
- **`presentation/routes/opsMetrics.routes.ts`** — lê `WORKER_SCALER_SERVICE_ID` na composição; **`schemas/opsMetrics.schema.ts`** — `worker_service` no enum `kind`.
- Testes da política (api, 1 e 2 instâncias, id parecido, sem env) e dos dois use cases.

## [0.85.1] — 2026-11-11 — Jobs de sessão só no processo dono

Incidente de 2026-11-11: o 1º worker (Private Service, `PROCESS_ROLE=worker`) subiu ao lado da api `all`, pegou envios
de oferta de sessões da api e falhou com `SESSION_NOT_CONNECTED` (claim global, engine local; 7 envios atrasados e
recuperados; worker suspenso). Agora todo job que usa a engine só trabalha com sessões cujo lease vivo é do próprio
processo (ou sem dono vivo). Com um único processo `all`, nada muda. Spec: `.specs/features/owner-scoped-jobs/`
(OWN-01..08). Doc: `docs/arquitetura-escala.md` §3.3 e §5.1, `docs/fila-de-envio.md` §2.2, `docs/rodizio-de-links.md`.
**Migration Prisma**: não. **Breaking**: não.

### Fixed

#### API — `campaigns`

- **`infrastructure/repositories/PrismaOfferDispatchRepository.ts`**, **`infrastructure/offersContainer.ts`** — `claimDue` exclui envio cuja sessão tem lease vivo de outro processo (anti-join, relógio `now() AT TIME ZONE 'UTC'`; `workerId` = `currentWorkerId()` no construtor; sequencial e concorrente). `sessionId` nulo nunca é excluído. `EXPLAIN` no descartável: subquery como `hashed SubPlan`, avaliada uma vez.

#### API — `link-rotation`

- **`infrastructure/jobs/LinkRotationMemberSyncJob.ts`**, **`infrastructure/repositories/PrismaLinkRotationMemberSyncStore.ts`**, **`application/use-cases/SyncLinkRotationMembersUseCase.ts`** — lease por processo `link-rotation-member-sync:<workerId>`; `listDue` só lista grupos das próprias sessões; o tick apaga leases do prefixo vencidos há mais de 1 dia; teto de 50 chamadas/min passa a ser por processo.
- **`shared/jobs/IJobLease.ts`**, **`shared/infrastructure/jobs/PrismaJobLease.ts`** — limpeza de leases vencidos por prefixo.

#### API — `sessions`

- **`application/services/InactiveTenantSessionDisconnector.ts`**, **`infrastructure/listeners/TenantSuspendedSessionListener.ts`** — tenant suspenso só grava status e desconecta sessões deste processo ou sem dono vivo; nunca toca sessão com lease vivo de outro processo.
- **`infrastructure/repositories/PrismaSessionRepository.ts`**, **`domain/contracts/ISessionRepository.ts`** — `markDisconnectedUnlessLeasedElsewhere` (condição de dono no próprio `UPDATE`) e `findWithInactiveTenant`; testes de integração com `TimeZone` ≠ UTC.
- **`infrastructure/jobs/InactiveTenantSessionSweepJob.ts`**, **`app/processJobs.ts`**, **`app/server.ts`** — job `inactiveTenantSweep` (`worker`/`all`, tick 30 s) desconecta as sessões locais de tenant ≠ `ACTIVE`, cobrindo a suspensão detectada em outro processo.
- **`app/sessionBootOrder.ts`**, **`app/server.ts`** — keeper do lease inicia antes do bootstrap das sessões: bootstrap longo não deixa o lease das primeiras sessões vencer.
- **`infrastructure/repositories/PrismaSessionRepository.ts`** — `markDisconnectedUnlessLeasedElsewhere` também exige, no próprio `UPDATE`, tenant ainda ≠ `ACTIVE` (tenant reativado entre a leitura e a desconexão não derruba o socket novo) e sessão ainda ≠ `DISCONNECTED` (listener × varredura não repetem desconexão nem auditoria), salvo `DISCONNECTED` com lease vivo do próprio processo (status gravado pelo `http` cujo comando de disconnect não chegou: a varredura do dono derruba o socket).
- **`infrastructure/jobs/InactiveTenantSessionSweepJob.ts`**, **`PrismaSessionRepository.findOrphanedWithInactiveTenant`** — ponto cego: sessão de tenant ≠ `ACTIVE` com dono morto (lease nulo/vencido) e status ativo não era varrida por ninguém. A varredura agora pega também essas (até 100 por tick) e aplica a mesma desconexão.

### Known issues

- **`WORKER_ID`** — nunca igual em dois processos (nunca em env compartilhada; o padrão gera id único por boot). Id igual: o filtro do dono não exclui nada e o incidente volta.
- **Gestor de Links** — sessão `CONNECTED` sem lease vivo (dono morto, fence) fica sem sync de membros até alguém adotá-la; o sync volta sozinho com o novo dono.
- **Papel `http`** — a suspensão grava `DISCONNECTED` e manda o `disconnect` ao dono pela fila; se o comando falhar, a varredura do dono corrige em ≤ 30 s.
- **Deploy** — por alguns minutos o processo antigo (lease global `link-rotation-member-sync`) e o novo (lease por processo) podem sincronizar os mesmos grupos: leitura dobrada passageira, sem efeito em dados.

- **`PrismaOfferDispatchRepository.claimDue`** — compara `notBefore` (`timestamp` sem fuso) com parâmetro `timestamptz`: com conexão em fuso a oeste de UTC o envio atrasa pelo fuso. Latente (banco da Render em UTC); fora do escopo.

---

## [0.85.0 · app 0.104.0] — 2026-11-11 — Subida automática dos workers

Com o escalador pronto, subir réplica ainda dependia de alguém olhar o alerta e clicar. Com `scalerMode = auto`, o
sistema pede +1 réplica quando a ocupação fica alta por tempo sustentado ou há sessão aguardando vaga, sem nunca reduzir.
Spec: `.specs/features/worker-scaling/` (WSCALE-14..16, 19; fase P4). Doc: `docs/workers-escala.md` (Automático).
**Migration Prisma**: não. **Breaking**: não. **Kill switch**: `scalerMode` ≠ `auto` (padrão) e
`WORKER_SCALER_ENABLED=false` (sem ele toda decisão vira `rejected` `SCALER_NOT_CONFIGURED`, 1×/h).

### Added

#### API — `sessions`

- **`infrastructure/jobs/WorkerAutoscalerJob.ts`** — tick de 60 s (`unref`) sob o lease `worker-autoscaler`; só age com `scalerMode = auto`. Gatilhos por `shouldScaleUp`: sessão aguardando além de `awaitingAlertSeconds` (contada ao vivo, `statement_timeout` 2 s) ou ocupação sustentada pelas amostras `sessions_*` do banco (reinício ou troca de dono não zera nem duplica). +1 réplica pelo `ScaleWorkersUseCase` (`checkPreconditions()` → `execute()`, `trigger = auto`), motivo fixo `auto: occupancy|awaiting`, `requestId` `auto:<balde de 5 min>`; nunca reduz. Recusa (`NO_OCCUPANCY_SAMPLES`, intervalo, teto, adoção, escalador) grava `rejected` no máximo 1×/h por código (lease `worker-autoscaler:rejected:<código>`). Limpeza de eventos com mais de 180 dias 1×/24 h (lease `worker-autoscaler:cleanup`).
- **`app/processJobs.ts`**, **`app/server.ts`**, **`infrastructure/lease/sessionLeaseContainer.ts`** — job `workerAutoscaler` em `WORKER_JOBS` (papéis `worker`/`all`), montado no container e parado no shutdown.

#### Painel (app/) — `workersAdmin`

- **`components/ScaleTab.tsx`**, **`rules.ts`**, **`strings.ts`** — cartão "Escala automática" na aba Escala: modo (Ligada só com `auto`), ajuda do que dispara (nunca reduz, teto `maxReplicas`, intervalo mínimo, depende do coletor) e, com `auto`, a última decisão automática (`latestAutoEvent`: a mais recente entre `lastEvent` do estado e o histórico carregado; sem campo novo na API). Motivo traduzido (`scaleEventReasonLabel`) também no histórico; recusa com o código traduzido (`autoScaleErrorMessage`).

### Changed

#### Painel (app/) — `workersAdmin`

- **`useWorkerSettings.ts`**, **`components/SettingsTab.tsx`**, **`strings.ts`** — a ajuda de modo, réplicas e tempos deixa de dizer "ainda sem efeito"; o chip "sem efeito por enquanto" do bloco de escala só aparece se `GET /admin/workers/scale` disser `not_configured` (leitura tolerante a falha: erro não mostra o chip).
- **`sessions/application/use-cases/ScaleWorkersUseCase.ts`**, **`domain/contracts/IWorkerScaleEventRepository.ts`** — comentários: o job usa `requestId` `auto:<balde>`.

#### Docs

- **`docs/workers-escala.md`** (Automático, o que não fazer), **`docs/arquitetura-escala.md`** (§3.2 autoescala deixa de ser diferida; §3.3 dono do `workerAutoscaler`), **`docs/ops-metricas.md`**, **`docs/produto-roadmap.md`**, **`AGENTS.md`**.

### Fixed (revisão da P4)

- **`WorkerAutoscalerJob.ts`** — janela do "sustentado" recomeça depois de cada subida (amostras anteriores ao início do intervalo mínimo da última escalada são ignoradas); com a adoção desligada o job não consulta a Render e só registra `ADOPTION_DISABLED` 1×/h; intervalo ativo e teto checados antes de ler a Render; recusas do job sempre 1×/h por código.
- **`workerAdmin.routes.ts`** — `GET /admin/workers/scale` devolve também `lastAutoEvent` (evento automático mais recente ou `null`).
- **`workersAdmin/rules.ts`**, **`useWorkerScale.ts`**, **`components/ScaleTab.tsx`**, **`strings.ts`** (app) — cartão "Escala automática" lê o `lastAutoEvent` (API sem o campo cai no `lastEvent`): manual mais novo não tira o automático e histórico sem automático na 1ª página não esconde a decisão; `lastEvent.id` novo relê a 1ª página do histórico. Chip "Ligada" só com escalador pronto e adoção ligada (senão "Ligada, sem efeito até…"). Ajuda: ocupação exige o coletor, sessão aguardando não; intervalo mínimo vale também após falha incerta.
- **`docs/workers-escala.md`**, **`docs/arquitetura-escala.md`**, **`AGENTS.md`** — mesma regra do coletor e o comportamento novo do job; requisitos WSCALE-01..17, 19.
- **`WorkerAutoscalerJob.ts`**, **`PrismaSessionAdoptionRepository.ts`**, **`ISessionAdoptionRepository.ts`** — aguardando conta só pedido posterior ao início do último intervalo (`countAwaitingCapacity(…, { requestedAfter })`, comparado em UTC): sessão que pediu antes da subida aguarda o boot da réplica nova sem disparar outra. Já no teto pelo último `succeeded`, o job lê as réplicas ao vivo antes de recusar (1×/h; silenciado não lê): réplica mudada fora do painel não trava o automático.
- **`WorkerAutoscalerJob.ts`** — no teto, a leitura ao vivo das réplicas usa lease próprio de 5 min (`worker-autoscaler:ceiling-check`, ≤ 12/h) separado da recusa (1×/h, sempre após a leitura): redução fora do painel é vista em ≤ 5 min, não em até 1 h.
- **`workersAdmin/strings.ts`**, **`components/ScaleTab.tsx`** (app) — motivo `auto: adoption_disabled` traduzido; recusa 0/0 mostra só "—" sem seta.

## [0.84.0 · app 0.103.0] — 2026-11-11 — Escala dos workers por decisão do super admin

Subir ou reduzir réplicas do worker exigia o painel da Render, sem regra de capacidade nem rastro. O super admin passa a
pedir a escala em `/admin/workers/scale`, com as regras de WSCALE-12, evento antes da chamada e auditoria. Spec:
`.specs/features/worker-scaling/` (WSCALE-09, 11..14, 19; fase P3). Doc: `docs/workers-escala.md` (Escala).
**Migration Prisma**: sim (`20261111150000_create_worker_scale_events`). **Breaking**: não. **Kill switch**:
`WORKER_SCALER_ENABLED=false` por default (D8/D10): sem ela nada chama a Render; ligar só após o T25 (smoke real, dono).

### Added

#### API — `prisma`

- **`prisma/migrations/20261111150000_create_worker_scale_events/migration.sql`**, **`schema.prisma`** — tabela `worker_scale_events` (`trigger`, `actorUserId` nulo = sistema, réplicas de/para, motivo, `outcome`, `error` curto, `requestId` único).

#### API — `sessions`

- **`domain/contracts/IWorkerScaleEventRepository.ts`**, **`infrastructure/repositories/PrismaWorkerScaleEventRepository.ts`** — gravar, atualizar resultado, último sucesso, busca por `requestId`, lista por cursor opaco, limpeza de 180 dias em lotes (job da P4).
- **`domain/contracts/IWorkerScaler.ts`**, **`infrastructure/scaler/RenderWorkerScaler.ts`**, **`NotConfiguredWorkerScaler.ts`**, **`workerScaler.ts`** — porta e adaptador Render (`GET /services/{id}`, `/instances`, `POST /scale`; timeout 5 s; 429 com `Retry-After`; recusa com disco ou autoescala nativa); sem as três envs o estado é `not_configured` com `missing` (só nomes).
- **`shared/config/env.ts`** — `WORKER_SCALER_ENABLED` (default `false`) e `WORKER_SCALER_SERVICE_ID` (`^srv-[a-z0-9]+$`; inválido = ausente, 1 `warn` sem o valor, boot segue). Valem no `http` e no `worker`.
- **`shared/errors/internal/WorkerScalingErrors.ts`** — `SCALER_NOT_CONFIGURED`, `SCALER_UNAVAILABLE` (503), `SCALER_RATE_LIMITED` (429), `SCALER_SERVICE_NOT_SCALABLE`, `SCALER_MODE_OFF`, `ADOPTION_DISABLED`, `SCALE_TARGET_OUT_OF_RANGE` (400), `SCALE_TARGET_UNCHANGED`, `SCALE_COOLDOWN_ACTIVE`, `SCALE_DOWN_WOULD_EXCEED_CAPACITY` (409 nos demais).
- **`application/use-cases/ScaleWorkersUseCase.ts`** — regras na ordem: modo `off`, adoção, faixa, estado ao vivo, disco/autoescala, passo +1 do automático, intervalo mínimo, capacidade na redução, alvo igual. `requested` antes de `scaleTo` (sem retry) → `succeeded`/`failed`; recusa = `rejected` sem `requestId`; idempotente por `requestId`; auditoria `WORKER_SCALE_REQUESTED`. `checkPreconditions()` para a P4.
- **`RequestWorkerScaleUseCase.ts`**, **`GetWorkerScaleStateUseCase.ts`**, **`ListWorkerScaleEventsUseCase.ts`**, **`application/services/WorkerScalerStateCache.ts`** — pedido manual (conectadas pela última amostra), estado com cache de 30 s por processo (POST ao vivo e invalida), histórico sem ator.
- **`presentation/routes/workerAdmin.routes.ts`**, **`schemas/workerAdmin.schema.ts`**, **`presenters/WorkerScalePresenter.ts`** — `GET`/`POST /admin/workers/scale` e `GET /admin/workers/scale/events` (super admin).

### Changed

#### API — `sessions`

- **`GetWorkerCapacityUseCase.ts`** — com `WORKER_SCALER_SERVICE_ID` a memória usa só esse serviço (id ou prefixo `<id>-`).
- **`infrastructure/lease/sessionLeaseContainer.ts`** — monta os use cases de escala; adoção = flag local OU batimento vivo (`50b0be9`: com `http`/`worker` separados a flag mora só no worker).

#### Painel (app/) — `workersAdmin`

- **`components/ScaleTab.tsx`**, **`ScaleConfirmDialog.tsx`**, **`useWorkerScale.ts`**, **`rules.ts`**, **`strings.ts`**, **`types.ts`**, **`services/adminWorkers.service.ts`**, **`pages/admin/AdminWorkersPage.tsx`**, **`routes/AppRoutes.tsx`** — aba Escala: estado e o que falta, subir/reduzir com motivo, `CooldownBar` + `serverNow()`, histórico paginado só com `Manual`/`Automática`; rascunho em `usePersistedState('workers.scale.draft')`.

#### Docs

- **`docs/workers-escala.md`** (Escala), **`docs/arquitetura-escala.md`** (§5.1 envs e checklist, §6), **`docs/ops-metricas.md`** (recorte: só as rotas de escala chamam a Render), **`docs/produto-roadmap.md`**, **`AGENTS.md`**.

### Fixed (revisão da P3)

- **`IWorkerScaleEventRepository.ts`**, **`PrismaWorkerScaleEventRepository.ts`** — `recordRequestedIfIdle({ evt, cooldownSeconds, now })`: lê o último `requested|succeeded` e grava `requested` numa transação com `pg_advisory_xact_lock(hashtextextended('worker-scale-request', 0))`; dentro do intervalo devolve `{ blocked: retryAt }`. Dois `POST` com `requestId` diferentes não chamam `scaleTo` juntos (antes leitura e insert eram separados).
- **`ScaleWorkersUseCase.ts`** — usa `recordRequestedIfIdle` (a checagem antecipada continua para `checkPreconditions`); bloqueio no lock grava `rejected` e responde 409 `SCALE_COOLDOWN_ACTIVE`. Replay estrito: mesmo `requestId` com alvo, motivo ou ator diferentes → 409 `REQUEST_ID_REUSED` (igual: replay, inclusive `failed`). Erro fora de `AppError` vira 503 `SCALE_REQUEST_FAILED` sem a mensagem original (evento `failed` só com o código; `warn` sem o texto). Falha em `updateOutcome`/auditoria depois do `scaleTo` aceito: `warn` e resposta de sucesso (`succeeded` em memória; a linha que ficar `requested` segue contando o intervalo).
- **`WorkerScalingErrors.ts`**, **`IWorkerScaler.ts`**, **`RenderWorkerScaler.ts`** — `ScalerRateLimitedError` com `meta.retryAt` (ISO) além de `retryAfterSeconds`; o estado `unavailable/rate_limited` carrega `retryAfterSeconds` e o use case não perde o valor: o `errorHandler` devolve `Retry-After` no 429. Erros novos `REQUEST_ID_REUSED` (409), `SCALE_REQUEST_FAILED` (503), `INVALID_SCALE_REASON` (400, `field: 'reason'`).
- **`RequestWorkerScaleUseCase.ts`** — motivo validado depois do `trim` (3–200, `INVALID_SCALE_REASON`); `invalidate()` do cache em `finally` (também em erro).
- **`sessionLeaseContainer.ts`** — logger do `ScaleWorkersUseCase`.
- **`app/app.ts`**, **`app/corsPolicy.ts`** — `Retry-After` em `exposedHeaders` do CORS (`CORS_EXPOSED_HEADERS`, com `X-Server-Time`): sem ele o painel de outra origem não lia o header.
- **`PrismaWorkerScaleEventRepository.ts`**, **`IWorkerScaleEventRepository.ts`**, **`ScaleWorkersUseCase.ts`** — replay concorrente: dois `POST` simultâneos com o mesmo `requestId` faziam o segundo cair no intervalo mínimo (409 + `rejected` espúrio). Sob o lock e antes do intervalo, `recordRequestedIfIdle` procura o `requestId` e devolve `{ existing }`; o use case aplica o replay estrito (replay ou `REQUEST_ID_REUSED`). Texto truncado por code point (`truncateText`; nunca parte emoji).
- **`workerAdmin.schema.ts`**, **`RequestWorkerScaleUseCase.ts`** — o schema media 3–200 antes do `trim` e recusava motivo válido com espaços nas pontas; agora só barra vazio e > 1000, e o use case mede 3–200 após o `trim`, por code point (`Array.from`).
- **`RenderWorkerScaler.ts`** — `getState`: erro fora de `AppError` vira `unavailable/upstream` (nunca relança cru).
- **`useWorkerScale.ts`**, **`ScaleTab.tsx`** — com rascunho existente, "Subir 1"/"Reduzir 1" reabriam o alvo antigo com "Reenviar": alvo clicado diferente substitui o rascunho (motivo vazio, `requestId` novo), igual reabre o mesmo pedido; "Revisar" e "Escolher alvo" reabrem o rascunho. A reabertura automática só é consumida pela 1ª leitura `ready`.
- **`useWorkerScale.ts`**, **`strings.ts`** — replay de evento ainda `requested` (resultado não confirmado) deixa de ser sucesso: aviso próprio ("em andamento ou interrompido; confira o histórico") e o rascunho fica.
- **`IWorkerScaleEventRepository.ts`**, **`PrismaWorkerScaleEventRepository.ts`**, **`ScaleWorkersUseCase.ts`**, **`WorkerScalingErrors.ts`** — `scaleTo` com timeout ou 5xx pode ter sido aplicado pela Render, mas o `failed` não contava para o intervalo mínimo e o admin podia somar réplicas. `failed` com `SCALER_UNAVAILABLE:timeout`, `SCALER_UNAVAILABLE:upstream` ou `SCALE_REQUEST_FAILED` (lista `UNCERTAIN_SCALE_FAILURE_ERRORS`, helpers `isUncertainScaleFailure`/`countsForScaleCooldown`) passa a contar em `lastSucceededAt` e `recordRequestedIfIdle`; falhas certas (`auth`, `not_found`, 429, recusas) não. A resposta leva `meta.uncertain: true` para o painel distinguir da recusa antes da chamada.
- **`strings.ts`**, **`rules.ts`**, **`useWorkerScale.ts`** — falha incerta (`meta.uncertain` ou evento `failed` da lista) deixa de dizer "Nada foi alterado": aviso "Não dá para confirmar se o provedor aplicou…", diálogo fechado e rascunho descartado (não reabre nem gera `requestId` para reenviar), estado e histórico relidos para mostrar o `CooldownBar`.
- **`WorkerScalingErrors.ts`**, **`RenderWorkerScaler.ts`**, **`ScaleWorkersUseCase.ts`**, **`IWorkerScaleEventRepository.ts`** — o `scaleTo` lê o serviço (`GET`) antes do `POST /scale`; timeout/5xx nessa leitura virava `SCALER_UNAVAILABLE:timeout|upstream`, era tratado como incerto e segurava o intervalo mínimo sem pedido algum ter saído. `ScalerUnavailableError` ganha `phase: 'read' | 'write'` (`GET` = `read`, `POST` = `write`; `meta.phase: 'read'` só na leitura); o evento grava `SCALER_UNAVAILABLE:read_<motivo>` para a leitura e `SCALER_UNAVAILABLE:<motivo>` para o POST. `UNCERTAIN_SCALE_FAILURE_ERRORS` fica só com as falhas do POST e `SCALE_REQUEST_FAILED`; `meta.uncertain` só nelas. Testes com o `RenderWorkerScaler` real e `fetchFn` falso: timeout no `GET` não conta o intervalo, no `POST` conta.
- **`RenderWorkerScaler.ts`**, **`WorkerScalingErrors.ts`**, **`IWorkerScaler.ts`**, **`ScaleWorkersUseCase.ts`**, **`app/.../workersAdmin/{rules,strings,types}.ts`** — todo status fora de 401/403/404/429 virava `upstream`, então 400/409/422 do `POST /scale` contavam como incertos e seguravam o intervalo. Outro 4xx vira a razão `rejected_by_provider` (`SCALER_UNAVAILABLE:rejected_by_provider`, fora de `UNCERTAIN_SCALE_FAILURE_ERRORS`, sem `meta.uncertain`) e o painel diz "O provedor recusou o pedido. Nada foi alterado."; só 5xx, timeout e erro de rede no POST são incertos. `ScalerUnavailableError.phase` passa a ser obrigatório (a recusa por estado prévio usa `read`). Testes: POST 422 não conta no intervalo, POST 503 conta.
- **`IWorkerScaleEventRepository.ts`**, **`PrismaWorkerScaleEventRepository.ts`**, **`ScaleWorkersUseCase.ts`**, **`GetWorkerScaleStateUseCase.ts`** — `lastSucceededAt()` renomeado para `lastCooldownStartAt()` (conta `requested`, `succeeded` e `failed` incerto, não só sucesso).
- **`app/.../workersAdmin/rules.ts`**, **`rules.test.ts`** — `read_*` cai em "nada foi alterado"; teste de paridade lê o contrato da API (`?raw`) e compara com `UNCERTAIN_SCALE_EVENT_ERRORS`.
- **Docs** — `docs/workers-escala.md` (serialização, replay estrito, erro genérico, sucesso com falha de escrita, `Retry-After`), `docs/arquitetura-escala.md` §3.7 (cache de 30 s do estado do escalador).

## [0.83.0 · app 0.102.0] — 2026-11-11 — Capacidade dos workers e métricas de sessões

Não havia número para decidir o teto nem quantas réplicas subir, e sem adoção nenhum alerta de ocupação. O coletor passa a
gravar a ocupação de sessões do cluster, a rota de capacidade cruza o contratado por plano com o instalado e a RAM medida
(teto sugerido), e a aba Capacidade mostra os números. Spec: `.specs/features/worker-scaling/` (WSCALE-07..10, 17, 19;
fase P2). Doc: `docs/workers-escala.md` (Capacidade), `docs/ops-metricas.md`.
**Migration Prisma**: não (só comentário de fontes em `schema.prisma`). **Breaking**: não.

### Added

#### API — `metrics`

- **`metrics/infrastructure/sources/SessionsOccupancySource.ts`**, **`domain/contracts/ISessionsOccupancySource.ts`** — `sessions_connected`, `sessions_pending_login`, `sessions_awaiting`, `sessions_capacity` (fonte `sessions`, recurso `cluster`) coletadas a cada tick (60 s) e gravadas como média de 5 min, em `all`/`worker`, uma consulta com `statement_timeout` 2 s; sem adoção `awaiting` = 0 e `capacity` = teto × donos de lease.
- **`metrics/domain/OpsMetric.ts`** — fonte `sessions` e as 4 métricas em `OPS_METRIC`.
- **`metrics/domain/services/opsAlertPolicy.ts`** — motivo `session_occupancy` (`connected ÷ capacity > alertOccupancyRatio`), só log com o silêncio de 30 min por lease.

#### API — `sessions`

- **`sessions/domain/services/capacityPlan.ts`** — contas puras: `requiredReplicas`, `mbPerSession`, `suggestedMaxSessions` (0,7 × limite ÷ MB), `canScaleDownTo`, `shouldScaleUp` (P3/P4).
- **`sessions/domain/contracts/IWorkerCapacityReader.ts`**, **`infrastructure/repositories/PrismaWorkerCapacityReader.ts`** — agregado por plano de tenants `ACTIVE` (contratado, ilimitados, criadas, conectadas por canal) numa consulta; número JSON = limite; string só se casar `^\s*[0-9]{1,9}(\.[0-9]+)?\s*$` (decimal com casas aceito); outra string (hex, sinal, notação científica, mais de 9 dígitos, `.5`), ausente ou `null` = ilimitado na aba (difere de `CreateSessionUseCase`, que usa `Number()` em `PrismaEntitlementReader.toNumber`).
- **`sessions/application/use-cases/GetWorkerCapacityUseCase.ts`** — cluster pela última amostra de 1 h; MB por sessão com memória `srv-` (instâncias `srv-<id>-<sufixo>` somadas por `at`, unidade por `meta.unit`) e limite por `memory ÷ memory_pct`; mais de um `srv-` → `null`.
- **`sessions/presentation/routes/workerAdmin.routes.ts`**, **`schemas/workerAdmin.schema.ts`** — `GET /admin/workers/capacity` (super admin).

### Changed

#### API — `metrics`, `sessions`

- **`metrics/infrastructure/jobs/OpsMetricsSamplerJob.ts`**, **`opsMetricsContainer.ts`** — fonte de sessões plugada; alerta de ocupação só com a adoção desligada (com ela o `WorkerCapacityAlertJob` cobre).
- **`sessions/infrastructure/lease/sessionLeaseContainer.ts`** — monta o use case de capacidade.

#### Painel (app/) — `workersAdmin`

- **`features/workersAdmin/components/CapacityTab.tsx`**, **`useWorkerCapacity.ts`**, **`rules.ts`**, **`strings.ts`**, **`types.ts`**, **`services/adminWorkers.service.ts`** — aba Capacidade em `/admin/workers/capacity` (chunk `lazy`): cartões do cluster, tabela por plano com "cabem mais N clientes", série sessões × capacidade de 7 dias (`/admin/ops/metrics/series`), "sem amostra" sem dado.
- **`SettingsTab.tsx`**, **`SettingsConfirmDialog.tsx`**, **`useWorkerSettings.ts`** — teto sugerido na ajuda; confirmação reforçada só acima do sugerido ou sem amostra.
- **`pages/admin/AdminWorkersPage.tsx`**, **`routes/AppRoutes.tsx`** — aba nova.

#### Docs

- **`docs/workers-escala.md`** (Capacidade, alerta sem adoção), **`docs/ops-metricas.md`** (fonte `sessions`, `session_occupancy`), **`docs/produto-roadmap.md`**.

### Fixed (revisão da P2)

- **`workerAdmin.schema.ts`**, **`GetWorkerCapacityUseCase.ts`** — campo novo `cluster.stale` em `GET /admin/workers/capacity` (`true` com a última amostra há mais de 10 min).
- **`SessionsOccupancySource.ts`**, **`PrismaSessionAdoptionRepository`** — `countAwaitingCapacity(…, { statementTimeoutMs })` com teto de 2 s; falha ou timeout dela omite só `sessions_awaiting` do tick (`warn` 1× por sequência), sem derrubar as outras 3 métricas nem o alerta de ocupação.
- **`PrismaWorkerCapacityReader.ts`** — entitlement em string só vira limite com a regex `^\s*[0-9]{1,9}(\.[0-9]+)?\s*$`; outra string = ilimitado na aba.
- **`opsAlertPolicy.ts`** — `session_occupancy` loga `value`/`threshold` em percentual (0–100), como `memory`.
- **`app/…/useWorkerSettings.ts`** — medição do teto sugerido com timeout de 8 s: resposta pendurada vira `unavailable` e não trava "Revisar e salvar".
- **`aggregateOpsMetrics.ts`** — `sessions_capacity` gravada pelo último valor da janela (antes, média; as amostras anteriores seguem médias e a série de 7 dias mistura os dois na transição). Todo agregado grava `meta.agg`: `'avg'` (gauge na média) ou `'last'` (counter e `sessions_capacity`); valores não mudam.
- **`opsAlertPolicy.ts`** — `metric` do log do alerta de ocupação agora `sessions_occupancy_pct` (percentual derivado, não gravado).
- **`app/…/useWorkerSettings.ts`** — aviso de teto abaixo da ocupação só com batimentos (sessões do worker mais ocupado, sem olhar `adoptionEnabled`); sem batimento, sem aviso (total do cluster não é ocupação por worker).
- **`app/…/workersAdmin/rules.ts`**, **`CapacityTab.tsx`**, **`supportChat/routes.ts`** — planos na ordem do catálogo; botão flutuante de suporte oculto em `/admin/workers/capacity`.

## [0.82.0 · app 0.101.0] — 2026-11-11 — Configuração de escala dos workers em banco

O teto de sessões por worker (`WORKER_MAX_SESSIONS`) e os limiares de alerta eram env lida no boot: mudar exigia
redeploy, que derruba as sessões. Agora ficam em `platform_settings` (chave `worker_scaling`), ajustados pelo super admin
e lidos em runtime (refresh 30 s). Sem linha salva o comportamento é o de antes; a env vira só valor inicial.
Spec: `.specs/features/worker-scaling/` (WSCALE-01..07, 19; fase P1). Doc: `docs/workers-escala.md`.
**Migration Prisma**: sim (`20261111140000_add_audit_action_worker_scaling`, só `ALTER TYPE ... ADD VALUE`).
**Limite conhecido**: o teto só é aplicado com `WORKER_ADOPTION_ENABLED=true` (`enforced: false` sem ela).

### Added

#### API — `sessions`

- **`sessions/domain/services/workerScalingSettings.ts`** — configuração pura: 9 campos com faixa (`maxSessionsPerWorker` 1–1000, `maxPendingLoginsPerWorker` 1–500, `alertOccupancyRatio` 0,5–0,95, `awaitingAlertSeconds`, `scalerMode`, réplicas 1–20, tempos), defaults vindos da env, `resolveEffectiveSettings` com origem `default|saved` por campo; campo desconhecido rejeitado.
- **`sessions/domain/contracts/IWorkerScalingSettingsRepository.ts`**, **`IWorkerScalingSettingsProvider.ts`** — contratos de persistência e de leitura síncrona (`current()`).
- **`sessions/infrastructure/repositories/PrismaWorkerScalingSettingsRepository.ts`** — leitura/gravação em `platform_settings`; concorrência otimista por `updatedAt` (`INSERT … ON CONFLICT DO NOTHING` ou `updateMany` sem linha → conflito, sem `prisma:error`); `get()` devolve a linha crua com o `updatedAt` real, para o PUT regravar uma linha inválida.
- **`sessions/infrastructure/lease/RefreshingWorkerScalingSettingsProvider.ts`** — nasce com a env sem I/O; refresh a cada 30 s (`unref`) e na hora após salvar; leitura com teto de 5 s; falha mantém o último valor bom e loga uma vez; valor salvo inválido cai no default (igual ao GET); refresh durante leitura em curso encadeia uma nova leitura.
- **`sessions/application/use-cases/GetWorkerScalingSettingsUseCase.ts`**, **`UpdateWorkerScalingSettingsUseCase.ts`** — leitura com `origin`, `updatedAt` e `enforced` (adoção ligada no processo ou batimento vivo de algum worker, via `IWorkerHeartbeatRepository.hasAlive`; falha da consulta cai na flag local); gravação do objeto completo com `expectedUpdatedAt`, `updatedById`, auditoria antes/depois e `provider.refresh()`.
- **`sessions/presentation/routes/workerAdmin.routes.ts`**, **`schemas/workerAdmin.schema.ts`** — `GET`/`PUT /admin/workers/settings` (super admin); use cases montados no container, sem Prisma na rota.
- **`shared/errors/internal/WorkerScalingErrors.ts`** — `INVALID_WORKER_SCALING_SETTINGS` (400, `{field}`) e `WORKER_SCALING_SETTINGS_CONFLICT` (409).
- **`prisma/schema.prisma`**, **`shared/audit/IAuditLogRepository.ts`** — `AuditAction` `WORKER_SCALING_SETTINGS_CHANGED` e `WORKER_SCALE_REQUESTED` (este para a P3).

### Changed

#### API — `sessions`

- **`sessions/application/services/CapacityLimitedLeaseGate.ts`** — recebe `() => limits` e lê o teto a cada `acquire`.
- **`sessions/infrastructure/lease/sessionLeaseContainer.ts`** — singleton `workerScalingSettingsProvider()` em todo papel; gate com teto só com adoção ligada (como antes), lido do provider.
- **`sessions/infrastructure/lease/sessionAdoptionContainer.ts`**, **`AdoptNextSessionUseCase.ts`**, **`sessionAdoptionPolicy.ts`** — ticker com `maxSessions()` por tick; `capacityAlertReason` recebe `ratio` e `awaitingSeconds` (constantes viram default).
- **`sessions/infrastructure/jobs/WorkerHeartbeatJob.ts`**, **`WorkerCapacityAlertJob.ts`** — teto gravado e limiares lidos da configuração a cada tick.
- **`app/roleComposition.ts`** — pausa do `session-open` compara com o teto do provider a cada checagem.
- **`app/server.ts`** — `refresh()` (teto de 5 s no boot, segue com a env) + `start()` do provider antes do boot das sessões; `stop()` no shutdown; registro do worker com o teto da configuração.
- **`shared/config/workerAdoption.ts`** — `workerAdoptionConfig()` sem os tetos; `workerScalingEnvDefaults()` é o único ponto que lê `WORKER_MAX_*`, limitando à faixa do domínio (1000/500) com `warn`.

#### Painel (app/) — `workersAdmin`

- **`features/workersAdmin/types.ts`**, **`rules.ts`**, **`strings.ts`**, **`services/adminWorkers.service.ts`** — contrato, faixas espelhadas da API, validação e diff do rascunho, textos pt-BR.
- **`features/workersAdmin/useWorkerSettings.ts`** — carga, rascunho em `usePersistedState` (`workers.settings.draft`, `tab`), 409 recarrega e descarta, 400 marca o campo.
- **`features/workersAdmin/components/SettingsTab.tsx`**, **`SettingsConfirmDialog.tsx`** — formulário com ajuda por campo, `RangeSlider` de réplicas, diff na confirmação, valor digitado para mudar o teto, aviso abaixo da ocupação e faixa "sem efeito" sem adoção.
- **`pages/admin/AdminWorkersPage.tsx`**, **`routes/AppRoutes.tsx`** — aba Configuração em `/admin/workers/settings` (chunk `lazy`), abas pela URL roláveis com setas no celular.
- **`features/supportChat/routes.ts`** — botão de suporte oculto em `/admin/workers/settings` (ação no rodapé do formulário).
- **`components/RangeSlider.tsx`** — prop opcional `describedBy` (`aria-describedby` nos cursores).

#### Docs

- **`docs/workers-escala.md`** (novo), **`docs/arquitetura-escala.md`** (env `WORKER_MAX_*` = valor inicial), **`docs/produto-roadmap.md`** (Gestão de workers), **`AGENTS.md`**.

## [0.81.0 · app 0.100.0] — 2026-11-11 — Link de afiliado sempre do tenant (recriado a partir de qualquer link do produto)

Gerador, Página de Ofertas e Story recusavam link de outro afiliado (`OFFER_LINK_NOT_OWNED`) ou sem afiliação
(`OFFER_LINK_NOT_AFFILIATE`), e a Shopee passava o link colado sem conferência. Agora o tenant cola qualquer link do
produto e o link da oferta sai sempre com a conta de afiliado dele. Spec: `.specs/features/tenant-affiliate-link/`
(TLINK-01..24). Doc: `docs/gerador-de-ofertas.md` ("Link do tenant"). **Migration Prisma**: não.

### Added

#### API — `campaigns`

- **`campaigns/application/services/TenantAffiliateLinkComposer.ts`** — núcleo do link do tenant extraído do `BuildTenantAffiliateLinkUseCase` (switch por marketplace + vitrine social do ML), sem expandir, sem gate de plano, sem `markRejected` e sem log de URL. Usado pelo monitoramento e pelo `ResolveAffiliateProductUseCase`; aceita `mlTag` (etiqueta vinculada do link).
- **`campaigns/domain/services/shouldKeepPastedLink.ts`**, **`isShortLink.ts`** — regra pura: o link colado só fica quando é link curto oficial (`meli.la`, `onelink`…) e `verified` como do tenant; Amazon sempre reescrita. `isShortLink` saiu do `HttpShortLinkExpander` para o domínio (o expander importa de lá).
- **`campaigns/domain/services/findForeignMarketplaceLinks.ts`**, **`extractUrls.ts`** — links de marketplace acrescentados no texto editado que não são o `affiliateUrl`; `extractUrls` (com `URL_PATTERN`, `TRAILING`, `toHref`, `FoundUrl`) mudou de `automation/domain/services/offerMessageText.ts` para campaigns (o original reexporta).
- **`shared/errors/internal/OfferErrors.ts`** — `AFFILIATE_CREDENTIAL_REQUIRED` (422, `{provider}`), `OFFER_LINK_REBUILD_FAILED` (422, `{provider, reason}`), `OFFER_TEXT_FOREIGN_LINK` (422, `{}`).
- **`shared/errors/internal/StorefrontErrors.ts`** — `STOREFRONT_OFFER_LINK_UNVERIFIED` (409).
- **`shared/http/rateLimitPresets.ts`**, **`offer.routes.ts`** — preset `offerGenerate`: `POST /campaigns/offers` com 60/h por tenant por instância (`perTenantRateLimit`, 429 `RATE_LIMITED`); a cota diária só conta oferta gravada.

#### Painel (app/) — `affiliateLinks`

- **`features/affiliateLinks/linkErrors.ts`**, **`strings.ts`** — fonte única de texto e ação (`describeAffiliateLinkError`) dos erros de link de afiliado, por loja, para gerador, vitrine e story.
- **`components/ConnectStoreAction.tsx`** — botão "Conectar <loja>" para `/affiliates/credentials?returnTo=<tela>`.
- **`components/LinkRebuiltNotice.tsx`** — aviso "Link recriado com a sua conta …" (`AppIcon` + `Tooltip`), sem URL.
- **`types/api.types.ts`** — `linkRebuilt` nas respostas.

### Changed

#### API — `campaigns`, `storefront`, `offer-story`

- **`ResolveAffiliateProductUseCase.ts`** — deixa de classificar e recusar: mantém só o link curto oficial já do tenant, senão recria pelo composer nos 4 marketplaces; `resolveState` nos 4 (ausente → `AFFILIATE_CREDENTIAL_REQUIRED`, recusada → `AFFILIATE_CREDENTIAL_REJECTED` sem chamar a loja e sem pausar); allowlist `isSupportedShareLink` do link devolvido nos 4 (fora → `OFFER_LINK_REBUILD_FAILED`); etiqueta vinculada do ML mantida na recriação; devolve `linkRebuilt` e `attributionVerified` sempre `true`. Sai `generateMlAffiliateLink` (engolia erro) e a troca própria da Shein.
- **`BuildTenantAffiliateLinkUseCase.ts`** — passa a delegar ao composer; contrato e resultados do monitoramento idênticos (TLINK-23).
- **`GenerateOfferUseCase.ts`**, **`offersContainer.ts`**, **`offer.schema.ts`** — gerador recebe o resolvedor do container (sem instância própria) e devolve `linkRebuilt` no envelope da geração; `toOfferDto` não muda.
- **`UpdateOfferUseCase.ts`** — texto editado com link de marketplace acrescentado → `OFFER_TEXT_FOREIGN_LINK`; links que já estavam no texto ficam.
- **`pickPreviewUrl.ts`** — prévia de link só com o `affiliateUrl` presente no texto; senão sem prévia (antes caía no primeiro link).
- **`ExtractStorefrontOfferUseCase.ts`**, **`storefrontUseCaseDeps.ts`**, **`storefrontContainer.ts`**, **`storefront.routes.ts`**, **`storefront.schema.ts`** — vitrine usa só o resultado do Resolve (item nasce `attributionVerified = true`); criação responde `data: { ...item, linkRebuilt }`.
- **`SetStorefrontOfferStatusUseCase.ts`** — publicar item legado com `attributionVerified = false` → `STOREFRONT_OFFER_LINK_UNVERIFIED`.
- **`RenderOfferStoryUseCase.ts`**, **`offerStory.schema.ts`** — story devolve `linkRebuilt`; erros de link sobem com o status original.

#### Painel (app/) — `offers`, `storefront`, `offerStory`

- **`OfferGeneratorForm.tsx`**, **`offers/strings.ts`**, **`offerErrors.ts`**, **`useOfferGenerator.ts`**, **`OfferResultPanel.tsx`**, **`OfferGeneratorPage.tsx`** — campo "Link do produto" aceita qualquer link; sai o aviso fixo da Shopee; erros pelo módulo comum (botão de credenciais com `returnTo`); aviso de link recriado na prévia.
- **`AddOfferCard.tsx`**, **`useStorefrontPage.ts`**, **`storefrontForm.ts`**, **`storefront/strings.ts`**, **`storefront/types.ts`**, **`StorefrontPage.tsx`**, **`storefront.service.ts`** — erro com ação "Conectar <loja>" abaixo do campo; aviso ao adicionar item recriado; selo "comissão não verificada" só para legado.
- **`ProductStep.tsx`**, **`ResultStep.tsx`**, **`useOfferStoryWizard.ts`**, **`productForm.ts`**, **`offerStory/strings.ts`**, **`offerStory/types.ts`**, **`OfferStoryPage.tsx`** — story aceita link de outro afiliado, erros pelo módulo comum e aviso no resultado.

### Removed

- **`OfferErrors.ts`** — `OFFER_LINK_NOT_OWNED` e `OFFER_LINK_NOT_AFFILIATE` (classes e mapeamentos no painel).
- **`ExtractStorefrontOfferUseCase.ts`** / **`storefrontContainer.ts`** — troca própria da Shopee via `BuildTenantAffiliateLinkUseCase` e gravação do link colado com `attributionVerified = false`.
- **`OfferGeneratorForm.tsx`** — `shopeeNotice` (aviso fixo "comissão não verificada" da Shopee).

### Fixed

- **`ResolveAffiliateProductUseCase.ts`** — falha da geração automática do ML era engolida e caía em `OFFER_LINK_NOT_AFFILIATE`; credencial recusada só era lida na Shein (demais chamavam a loja de novo). Agora o erro da loja sobe e a recusa é lida por `resolveState` nos 4.
- **`pickPreviewUrl.ts`** — a prévia podia divulgar link do texto que não era do tenant.

### Breaking Changes

- Códigos `OFFER_LINK_NOT_OWNED` e `OFFER_LINK_NOT_AFFILIATE` deixam de existir; clientes devem tratar `AFFILIATE_CREDENTIAL_REQUIRED`, `OFFER_LINK_REBUILD_FAILED` e `OFFER_TEXT_FOREIGN_LINK`.
- Link não verificado (`unverified`) deixa de passar: oferta nova sempre com link do tenant; item legado de vitrine não verificado não publica (`STOREFRONT_OFFER_LINK_UNVERIFIED`).
- Loja sem credencial utilizável bloqueia gerador, vitrine e story (`AFFILIATE_CREDENTIAL_REQUIRED`) em vez de passar o link colado.
- Shopee sem acesso aprovado à Open API deixa de gerar oferta (`AFFILIATE_API_ACCESS_DENIED`); liberar no painel de afiliado da Shopee.
- Resposta de `POST /campaigns/offers` ganha `linkRebuilt` no envelope; criação da vitrine (dentro de `data`) e story também. `POST /campaigns/offers` passa a ter limite de 60/h por tenant.
- Sem migration; `attributionVerified` e `sourceUrl` ficam (legado e auditoria). Restart da API: sim (deploy normal).

---

## [0.80.0 · app 0.99.0] — 2026-11-11 — Várias etiquetas do Mercado Livre por plano (LITE 1, PRO 2, MAX 10)

Link do ML com etiqueta da própria conta que não era a `in_use` era recusado como de terceiro. Agora o tenant vincula
etiquetas da conta até o limite do plano. Spec: `.specs/features/tenant-affiliate-link/` (TLINK-28..39). Doc:
`docs/integracoes-credenciais-afiliado.md` ("Várias etiquetas do Mercado Livre").

### Added

#### API — `tenants`, `integrations`, `extension`, `campaigns`

- **`tenants/domain/entitlementKeys.ts`**, **`planPresets.ts`**, **`domain/services/affiliateIdentifierLimit.ts`** — chave `mercado_livre_affiliate_tags` (LITE 1, PRO 2, MAX 10, principal incluída); `identifierLimitOf`: ausente/`null` vale 1, nunca ilimitado.
- **`prisma/schema.prisma`** + migration **`20261111130000_add_affiliate_account_identifiers_and_ml_tags_entitlement`** — colunas `accountIdentifiers`/`linkedIdentifiers` (`TEXT[]`, default vazio) em `affiliate_credentials`; presets da chave nova (`ON CONFLICT DO NOTHING`) e backfill em `tenant_entitlements` por `planSlug`, filtrado pela chave nova (nenhuma outra chave muda).
- **`MercadoLivreAffiliateClient.ts`** / **`IMercadoLivreAffiliateClient.ts`** — `listAccountTags` (`{ tags, active }`; `tags: null` quando a leitura falha, 401/403/429 lançam); `getActiveTag` delega.
- **`integrations/domain/services/effectiveLinkedIdentifiers.ts`** — regra pura: principal + primeiras `limite − 1` vinculadas (rebaixamento não apaga).
- **`extension.routes.ts`**, **`UpsertAffiliateSessionUseCase.ts`**, **`PrismaAffiliateCredentialRepository.ts`**, entidade/DTO/mapper — o sync grava a lista da conta (itens validados, repetidos descartados) e poda vinculadas que saíram dela; lista nula ou vazia não toca; `clearSession` zera as duas colunas.
- **`GetAffiliateIdentifiersUseCase.ts`**, **`SetLinkedAffiliateIdentifiersUseCase.ts`**, **`affiliateCredential.routes.ts`**, **`affiliateCredential.schema.ts`**, **`AffiliateCredentialPresenter.ts`**, **`affiliateIdentifierEntitlement.ts`** — `GET|PUT /integrations/affiliate-credentials/:provider/identifiers`; PUT só com etiquetas da conta, sem repetição, até o limite (`PLAN_LIMIT_REACHED`); auditoria `AFFILIATE_CREDENTIAL_UPSERTED` sem as etiquetas. Listagem com `accountIdentifiers`, `linkedIdentifiers`, `identifierLimit`.
- **`subscriptionLimits.ts`**, **`PrismaTenantUsageReader.ts`** — Assinatura mostra etiquetas do ML com uso (conjunto efetivo) × limite.
- **`ResolveAffiliateProductUseCase.ts`**, **`verifyAffiliateLink.ts`**, **`ResolveAffiliateCredentialUseCase.ts`**, **`IAffiliateCredentialResolver.ts`**, **`AffiliateCredentialErrors.ts`** — gerador, vitrine e story aceitam qualquer etiqueta vinculada efetiva; etiqueta da conta não vinculada → `AFFILIATE_IDENTIFIER_NOT_LINKED` (com vaga) ou `PLAN_LIMIT_REACHED` (sem vaga). Monitoramento e links gerados seguem com a principal.
- Teste real (TE0) em `docs/extensao-ml-endpoints.md` §4: `createLink` aceita qualquer etiqueta da conta; etiqueta fora da conta vira a `in_use` sem erro.

#### Painel (app/) — `plans`, `subscription`, `linkRotation`, `offers`, `storefront`, `offerStory`, `settings`

- **`plans/catalog.ts`**, **`PlanCard.tsx`**, **`PlansHero.tsx`**, **`plans/strings.ts`** — `limits.mercadoLivreTags` 1/2/10; linha "Etiquetas do Mercado Livre" no card; selo "PRO+" no logo do ML no banner (mapa `PROVIDER_SEAL`); `?feature=mercadoLivreTags`.
- **`subscription/strings.ts`** — rótulo e campo de catálogo da chave nova.
- **`linkRotation/planUpsell.ts`**, **`PlanLimitBanner.tsx`**, **`linkRotation/strings.ts`** — kind `mercadoLivreTags`; `plansAbove`/`UPSELL_CONFIG`: o aviso lista PRO **e** MAX (kinds antigos seguem com um plano).
- **`offers/utils/offerErrors.ts`**, **`plans/planGate.ts`**, **`OfferGeneratorPage.tsx`**, **`storefrontForm.ts`**, **`useStorefrontPage.ts`**, **`AddOfferCard.tsx`**, **`offerStory/productForm.ts`**, **`ProductStep.tsx`** — erros novos nas três telas: não vinculada → botão para credenciais; sem vaga → aviso de upgrade (gerador) ou texto + link para planos (vitrine e story).
- **`settings/components/BrowserSessionCredentialDialog.tsx`**, **`AffiliateCredentialCard.tsx`**, **`useAffiliateCredentials.ts`**, **`affiliateCredential.service.ts`**, **`privacyFlags.ts`** — tela de credenciais lista as etiquetas da conta (vindas da API), escolha da principal e das vinculadas com contador "x de y" e botão para planos no limite; flag `affiliateCredentials.accountIdentifiers` com `Blurred`; rascunho em `usePersistedState`.

### Breaking Changes / Migration

- **Migration Prisma**: `20261111130000_add_affiliate_account_identifiers_and_ml_tags_entitlement` (aditiva; colunas + presets + backfill). Aplicada no boot pela Render (`start:migrate`); nunca rodar local (`api/.env` = produção).
- **Respostas de erro novas**: `AFFILIATE_IDENTIFIER_NOT_LINKED` (422, `meta { provider, limit, used }`) e `PLAN_LIMIT_REACHED` (403, `meta.key = mercado_livre_affiliate_tags`) em `POST /campaigns/offers`, vitrine e story, para link do ML com etiqueta da conta não vinculada (antes `OFFER_LINK_NOT_OWNED`). Painel 0.99.0 trata as duas; publicar API e painel juntos.
- Contrato da listagem de credenciais ganha campos (aditivo).

## [0.79.1 · app 0.98.0] — 2026-11-11 — Link próprio do ML com apelido do perfil ≠ etiqueta volta a ser aceito

### Fixed

#### API — `campaigns`

- **`campaigns/domain/services/verifyAffiliateLink.ts`** — link próprio do Mercado Livre era recusado (`OFFER_LINK_NOT_OWNED`) quando o apelido do perfil diferia da etiqueta (ex.: `/social/sevenclub?matt_word=sevenclub2025`). Causa raiz: `/social/<x>` (apelido do perfil) e `matt_word` (etiqueta) contavam juntos como identificadores de dono; dois valores distintos → `not_owned`, mesmo com `matt_word` = etiqueta do tenant. Em produção 84 de 86 URLs sociais têm apelido ≠ etiqueta. Nova função pura `ownershipIdentifiersOf`: no ML, havendo `matt_word` em qualquer URL (colada ou final), só ele conta; `/social/<x>` vale apenas sem nenhum `matt_word`. Dois `matt_word` distintos seguem `not_owned`; Amazon, Shein e Shopee inalterados; monitoramento não usa a função. Testes em `verifyAffiliateLink.test.ts` e `ResolveAffiliateProductUseCase.test.ts`. Doc: `docs/gerador-de-ofertas.md`.

## [0.78.2 · app 0.96.3] — 2026-11-10 — Extensão reinstalada volta a conectar

### Fixed

#### API — `extension`

- **`extensionAuthHook.ts`** — cookie de sessão sobrevive à reinstalação da extensão (novo `installationId`): a instalação nova parecia vinculada, o assistente pulava "Vincular" e o consentimento por instalação dava 404 (ML "A sincronização falhou no servidor", Shein "vinculada a outro usuário"; heartbeat creditado à instalação antiga). Agora `X-Installation-Id` ≠ instalação da sessão → 401 `INVALID_EXT_SESSION`: a extensão se declara sem vínculo e o painel oferece "Vincular". Teste em `extensionHooks.test.ts`.

#### Painel (app/) — `extension`, `settings`

- **`ExtensionSetupWizard.tsx`** — 404 `SESSION_NOT_FOUND` no sync volta para "Vincular" com `errors.relinkRequired`; "Pular por enquanto" limpa o erro; "Pronto" sem sync mostra `doneHintNotSynced` em vez de prometer renovação automática.
- **`strings.ts`** (extension e settings) — `relinkRequired`, `doneHintNotSynced`; `noLinkError` deixa de afirmar "outro usuário" (o caso comum é reinstalação). Docs: `docs/extensao-navegador.md`.

## [app 0.96.2] — 2026-11-10 — Extensão: desconectar volta a funcionar

### Fixed

#### Painel (app/) — `extension`, `settings`

- **`extensionApi.ts`** / **`useExtension.ts`** — "Desconectar extensão" chamava `DELETE /extension/session` com `x-client: web`; a rota é só da extensão e respondia 403 `EXTENSION_ONLY`, que o `fetch` engolia: nada acontecia (nenhuma sessão com `revokedAt` em produção). Agora revoga pelo Bearer a sessão da instalação (`GET /extension/sessions` → `DELETE /extension/sessions/:id`).
- **`ExtensionSettingsPage.tsx`** — erro ao desconectar aparece (`settings.disconnectFailed`); antes a rejeição ficava sem tratamento.
- **`ExtensionMlCard.tsx`** — "Desconectar Mercado Livre" já funcionava no servidor, mas a tela não mudava (etiqueta mantida, chip "Logado" é o login do navegador): aviso de sucesso `ml.disconnected`.
- **`useAffiliateCredentials.ts`** / **`AffiliateCredentialsPage.tsx`** — corrige a 0.96.1: a rota do ML revoga o consentimento mas mantém a linha, então a lixeira agora revoga **e depois** apaga (`beforeRemove`); só a rota faria o card voltar ao recarregar.
- **`strings.ts`** — `settings.disconnectFailed`, `settings.cancel`, `ml.disconnected`, `ml.cancel` (saem os "Cancelar" fixos). Testes: `extensionApi.test.ts`, `useExtension.test.ts`, `useAffiliateCredentials.test.ts`. Docs: `docs/extensao-navegador.md`, `docs/integracoes-credenciais-afiliado.md`.

## [app 0.96.1] — 2026-11-10 — Credenciais: remover Mercado Livre revoga a extensão

### Fixed

#### Painel (app/)

- **`AffiliateCredentialsPage.tsx`** / **`useAffiliateCredentials.ts`** — a lixeira do Mercado Livre chamava o `DELETE` genérico, que apaga a credencial mas deixa o consentimento da extensão: o sync seguinte recriava o card (produção: removida 20:41, recriada 20:43). Agora usa a rota do marketplace (`DELETE /extension/marketplaces/ml/session`, revoga e apaga). `remove` aceita `removeOp`; teste em `useAffiliateCredentials.test.ts`. Doc: `docs/integracoes-credenciais-afiliado.md`.

## [app 0.96.0] — 2026-11-10 — Planos: logos dos marketplaces no banner

### Added

#### Painel (app/)

- **`PlansHero.tsx`** — banner da vitrine de planos mostra as logos de Shopee, Mercado Livre, Amazon e Shein (lista de `AFFILIATE_PROVIDERS`), com nome no tooltip e no leitor de tela; Shein com selo `MAX`. Textos em `features/plans/strings.ts`; teste em `PlansHero.test.tsx` (claro e escuro).

## [app 0.95.1] — 2026-11-10 — Credenciais: 4 cards numa linha no desktop

### Fixed

#### Painel (app/)

- **`AffiliateCredentialsPage.tsx`** — com o menu aberto em 100% de zoom (janela < 1536 px) os 4 cards (Shopee, Mercado Livre, Amazon, Shein) quebravam em 2×2, porque a coluna de 4 dependia do breakpoint `xl` da janela. A grade passa a usar container query sobre a área de conteúdo: 1 coluna < 600 px, 2 colunas até 1080 px, 4 colunas acima. Celular segue com os cards em carrossel (`SwipeCards`).

## [0.78.1] — 2026-11-10 — Fila: gerador à frente do monitoramento

### Changed

#### Fila de envio (`campaigns`)

- **`PrismaOfferDispatchRepository.ts`** — `claimDue` ordena a cabeça de cada faixa com o gerador antes do monitoramento (`od."origin" <> 'GENERATOR'` antes de `waitingSessionSince`/`notBefore`; `IN (offers)` virou `JOIN`). Problema: oferta manual entrava atrás de ~4 mil capturas vencidas por sessão e esperaria ~16 h. Intervalo da sessão mantido; custo da consulta igual (~40 ms, 13 mil `QUEUED`).
- **`IOfferDispatchRepository.ts`** / **`PrismaOfferDispatchRepository.ts`** / **`offerTestFakes.ts`** — `openNotBefore` aceita `origin` opcional.
- **`SendOfferUseCase.ts`** / **`OfferSendControlUseCases.ts`** (retomar) — oferta do gerador calcula o fim da faixa só com envios do gerador: a fila do monitoramento não empurra o horário previsto.
- Testes: `PrismaOfferDispatchRepository.int.test.ts` (prioridade e `openNotBefore` por origem), `SendOfferUseCase.test.ts`. Docs: `docs/fila-de-envio.md` §2.4, `docs/gerador-de-ofertas.md`.

## [0.78.0] — 2026-11-10 — Afiliado Shein

> app 0.95.0 · extensão 3.4.0 (ver `extension/CHANGELOG.md`). Doc: `docs/afiliado-shein.md`. Shein não tem API de
> afiliados: o link vem de endpoint interno com a sessão do afiliado, proibido pelos termos da SHEIN (3.3.2, Anexo 3
> §6) — risco assumido pelo tenant com aceite registrado. Nada ligado em produção sem o dono; smoke T16 pendente.

### Added

#### Backend — integrations (provider SHEIN e aviso de risco)

- **`AffiliateProvider.ts`**, **`affiliateProviderFields.ts`** — `SHEIN` (ID `^\d{6,15}$`, sem secret, com sessão) e `providerIdentifierFollowsSession` (ID segue a sessão).
- **`marketplaceRiskNotice.ts`** — versão vigente do aviso por marketplace (`SHEIN: '2026-11-10'`), `requiresRiskAcceptance`. Texto vive no painel, que espelha a versão.
- **`AcceptMarketplaceRiskUseCase.ts`** — só administrador do tenant aceita (operador e super admin → 403); versão ≠ vigente → 409 `MARKETPLACE_RISK_NOTICE_OUTDATED`; reaceite da mesma versão devolve o existente; audita `MARKETPLACE_RISK_ACCEPTED`.
- **`requireMarketplaceRiskAccepted.ts`**, **`MarketplaceRiskErrors.ts`** — `MARKETPLACE_RISK_NOT_ACCEPTED` (403).
- **`IMarketplaceRiskAcceptanceRepository.ts`**, **`PrismaMarketplaceRiskAcceptanceRepository.ts`** (+ mapper) — só inclusão (sem update/delete), toda consulta com `tenantId`.
- **`affiliateCredential.routes.ts`** — `POST /integrations/affiliate-credentials/:provider/risk-acceptance`. **`marketplaceRiskAdmin.routes.ts`** — `GET /admin/tenants/:tenantId/marketplace-risk-acceptances` (super admin).
- **`sheinSessionMemberId.ts`** — lê o `memberId` (`m`) do payload do token `AT`.

#### Backend — tenants (entitlement e edição por plano)

- **`entitlementKeys.ts`**, **`planPresets.ts`** — `marketplace_shein_enabled` (LITE/PRO false, MAX true; ausente = bloqueado). **`subscriptionLimits.ts`** — linha do recurso.
- **`adminEditableEntitlements.ts`** — allowlist de chaves editáveis pelo super admin (hoje só `marketplace_shein_enabled`).
- **`IPlanEntitlementPresetRepository.ts`**, **`PrismaPlanEntitlementPresetRepository.ts`**, **`planEntitlementTransaction.ts`** — presets lidos/gravados por repositório; `setForPlan` atualiza preset + tenants do plano numa transação.
- **`ListAdminPlanEntitlementsUseCase.ts`**, **`SetPlanEntitlementUseCase.ts`**, **`planEntitlementAdmin.routes.ts`** — `GET /admin/plan-entitlements` e `PUT /admin/plan-entitlements/:planSlug/:key`; chave fora da allowlist → 400; audita `PLAN_ENTITLEMENT_CHANGED`; não chama a central.

#### Backend — campaigns (gerador, vitrine, story)

- **`ISheinAffiliateClient.ts`**, **`SheinAffiliateClient.ts`** — `POST m.shein.com/br/affiliate/api/goods/recommend/detailNew` (URL fixa, 8 s, ≤ 256 KiB, `redirect: 'manual'`): link (`shareLink` só em `onelink.shein.com`) + título, preço, preço cheio e foto numa chamada. 401/403/`100105` → credencial recusada; 3xx/5xx/timeout/JSON inválido → indisponível; outro `code` → `null`. Log só com código.
- **`detectMarketplace.ts`**, **`parseProductRef.ts`**, **`verifyAffiliateLink.ts`** — hosts `br.shein.com`, `m.shein.com` (só `/br/`), `onelink.shein.com`; `goodsId` do `-p-<id>.html`; dono por `url_from=affiliate_koc_<id>`.
- **`isSupportedShareLink.ts`** — `shareLink` devolvido pela loja passa na mesma allowlist da URL colada.
- **`marketplaceEntitlement.ts`**, **`requireMarketplaceEnabled.ts`** — gate de plano por marketplace (`PLAN_FEATURE_UNAVAILABLE`).
- **`IMarketplaceRiskGate.ts`** — porta obrigatória nas 3 instâncias do resolver/builder (`offersContainer.ts`, `GenerateOfferUseCase.ts`).
- **`ResolveAffiliateProductUseCase.ts`** — ramo SHEIN: plano (antes de expandir) → credencial → aceite → 1 chamada; link gerado sai com `attributionVerified = true`; sem conta, link com afiliação segue sem dados.
- **`BuildTenantAffiliateLinkUseCase.ts`** — kinds `plan_unavailable` e `risk_not_accepted`; `sourceUrl` montada só com o id; `null` → `SHEIN_LINK_NOT_CREATED`.

#### Backend — automation (monitoramento)

- **`CapturedOffer.ts`**, **`IMonitorPorts.ts`**, **`ProcessPendingCapturedOffersUseCase.ts`** — `SKIPPED` com `MARKETPLACE_PLAN_UNAVAILABLE` / `MARKETPLACE_RISK_NOT_ACCEPTED` (retryable), em ramo próprio: o link Shein não some em silêncio.
- **`GroupMonitorConfigUseCases.ts`**, **`PrismaCapturedOfferRepository.ts`**, **`GroupMonitorDTO.ts`**, **`groupMonitoring.schema.ts`** — alerta `RISK_NOT_ACCEPTED` em `credentialAlerts` (só com credencial e sem aceite; `REJECTED` tem precedência).

#### Backend — extension (sessão Shein)

- **`SyncSheinSessionUseCase.ts`** — consentimento → aceite → plano → vínculo → ID do token (≠ cookie `memberId` → 422) → upsert cifrado → releitura do consentimento (revogado no meio → apaga a credencial e 403).
- **`extension.routes.ts`** — `PUT /extension/marketplaces/shein/session` (cookies `AT`/`memberId`, resposta `{ affiliateId }`), `POST …/shein/consent` (plano e aceite antes de gravar) e `DELETE …/shein/session` (revoga e apaga a credencial; 204 idempotente), por fábrica parametrizada.
- **`MarketplaceConsentUseCases.ts`**, **`IExtensionSessionRepository.ts`**, **`PrismaExtensionSessionRepository.ts`**, **`ExtensionSession.ts`**, **`extensionAuthHook.ts`** — consentimento por marketplace (`sheinConsentAt`, `hasConsent`).
- **`GetExtensionProfileUseCase.ts`** — permissão `shein.session` quando o tenant tem o plano. **`IExtensionEntitlementReader.ts`** — `hasMarketplace(tenantId, provider)`. **`constants.ts`** — `SHEIN_SESSION_COOKIES`.

#### Frontend — app 0.95.0

- **`AdminPlanEntitlementsPage.tsx`**, **`features/planEntitlementsAdmin/`**, **`adminPlanEntitlements.service.ts`**, **`AppRoutes.tsx`**, **`navigation/model.ts`** — `/admin/plan-entitlements` (super admin, seção Plataforma): chave × plano com `<Switch>`.
- **`features/settings/`**, **`AffiliateCredentialsPage.tsx`**, **`affiliateCredential.service.ts`**, **`api.types.ts`** — card Shein (travado por plano com selos vindos da API, sem extensão, sem vínculo, pronto, conectado, recusada, reaceite), aviso de risco fixo (com "Aceito em …"), diálogo de aceite (caixa desmarcada, só admin confirma, fora de `usePersistedState`; `riskNotice` ausente = aceite pendente; versão da API ≠ painel ou 409 `MARKETPLACE_RISK_NOTICE_OUTDATED` → só "Recarregar página"), conexão aceite → `/consent` → `shein.requestAccess` → espera pelo clique no ícone (`setTimeout` encadeado, retomada ao montar por `shein.status` `pending`), ID só mascarado com `Blurred`, desconectar pela rota da extensão; `marketplaceAvailability`; guarda de ordem em `useAffiliateCredentials.load` e `useExtension.refresh`.
- **`features/extension/contract/channel.ts`**, **`useExtension.ts`**, **`features/extension/strings.ts`** — ops `shein.*`, `supports(cap)`, mensagens dos novos `SyncErrorCode`.
- **`monitoring/strings.ts`**, **`CredentialAlerts.tsx`**, **`storefront/{types,strings}.ts`**, **`offerStore.ts`**, **`subscription/strings.ts`**, **`plans/catalog.ts`** — rótulo Shein, motivos e alerta novos, hosts, benefício MAX.

### Changed

- **`UpsertAffiliateSessionUseCase.ts`**, **`PrismaAffiliateCredentialRepository.ts`** — cookie de troca de token por provider (`ssid` × `AT`); `sessionIdentifier` substitui o `publicIdentifier` (create e update) para provider cujo ID segue a sessão.
- **`UpsertAffiliateCredentialUseCase.ts`**, **`affiliateCredential.routes.ts`** — rotas genéricas recusam SHEIN: `PUT /:provider` e `PUT /:provider/session` → 422; `DELETE /:provider` → 409 `USE_MARKETPLACE_DISCONNECT`.
- **`ListAffiliateCredentialsUseCase.ts`**, **`AffiliateCredentialPresenter.ts`**, **`affiliateCredential.schema.ts`** — listagem ganha `marketplaceAvailability` (`enabled`, `plans`, `riskNotice`).
- **`HttpShortLinkExpander.ts`** — `onelink.shein.com`: só GET, corpo ≤ 32 KiB, `input#url` vira a URL final sem nova requisição. **`HttpProductPageReader.ts`** — host Shein → `null` (página nunca lida). **`HttpOfferImageFetcher.ts`** — `ltwebstatic.com`.
- **`ResolveProductDataUseCase.ts`** — `productRefOf` com `goodsId`; SHEIN não chama o leitor de página. **`CampaignsMonitorAdapters.ts`** — não decifra sessão Shein para leitura de produto.
- **`IssueExtensionSessionUseCase.ts`** — re-vínculo a outro tenant zera `sheinConsentAt`.
- **`seed.ts`** — chave da allowlist admin com `update: {}` (seed não desfaz decisão do super admin).
- **`IAuditLogRepository.ts`** — `PLAN_ENTITLEMENT_CHANGED`, `MARKETPLACE_RISK_ACCEPTED`.

### Fixed

- **`BuildTenantAffiliateLinkUseCase.ts`**, **`ResolveAffiliateProductUseCase.ts`** — gate de plano antes de expandir (link curto Shein não é buscado sem plano); credencial já recusada não chama a Shein no gerador; `shareLink` revalidado.
- **`GroupMonitorConfigUseCases.ts`** — alerta de aceite some quando o aceite existe ou não há credencial.
- **`SyncSheinSessionUseCase.ts`**, **`PrismaExtensionSessionRepository.ts`** — corrida do sync com "Desconectar" preserva o consentimento de outras instalações do tenant.

### Breaking Changes

- Nenhuma de contrato público. Rotas e campos novos são adições; `marketplaceAvailability` é campo novo na listagem. Rotas genéricas passam a recusar só o provider novo `SHEIN`.

### Migration

- **`20261111090000_add_shein_affiliate_provider`** — `AffiliateProvider` ganha `SHEIN` (arquivo próprio: valor de enum não usável na mesma transação).
- **`20261111090100_add_shein_extension_consent`** — coluna `extension_sessions.sheinConsentAt`.
- **`20261111090200_add_audit_action_plan_entitlement_changed`** — `AuditAction` ganha `PLAN_ENTITLEMENT_CHANGED`.
- **`20261111090300_add_audit_action_marketplace_risk_accepted`** — `AuditAction` ganha `MARKETPLACE_RISK_ACCEPTED`.
- **`20261111090400_create_marketplace_risk_acceptances`** — tabela de aceites (único por tenant+provider+versão; FK tenant `CASCADE`, usuário `RESTRICT`).
- **`20261111090500_add_marketplace_shein_entitlement`** — presets `marketplace_shein_enabled` (false/false/true) + backfill dos tenants pelo preset vigente, `ON CONFLICT DO NOTHING`.

---

## [0.77.0] — 2026-11-10 — Reescrita com IA só no PRO e no MAX

### Changed

#### Backend — planos, gerador e monitoramento

- **`planPresets.ts`** — `ai_rewrite_enabled` false no LITE (PRO/MAX true; ausente segue liberado).
- **`OfferTextComposer.ts`** — trava única do plano antes de chamar a IA: com `false`, sai o modelo fixo (`aiErrorCode` `AI_PLAN_UNAVAILABLE`), inclusive com chave própria do tenant. Cobre gerar, gerar novamente e monitoramento.
- **`GroupMonitorConfigUseCases.ts`** — `limits.aiRewriteEnabled`; salvar IA no LITE grava Modelo/STANDARD sem recusar. **`ProcessPendingCapturedOffersUseCase.ts`** — config IA salva no LITE compõe como Modelo, sem selo de falha.
- **`OfferGeneratorConfigUseCases.ts`**, **`offer.schema.ts`** — `aiRewriteEnabled` na config do gerador.

#### Frontend — app 0.94.0

- **`MonitoringSettingsForm.tsx`**, **`settingsDraft.ts`** — card "Reescrita com IA" travado no LITE com selos PRO MAX e aviso; IA salva vale como Modelo; setas pulam o modo travado.
- **`AudiencePicker.tsx`**, **`OfferGeneratorForm.tsx`**, **`OfferResultPanel.tsx`**, **`OfferGeneratorPage.tsx`** — no LITE só "Padrão" fica selecionável (gerar e gerar novamente), com selos e aviso.
- **`plans/catalog.ts`**, **`subscription/strings.ts`** — benefício "Reescrita com IA para o seu público" no PRO; `ai_rewrite_enabled` e `ai_requests_per_day` a partir do PRO.

### Migration

- **`20261110120000_restrict_ai_rewrite_to_pro_max`** — preset LITE e tenants LITE com `ai_rewrite_enabled` = false.

---

## [app 0.93.0] — 2026-11-09 — Monitoramento: capturadas e fila recolhíveis

### Added

#### Frontend — componentes e monitoramento

- **`SectionCard.tsx`** — prop `collapseKey`: nasce recolhido, título vira botão (`aria-expanded`, chevron à direita), memória por navegador; a ação do cabeçalho segue clicável.
- **`CapturedOffersList.tsx`**, **`SendQueuePanel.tsx`** (prop `collapseKey`), **`MonitoringPage.tsx`** — Ofertas capturadas e Fila de envio nascem recolhidas no Monitoramento e lembram o estado; no gerador a fila segue aberta.

### Changed

- **`MonitorCard.tsx`** — cor do título do cabeçalho recolhível explícita (`text.primary`), não herdada do botão.

---

## [0.76.1] — 2026-11-09 — Encurtador shoope.top como link Shopee

### Fixed

#### Backend — gerador/monitoramento (campaigns)

- **`detectMarketplace.ts`**, **`HttpShortLinkExpander.ts`** — `shoope.top/…` caía em "Loja não suportada". É encurtador de **terceiro** (DivulgaLinks), não da Shopee, mas redireciona direto para `shopee.com.br/product/…`. Entra na allowlist da Shopee e em `SHORT_HOSTS`; como todo salto é revalidado, só vira oferta se o redirect cair em `shopee.com.br`.

#### Frontend (app 0.92.2)

- **`offerStore.ts`** — aviso "loja detectada" reconhece `shp.ee`, `shoope.top`, `a.co`, `link.amazon` e `amzlinks.in`, alinhado à API.

---

## [app 0.92.1] — 2026-11-09 — Formato da imagem: segmentos iguais

### Fixed

#### Frontend — gerador e monitoramento

- **`ImageModePicker.tsx`** — "Imagem com legenda" ficava espremida (3 linhas) porque o `<span>` do tooltip dentro do `ToggleButtonGroup` quebrava a largura igual e as bordas. Botão indisponível agora usa `aria-disabled` + classe `Mui-disabled` com `pointerEvents` ligado (tooltip sem invólucro, `describeChild`); segmentos `flex: 1 1 0`, 44 px de altura, rótulo em uma linha e ícone oculto em `xs`.

---

## [0.76.0] — 2026-11-09 — Monitoramento: padrões novos, recursos por plano e prévia do link

### Added

#### Backend — planos (tenants) e monitoramento (automation)

- **`entitlementKeys.ts`**, **`planPresets.ts`**, **`subscriptionLimits.ts`** — entitlements `enrich_link_only_enabled` (LITE false, PRO/MAX true) e `capture_outside_window_enabled` (só MAX); ausente = bloqueado.
- **`RegisterCapturedMessageUseCase.ts`** — fora da janela só captura com `captureOutsideWindow` **e** o entitlement do MAX (lido só nesse caso); `SaveGroupMonitorSettingsUseCase` grava `false` sem o plano, `limits.captureOutsideWindowEnabled` no GET.
- **`GroupMonitorConfigUseCases.ts`** — `limits.enrichLinkOnlyEnabled` no GET; salvar com `enrichLinkOnly` sem o plano → `PLAN_FEATURE_UNAVAILABLE`.
- **`ProcessPendingCapturedOffersUseCase.ts`** — captura só com link só vira oferta montada com o entitlement; plano rebaixado cai no texto original.
- **`OfferImageMode.ts`** — `MEDIA_IMAGE_MODE_ENABLED = false` e `effectiveImageMode`: "Imagem com legenda" desligada para todos os planos até nova decisão; `MEDIA` salvo sai como `LINK_PREVIEW` (envio, PATCH da oferta, config e captura do monitoramento).

#### Frontend — monitoramento e gerador (app 0.92.0)

- **`MonitorCard.tsx`** — prop `collapseKey`: card nasce recolhido, cabeçalho vira botão (`aria-expanded`), lembra aberto/fechado por navegador. Usado em Horário de postagem, Envio, Depois da captura e Texto da oferta.
- **`MonitoringSettingsForm.tsx`**, **`settingsDraft.ts`** — switch "Montar a oferta quando chegar só o link" travado fora do PRO/MAX (conta como desligado no salvar e no "não salvo").
- **`ImageModePicker.tsx`**, **`offerConfig.ts`**, **`OfferChatPreview.tsx`** — "Imagem com legenda" desabilitada com tooltip; padrão e valor efetivo = prévia do link.
- **`PlanAvailabilityBadges.tsx`**, **`ToggleOption.tsx`** (prop `badge`) — selos dos planos que incluem a opção (PRO MAX / MAX) ao lado de "Montar a oferta quando chegar só o link" e "Capturar fora do horário"; esta travada fora do MAX.
- **`subscription/strings.ts`**, **`plans/catalog.ts`** — linhas e benefícios "Oferta montada a partir só do link" (a partir do PRO) e "Captura fora do horário de postagem" (exclusivo MAX).

### Changed

- **`monitorSettings.ts`**, **`schema.prisma`** — padrões do monitoramento: intervalo 0–0, "digitando…" ligado 3 s, validade 24 h com e sem cupom, `enrichLinkOnly` false, `imageMode` `LINK_PREVIEW`; `Offer.imageMode` padrão `LINK_PREVIEW`. Só o DEFAULT muda: configurações salvas ficam como estão.

### Migration

- **`20261110000000_monitor_defaults_and_plan_gated_features`** — `ALTER COLUMN … SET DEFAULT` em `group_monitor_configs`/`offers`, presets do entitlement novo e backfill em `tenant_entitlements` (`ON CONFLICT DO NOTHING`). Roda no boot da Render.

---

## [0.75.1] — 2026-11-09 — Links link.amazon e contadores da fila

### Fixed

#### Backend — gerador/monitoramento (campaigns)

- **`detectMarketplace.ts`**, **`HttpShortLinkExpander.ts`** — `link.amazon/…` (encurtador atual da Amazon, salta por `amzlinks.in` até `amazon.com.br`) caía em "Loja não suportada": hosts fora da allowlist. Entraram `link.amazon` e `amzlinks.in`. O host responde 404 ao HEAD, então o expansor repete com GET em qualquer status ≥ 400 (antes só 405/501).
- **`GetSendQueueUseCase.ts`**, **`sendQueue.schema.ts`** — `counts.cancelledToday` (aditivo): cancelados do dia já eram contados no banco e descartados.

#### Frontend — fila de envio (app 0.91.1)

- **`SendQueuePanel.tsx`**, **`sendQueue/strings.ts`** — abas mostravam sempre "Aguardando (100)" e "Concluídos hoje (20)": usavam o tamanho da lista, que a API corta em 100/20. Agora usam os contadores exatos; "Mostrar os N próximos de TOTAL" quando a lista veio cortada.

---

## [0.75.0] — 2026-11-09 — Dashboard de consumo (séries e valores atuais)

### Added

#### Backend — leitura do dashboard de consumo (metrics)

- **`metrics/presentation/routes/opsMetrics.routes.ts`** — `GET /admin/ops/metrics/series` (baldes avg/min/max no servidor, até 12 métricas, janela ≤ 7 dias) e `GET /admin/ops/metrics/latest` (último valor 15 min, limiares dos alertas, top consultas, `samplerActive`, workers vivos); só super admin, sem chamar a Render.
- **`GetOpsMetricsSeriesUseCase.ts`**, **`GetOpsMetricsLatestUseCase.ts`** — validação de nomes contra `OPS_METRIC`, agrupamento por série e `kind` derivado.
- **`domain/services/opsMetricsSeriesPolicy.ts`** — `opsBucketMinutes` (5…360 min, ≤ 240 pontos) e `opsResourceKind` (api/postgres/worker/query/other), puras.
- **`PrismaOpsMetricsSampleRepository.ts`** — `aggregate`, `latestSince`, `latestStatementSnapshot` (SQL cru com `statement_timeout` 2 s; corte e balde em UTC independentes do `TimeZone` da sessão), contrato `IOpsMetricsSeriesReader`.
- **`opsMetrics.schema.ts`**, **`opsMetricsPresenter.ts`** — schemas de resposta fechados e presenters; `presentWorker` compartilhado.

### Changed

- **`ListOpsMetricsUseCase.ts`** — regra da janela extraída para `resolveOpsMetricsWindow` (reuso, sem mudança de contrato).

### Fixed

#### Backend — leitura do dashboard de consumo (metrics)

- **`PrismaOpsMetricsSampleRepository.ts`** (`aggregate`) — min/max de gauge vinham de `value` (média de 5 min) e escondiam picos; agora `meta.min`/`meta.max` com guarda `jsonb_typeof = 'number'` (senão `value`). Counters (`OPS_COUNTER_METRICS` em `OpsMetric.ts`) seguem em `value`.
- **`PrismaOpsMetricsSampleRepository.ts`**, **`GetOpsMetricsSeriesUseCase.ts`**, **`opsMetricsSeriesPolicy.ts`** — `/series` sem teto: `db_statement_total_ms` sem `resource` gerava uma série por `queryid`. Teto no SQL: top 10 `queryid` por `max(value)` na janela e no máximo 40 séries por resposta (`OPS_SERIES_MAX_STATEMENT_SERIES`, `OPS_SERIES_MAX_SERIES`; campos `maxStatementSeries`/`maxSeries` em `OpsMetricsSeriesFilter`).
- **`PrismaOpsMetricsSampleRepository.ts`** (`latestStatementSnapshot`) — rodava sem `statement_timeout`; agora uma consulta só em `$transaction` com `SET LOCAL statement_timeout = '2s'`, como as demais leituras.

## [0.74.0] — 2026-11-09 — Filas independentes, gate do chat e métricas de recursos

Tudo atrás de flags desligadas por padrão. Gates de produção de A, B e C seguem **pendentes**
(benchmark só sintético). Plano e revisões: `.specs/features/monitoring-queue-isolation/`.

### Added

#### Backend — fila de ofertas (campaigns, automation)

- **`campaigns/infrastructure/worker/OfferDispatchWorker.ts`**, **`app/offerWorkerComposition.ts`** — captura e envio em slots independentes no mesmo timer de 2 s (`OFFER_WORKER_INDEPENDENT_STAGES_ENABLED`); `stop()` sinaliza as duas etapas e espera sob o orçamento de shutdown. Antes, um envio lento (digitação, timeout de 60 s) segurava a preparação de capturas de todos os tenants. Benchmark sintético: espera p95 da captura 98,6 s → 29,0 s.
- **`ProcessPendingCapturedOffersUseCase.ts`**, **`ProcessDueOfferDispatchesUseCase.ts`** — contexto cooperativo (`AbortSignal`) e logs de observação por item (idade, duração, atraso), sem texto, link ou credencial.
- **`campaigns/application/services/ConcurrentOfferDispatchExecutor.ts`** — até 2 envios simultâneos entre sessões distintas (`OFFER_DISPATCH_CONCURRENCY`, 1–2; 2 exige etapas independentes). Vaga presa à promise original do sender; sessão excluída do claim até o settle.
- **`automation/infrastructure/repositories/PrismaCapturedOfferRepository.ts`** — claim justo de capturas pelo tenant menos atendido (`MONITORING_FAIR_CLAIM_ENABLED`), turno persistido via sequência, `SKIP LOCKED` e `lock_timeout`.

#### Backend — chat por entitlement (chat, messaging)

- **`chat/infrastructure/entitlement/CachedChatEntitlementGate.ts`**, **`messaging/infrastructure/ingestGate/`** — com `CHAT_INGEST_ENTITLEMENT_GATE_ENABLED`, tenant sem `chat_enabled` grava só o contato 1:1, não grava conversa/mensagem/histórico e só baixa imagem de grupo monitorado (`IIncomingMediaPolicy` nos adapters Baileys e Telegram). Ver `docs/chat-ingestao-por-entitlement.md`.

#### Backend — métricas de recursos (metrics, sessions)

- **`sessions/infrastructure/jobs/WorkerHeartbeatJob.ts`** — grava CPU do Node e p99 do event loop.
- **`metrics/`** — `OpsMetricsSamplerJob` (60 s, só worker, dono único por lease): Render Metrics API, `pg_stat_*` com `statement_timeout`, persistência a cada 5 min em `ops_metrics_samples` (7 dias), alertas só em log. `GET /admin/ops/metrics` só super admin. Ver `docs/ops-metricas.md`.

### Changed

- **`shared/events/InternalMessagingEvent.ts`** — `MESSAGE_RECEIVED` ganha `authorLid?` (dígitos). Emissor: `BaileysMessagingEngineAdapter`; consumidor: `ChatIncomingMessageListener` → `IngestIncomingMessageUseCase` (grava `chat_contacts.lid` só no 1:1). Telegram não emite; engine remota não transporta eventos.
- **`BaileysMessagingEngineAdapter.ts`** — menções e autor de citação consultam o par LID↔telefone no banco (com prazo) antes da engine; eco da própria mensagem é pulado no `notify` antes do download (vale também com flag desligada: era download descartado pelo dedup).
- **`PrismaOfferDispatchRepository.ts`** — `claimDue` aceita exclusão de sessões; lista vazia = SQL idêntico ao anterior.

### Migrations

- `20261109100000_add_worker_heartbeat_resources` — `worker_heartbeats.cpuPct`/`eventLoopP99Ms` nullable.
- `20261109110000_create_ops_metrics_samples`, `20261109110500_add_ops_metrics_samples_at_index` — tabela nova sem tenant.
- `20261109120000_add_chat_contact_lid` — `chat_contacts.lid` nullable + índice `(tenantId, lid)`, sem backfill.
- `20261109130000_add_monitoring_claim_turn` — `tenants.monitoringClaimTurn` + sequência, sem backfill.
- Todas aditivas, seguras para deploy sobreposto com imagem antiga. Sem `lock_timeout` na migration: falha registraria a migration como falha (P3009) e travaria o boot; tabelas afetadas são pequenas (chat_contacts ~55 mil linhas).

## [0.73.3] — 2026-11-08 — Plano de isolamento das filas

### Documentation

- **`.specs/features/monitoring-queue-isolation/`** — requisitos, desenho, tarefas, gates de recursos e revisão do plano de independência de captura/envio; concorrência e justiça por tenant condicionadas à medição. Sem alteração de código operacional, migration aplicada ou ativação de flags.
- **`.specs/codebase/TESTING.md`** — corrige matriz desatualizada: integração Postgres/Redis local já existe e exige execução serial; SQL/claims devem ter testes de integração.

## [0.73.2] — 2026-11-08 — plano DEV no fluxo de assinatura

### Fixed

- **`tenants/domain/planPresets.ts`** — mapeia `afiliado-dev-anual` e `copysync-dev-anual` para `COPYSYNC_MAX`, de acordo com a configuração do plano DEV no Hub; ativação, renovação e reconciliação usam os limites existentes. Testes cobrem provisionamento, reentrega idempotente e aliases desconhecidos. Sem migration ou alteração de dados.

## [0.24.0] — 2026-10-27 — Extension Bridge API (F1)

### Added

#### Backend — Módulo Extension (sessão por cookie, ciclo de vida, outbox)

- **`extension/domain/`** — Entidades ExtensionSession, ExtensionInstallation; contratos IExtensionSessionRepository, IExtensionInstallationRepository, IExtensionEntitlementReader; constantes de TTL
- **`extension/infrastructure/`** — PrismaExtensionSessionMapper, PrismaExtensionInstallationMapper, PrismaExtensionSessionRepository, PrismaExtensionInstallationRepository, extensionContainer (lazy singleton)
- **`extension/application/use-cases/`** — IssueExtensionSessionUseCase, ValidateExtensionSessionUseCase, RevokeExtensionSessionUseCase, GetExtensionProfileUseCase, RecordLifecycleSignalUseCase
- **`extension/presentation/`** — extensionAuthHook (cookie → sha256 → lookup), extensionRequestGuard (X-Client, X-Installation-Id, Origin), cookieHelper (parse/set/clear sem @fastify/cookie)
- **`extension/presentation/routes/extension.routes.ts`** — POST /session (Bearer), DELETE /session (cookie), GET /me (cookie), POST /heartbeat (cookie), GET /sessions (Bearer), DELETE /sessions/:id (Bearer), POST /lifecycle/event (público), POST /lifecycle/uninstall (público)

#### Backend — Infraestrutura

- **`shared/http/rateLimitPresets.ts`** — Presets de rate limiting (lifecycle, extensionAuth, extensionSync, general)
- **`@fastify/rate-limit@^9`** — Rate limiting global (120 req/min por IP)
- **Migration `20261027120000_add_extension_sessions_lifecycle_outbox`** — Tabelas extension_installations, extension_sessions, extension_lifecycle_events, hub_outbox_events, hub_outbox_sequences; enum ExtensionInstallationStatus, HubOutboxEventStatus; novos campos em affiliate_credentials; preset marketplace_extension nos 3 planos

#### Backend — Entitlements

- **`tenants/domain/contracts/IEntitlementReader.ts`** — Movido de campaigns (re-export mantido)
- **`tenants/infrastructure/repositories/PrismaEntitlementReader.ts`** — Movido de campaigns (re-export mantido)
- **`shared/errors/internal/PlanErrors.ts`** — PlanFeatureUnavailableError genérico

### Changed

- **`shared/config/env.ts`** — CORS_ORIGIN default '' (era '*'); novas vars EXTENSION_ORIGINS, HUB_EVENTS_*, ML_ACCOUNT_HMAC_KEYS; validação de produção; transforms PANEL_ORIGIN, EXTENSION_ORIGINS_LIST, HUB_EVENTS_CONFIGURED
- **`app/app.ts`** — CORS fail-closed (sem wildcard), trustProxy 1, credentials:true, allowedHeaders += x-client/x-installation-id; Swagger CopySync API; removidas URLs waioprime
- **`integrations/application/dtos/AffiliateCredentialDTO.ts`** — AffiliateSessionSecret: `{cookies, csrf?}` (era `{sessionToken, csrfToken}`)
- **`integrations/application/use-cases/UpsertAffiliateSessionUseCase.ts`** — Formato cookies; compara ssid para detectar mudança
- **`integrations/application/use-cases/ResolveAffiliateCredentialUseCase.ts`** — parseSession aceita formato legado e novo
- **`campaigns/domain/contracts/IAffiliateCredentialResolver.ts`** — session type `{cookies}` (era `{sessionToken}`)
- **`campaigns/domain/contracts/IProductPageReader.ts`** — mercadoLivreCookies (era mercadoLivreSessionToken)
- **`campaigns/infrastructure/http/HttpProductPageReader.ts`** — Lê ssid do mapa de cookies

### Fixed

- **`integrations/billing/SyncTenantEntitlementsUseCase.ts`** — planSlug atualizado mesmo sem presets; `preset.value ?? 'false'` para booleanas
- **`integrations/billing/ApplyBillingEventUseCase.ts`** — `preset.value ?? 'false'` (era `?? undefined`)

### Breaking Changes

- **AffiliateSessionSecret** mudou de `{sessionToken, csrfToken}` para `{cookies: Record<string,string>, csrf?: string}`. parseSession aceita ambos formatos na leitura.
- **IProductPageReader** campo `mercadoLivreSessionToken` → `mercadoLivreCookies: Record<string,string>`
- **CORS** não aceita mais wildcard `*` em produção; CORS_ORIGIN deve ser explícito

---

## [0.75.0] — 2026-11-09 — Dashboard de consumo (séries e valores atuais)

### Fixed — app 0.82.1 — Conferência visual e testes estáveis

- **`app/AppLayout.tsx`, `pages/DashboardPage.tsx`** — seletor de tema no cabeçalho mobile; tenant e sessões do dashboard borram pelas flags de privacidade; chip do tenant com largura máxima; botão "Gerenciar" não vaza a 375 px.
- **`components/PostingWindowField.tsx`, `ConfigConfirmStep.tsx`, `SessionStatusChip.tsx`, `AdminWorkersPage.tsx`** — contraste dos dias, ícone ao lado do resumo do horário, rótulo de capacidade sem corte, coluna do worker com largura mínima.
- **`OfferGeneratorForm.tsx`, `SettingsLayout.tsx`, `AiSettingsPage.tsx`** — ícone de brilhinhos trocado (regra sem sparkles).
- **Testes do painel** — corrida real em `MonitoringPage.test.tsx`; `waitFor` do Testing Library; relógio real restaurado no `afterEach`; prazos de teste maiores sob carga.
- **API (testes)** — testes de integração só-Redis rodam sem banco; Redis descartável com nome único por porta.

### Changed — api 0.64.0 · app 0.82.0 — Só login concluído ocupa vaga do worker (E4 T24)

- **`CapacityLimitedLeaseGate.ts`, `ISessionSocketControl.ts`, adapters Baileys/Telegram, `sessionLeaseContainer.ts`, `AdoptNextSessionUseCase.ts`, `WorkerHeartbeatJob.ts`** — decisão do dono: sessão em QR/pareamento/código/senha não ocupa vaga de `WORKER_MAX_SESSIONS`; teto próprio `WORKER_MAX_PENDING_LOGINS` (padrão 50); login concluído com o worker cheio fica; adoção para com autenticadas ≥ teto. Sem efeito com `WORKER_ADOPTION_ENABLED=false`.
- **Migration `20261105120000_add_worker_heartbeat_pending_logins`** — coluna aditiva `worker_heartbeats.pendingLogins`.
- **`/admin/workers`, `AdminWorkersPage.tsx`** — coluna "Aguardando login".

### Fixed — api 0.63.0 · app 0.81.0 — Correções das revisões independentes (E3, E4, Assinatura, disparo)

#### Backend

- **`remote/transport/BullEngineCommandQueues.ts`, `shared/errors/internal/MessagingErrors.ts`** — comando com job já ativo no timeout devolve `ENGINE_COMMAND_OUTCOME_UNKNOWN` (504) em vez de `ENGINE_NOT_READY` (reenvio manual duplicava); `maxStalledCount: 0`; ready+add dentro do prazo; close do worker com teto de 20 s.
- **`app/server.ts`, `shared/config/env.ts`, `app/roleComposition.ts`** — falha de boot encerra o processo; `http`/`worker` exigem S3 completo; relay do `http` sobe em background (porta antes do Redis), `/health` com `relay`.
- **`remote/transport/RedisEngineRpc.ts`, `remote/outboundMediaTransfer.ts`** — RPC com `deadline` (pedido vencido não executa); varredura de `outbound-tmp/` (> 1 h).
- **`sessions/application/use-cases/AdoptNextSessionUseCase.ts`, `CapacityLimitedLeaseGate.ts`, `PrismaSessionAdoptionRepository.ts`** — adoção abre como automática e devolve vaga/contador ao perder (`revertAdoptAttempt`); reserva síncrona de vaga no teto; Telegram em `AWAITING_CODE/PASSWORD` fora da adoção; `/admin/workers` sem consulta com a flag desligada; `PrismaJobLease` em `shared/infrastructure/jobs/`.
- **`integrations/billing/billing.routes.ts`, `parseExpiresAt.ts`** — `expiresAt` malformado → 400 `invalid_expires_at` (antes virava "sem vencimento").
- **`campaigns/domain/services/postingWindow.ts`, `PrismaOfferDispatchRepository.ts`** — janela com início 24:00 normalizada (regra e SQL iguais); claim com fuso fixo `America/Sao_Paulo`.
- **`automation/.../GroupMonitorConfigUseCases.ts`, `PrismaGroupMonitorRepository.ts`** — grupo de disparo preso a sessão apagada não bloqueia outro monitoramento.

#### Frontend

- **`features/chat/media/*`** — envio com resultado desconhecido não oferece "Tentar de novo".
- **`pages/settings/SubscriptionPage.tsx`, `SubscriptionPlanCard.tsx`** — troca de tenant mostra skeleton; CTA só para ADMIN confirmado.
- **`features/offers/components/config/*`** — resumo do horário no Confirmar; catálogo de grupos buscado uma vez; assistente valida limite pela união; foto do grupo e da sessão borram.

### Added — app 0.80.0 — Tema sistema/claro/escuro e ajustes do painel

#### app

- **`contexts/ThemeContext.tsx`, `contexts/themePreference.ts`, `components/ThemeModeSelector.tsx`** — tema com três opções (sistema, claro, escuro; padrão sistema, segue `prefers-color-scheme` e reage à mudança). Preferência na mesma chave `colorMode` (valores antigos respeitados); um seletor substitui os quatro toggles (layout, login, convite, páginas públicas).
- **`app/AppLayout.tsx`, `features/privacy/privacyFlags.ts`** — nome do tenant no cabeçalho, na topbar e no menu de troca borra com a flag `layout.tenantName`.
- **`theme/theme.ts`** — `ptBR` do MUI no tema: textos padrão (ex.: "Fechar" do Alert) em pt-BR.
- **`features/offers/components/AudiencePicker.tsx`** — cards de público-alvo não cortam a 1280 px (grade pela largura do formulário, reticências + Tooltip).
- **Assinatura, disparo, E3:** `features/chat/media/*` — envio com resultado desconhecido (`ENGINE_COMMAND_OUTCOME_UNKNOWN`) não oferece "Tentar de novo".

### Added

#### Separação HTTP × worker (`messaging`, `sessions`, `chat`, escala E3) e adoção por capacidade (escala E4) — api 0.62.0 · app 0.79.0

Doc: `docs/arquitetura-escala.md` §3.2, §3.3, §5.1, §6. Com HTTP e sockets em processos diferentes rotas, WS e suspensão de tenant não funcionavam, e sessão órfã só voltava com clique do usuário, sem teto por processo. Defaults (`PROCESS_ROLE=all`, `WORKER_ADOPTION_ENABLED=false`) = comportamento anterior (smokes com log idêntico). Breaking: nenhum. Migration: sim (`worker_heartbeats`). Pendências: smoke com sessão real, timeout do comando de texto (60 s), vaga presa por QR sem leitura.

- **`env.ts`** + **`processRole.ts`** — `PROCESS_ROLE` (`http|worker|all`), `REDIS_URL`, `ENGINE_COMMAND_CONCURRENCY` (2); `http`/`worker` exigem Redis e `MEDIA_STORAGE_DRIVER=s3`; `all` nunca abre Redis
- **`localEngineContainer.ts`** + **`roleComposition.ts`** + **`session.routes.ts`** — engine montada fora das rotas; rotas leem `getActiveEngine()` (remota no `http`, sem Baileys/GramJS)
- **`redisConnections.ts`** + **`scripts/redis-descartavel.sh`** — ioredis/BullMQ lazy, fechados no shutdown
- **`engineCallPlan.ts`** + **`engineCallCodec.ts`** + **`engineErrorWire.ts`** + **`ports.ts`** — método → local/rpc/command/open; erro interno atravessa como `{code,message,meta}`
- **`RedisEngineRpc.ts`** + **`BullEngineCommandQueues.ts`** — RPC 10 s; filas `engine-cmd-{workerId}` e `session-open`, sem retry
- **`EngineCommandServer.ts`** + **`RemoteMessagingEngineAdapter.ts`** + **`outboundMediaTransfer.ts`** — worker valida posse e solta lease após disconnect/logout; `http` resolve o dono pelo lease; mídia por objeto temporário
- **`createOutboundMessageId`** async nos chamadores — id do Baileys exige o socket do dono
- **`RedisChatEventRelay.ts`** — WS entre processos por `tenant:{id}`; SSE `GET /chat/events` removido
- **`FailOrphanPendingMediaUseCase.ts`** — boot poupa mídia de sessão com lease vivo de outro processo
- **`processJobs.ts`** + **`workerApp.ts`** + **`server.ts`** — jobs, boot e shutdown por papel; worker só com `/health`; `/health` com `role`
- **`workerAdoption.ts`** + **`sessionAdoptionPolicy.ts`** — `WORKER_ADOPTION_ENABLED`, `WORKER_MAX_SESSIONS` (40), `WORKER_SHARD`; tick 5 s, backoff até 30 min, 5 tentativas, heartbeat 20 s, alerta > 80 %
- **Migration `20261104160000_create_worker_heartbeats`** + **`PrismaWorkerHeartbeatRepository.ts`** — ocupação por processo
- **`PrismaSessionAdoptionRepository.ts`** — adoção `FOR UPDATE SKIP LOCKED` (inclui `AWAITING_*` órfã), tentativa contada na adoção, esgotadas → `FAILED` auditado
- **`CapacityLimitedLeaseGate.ts`** — teto no gate do lease (rota, `session-open`, bootstrap, ticker); cheio → 503
- **`AdoptNextSessionUseCase.ts`** + **`SessionAdoptionTicker.ts`** + **`sessionAdoptionContainer.ts`** — readoção; com a flag o bootstrap vira ticker
- **`markConnectRequested.ts`** + listener de `SESSION_CONNECTED` — zeram o backoff
- **`WorkerHeartbeatJob.ts`** + **`WorkerCapacityAlertJob.ts`** + **`shared/jobs/PrismaJobLease.ts`** — heartbeat e alerta sob `JobLease` (só log; e-mail adiado)
- **`GET /admin/workers`** + **`awaitingCapacity`** no item de sessão — super-admin vê ocupação; sessão sem vaga sinalizada
- **`server.ts`** — shutdown com adoção: ticker/heartbeat → jobs → mídia com teto → sockets → flush → leases → heartbeat apagado
- **app `useChatSSE.ts`** (removido), **`SessionStatusChip.tsx`** + **`sessions/strings.ts`** (chip "Aguardando capacidade"), **`workersAdmin/`** (página `/admin/workers`)
- **Docs** — `arquitetura-escala.md` (fases 3/4, envs, checklist multi-processo, o que não fazer), `plano-lancamento-hub-copysync.md` (trilha E), `sessoes-conexao.md`, linha no `AGENTS.md`

#### Grupos de disparo e horário de postagem (`campaigns`, `automation`, app `broadcastGroups`/`offers`/`monitoring`) — api 0.61.0 · app 0.78.0

Doc: `docs/grupos-de-disparo-e-horario.md`. O limite de grupos de disparo era contado separado no gerador e em cada monitoramento (LITE chegava a 10 com limite 5), não havia tela única dos grupos e o horário não tinha dias da semana nem valia para o gerador. Breaking: nenhum. Migration: sim.

- **`broadcastGroupUnion.ts`** + **`IBroadcastGroupUsageReader.ts`** + **`PrismaBroadcastGroupUsageReader.ts`** — união `offer_destinations` ∪ `broadcast_groups` por sessão + JID, `tenantId` em toda consulta
- **`OfferGeneratorConfigUseCases.ts`** + **`GroupMonitorConfigUseCases.ts`** — limite `broadcast_groups`/`telegram_broadcast_groups` e `usage` pela união; envio intocado. **Deploy:** tenant já acima do limite pela soma não salva novos destinos até remover grupos
- **`ListBroadcastGroupsUseCase.ts`** + **`RemoveBroadcastGroupUseCase.ts`** + **`IBroadcastGroupRemover.ts`** + **`broadcastGroups.routes.ts`** — `GET /campaigns/broadcast-groups` (catálogo com `usedBy`) e `DELETE /:conversationId` (remove de todos os usos, transação, idempotente)
- **Migration `20261104180000_add_posting_schedule_weekdays`** — `group_monitor_configs.weekdaysMask` (127) e `offer_generator_configs.windowStartMinute`/`windowEndMinute`/`weekdaysMask` (0/1440/127); só ADD COLUMN DEFAULT
- **`postingWindow.ts`** + **`operatingWindow.ts`** — regra pura com dias da semana (madrugada = dia do início, até 7 dias, mask 0 inválido)
- **`PrismaOfferDispatchRepository.ts`** — claim respeita dia da semana do monitoramento e janela do gerador; `scheduledAt` explícito ignora a janela
- **`groupMonitoring.schema.ts`** + **`monitorSettings.ts`** + **`PrismaGroupMonitorMapper.ts`** + **`RegisterCapturedMessageUseCase.ts`** + **`ProcessPendingCapturedOffersUseCase.ts`** — `weekdays` no monitoramento (contrato e coluna juntos), captura e `fitSlot` usam o dia
- **`fitSlots.ts`** + **`offer.schema.ts`** + **`PrismaOfferGeneratorConfigRepository.ts`** + **`SendOfferUseCase.ts`** + **`OfferSendControlUseCases.ts`** — horário do gerador na config; disparo e retomada sem `scheduledAt` encaixam na janela
- **app `broadcastGroups.service.ts`** + **`useBroadcastGroups.ts`** + **`BroadcastGroupsTable.tsx`** + **`BroadcastGroupsPage.tsx`** + **`AppRoutes.tsx`** + **`navigation/model.ts`** — página `/broadcast-groups` com filtro persistido, remoção com confirmação e item no menu Afiliados
- **app `broadcastGroups/strings.ts`** + **`privacyFlags.ts`** — textos e flags `broadcastGroups.groupNames`/`groupAvatars`/`sessionName`
- **app `ChannelCounterChips.tsx`** + **`GroupUsageChip.tsx`** — tooltip "o limite soma gerador e monitoramento"
- **app `PostingWindowField.tsx`** + **`postingWindowStrings.ts`** — slider + dias da semana; usado em **`MonitoringSettingsForm.tsx`** (rascunho v6, `OperatingWindowField` removido) e no passo **`ConfigScheduleStep.tsx`** do **`OfferConfigWizard.tsx`** (rascunho v2)
- **Docs** — `docs/grupos-de-disparo-e-horario.md`, linha no `AGENTS.md`, roadmap itens 5 e 6 ✅, `fila-de-envio.md` §2.6, `monitoramento-grupos.md` §2.2/§3, `gerador-de-ofertas.md`

#### Tela Assinatura (`tenants`, `billing`, `auth`, app `subscription`) — api 0.60.0 · app 0.77.0

Doc: `docs/assinatura.md`. O tenant não tinha onde ver plano, status, vencimento e uso × limite, e o suspenso ficava preso no `TENANT_SUSPENDED` sem acesso ao motivo.

- **Migration `20261105001005_add_tenant_subscription_expires_at`** + **`Tenant.ts`** + **`PrismaTenantMapper.ts`** — `subscriptionExpiresAt` (nulo = vencimento desconhecido)
- **`ApplyBillingEventUseCase.ts`** + **`billing.routes.ts`** — receiver grava `expiresAt` em `activated`/`renewed`/`updated` (ISO inválido → `null`); demais eventos preservam
- **`resolveMembership.ts`** + **`tenantAnyStatusHook.ts`** — `allowInactive`; hook só para `GET /subscription` (não-membro segue 403)
- **`subscriptionLimits.ts`** — itens exibidos a partir de `ENTITLEMENT_KEYS` (regras de ausente; chave nova sem linha falha o teste)
- **`ITenantUsageReader.ts`** + **`PrismaTenantUsageReader.ts`** — uso por canal com `tenantId` em toda consulta
- **`IEntitlementSnapshotReader.ts`** + **`PrismaEntitlementReader.ts`** — leitura em lote (1 `findMany`)
- **`GetTenantSubscriptionUseCase.ts`** + **`TenantSubscriptionDto.ts`** — tenant + entitlements + uso em paralelo; 404 sem tenant
- **`subscription.routes.ts`** + **`SubscriptionPresenter.ts`** + **`routes.ts`** — `GET /subscription`; slug `COPYSYNC_LITE/PRO/MAX` → `starter/profissional/business`
- **app `subscription.service.ts`** + **`api.types.ts`** — `getSubscription()` e `SubscriptionResponse`
- **app `features/plans/checkout.ts`** + **`.env.example`** — `buildCheckoutUrl` (`VITE_BILLING_CHECKOUT_URL`, repassa `utm_*`/`gclid`/`fbclid`; sem env → `null`)
- **app `features/subscription/`** (`strings.ts`, `SubscriptionPlanCard.tsx`, `SubscriptionLimitsTable.tsx`, `usageTone.ts`) + **`privacyFlags.ts`** — card do plano (CTA só ADMIN), tabela de limites por canal, flag `subscription.tenantName`
- **app `SubscriptionPage.tsx`** + **`AppRoutes.tsx`** + **`SettingsLayout.tsx`** — rota `/settings/subscription` em Configurações
- **app `apiClient.ts`** — `TENANT_SUSPENDED` redireciona uma vez para `/settings/subscription?suspended=1` (sem loop, sem limpar sessão)
- **Docs** — `docs/assinatura.md`, linha no `AGENTS.md`, `arquitetura-central-billing.md` (linha "Painel") e `navegacao-produtos.md` (Assinatura, Grupos de disparo, Workers)

#### Lease de sessão e CAS no auth state (`sessions`, `messaging`, escala E2) — api 0.59.0

- **Migration `20261104150000_add_session_lease`** — `ownerWorkerId`, `leaseUntil`, `connectRequestedAt`, `nextAdoptAt`, `adoptFailures`, `shard` em `sessions` (só ADD COLUMN; backfill de `connectRequestedAt` nas `CONNECTED`)
- **`sessionLeasePolicy.ts`**, **`workerIdentity.ts`**, **`env.ts`** (`WORKER_ID` opcional) — TTL 60 s, renovação 20 s, fence 55 s; id do processo único por boot
- **`PrismaSessionLeaseRepository.ts`**, **`SessionLeaseLedger.ts`**, **`Acquire/Renew/ReleaseSessionLeaseUseCase.ts`**, **`SessionLeaseKeeper.ts`**, **`sessionLeaseContainer.ts`** — um dono por sessão; lease perdido ou fence vencido derruba o socket sem gravar
- **`ISessionSocketControl.ts`**, **`BaileysMessagingEngineAdapter.ts`**, **`TelegramMessagingEngineAdapter.ts`**, **`MessagingEngineRouter.ts`** — `abortSession`/`closeAllSockets`/`listLocalSessionIds`; socket só abre com lease (`SessionLeaseHeldError` → 503)
- **`PrismaSessionAuthStateRepository.ts`**, **`BaileysAuthStatePersistence.ts`** — CAS por `version` em `writeKeys`; conflito descarta e derruba o socket
- **`markConnectRequested.ts`** — grava `connectRequestedAt` em connect, reconnect, pairing-code e login Telegram
- **`Disconnect/Logout/DeleteSessionUseCase.ts`**, **`TenantSuspendedSessionListener.ts`** — limpam `connectRequestedAt` com o status antes da engine e soltam o lease depois
- **`Connect/ReconnectSessionUseCase.ts`**, **`RequestSessionPairingCodeUseCase.ts`**, **`SessionLoginByCodeUseCases.ts`** — lease de outro processo restaura o status anterior e devolve 503
- **`SessionStatusReconciler.ts`**, **`SessionBootstrapService.ts`** — boot só toca sessões sem lease vivo; lease de outro processo é pulado sem gravar (readoção na E4)
- **`server.ts`** — keeper no boot; shutdown: keeper → jobs → drain de mídia → `closeAllSockets` → flush → `releaseAllOwned` → `app.close()`

#### Limite diário do gerador de ofertas por plano (`tenants`, `billing`, `campaigns`) — api 0.58.0

- **`planPresets.ts`** — `offer_generations_per_day`: LITE 5, PRO 20, MAX `null` (ilimitado explícito); tipo aceita `null` (só chave numérica)
- **`entitlementJsonValue.ts`**, **`ApplyBillingEventUseCase.ts`**, **`SyncTenantEntitlementsUseCase.ts`**, **`prisma/seed.ts`** — preset `null` grava `Prisma.JsonNull`; antes o `?? 'false'` virava string "false" e chave omitida fazia o upgrade PRO→MAX herdar o `20`
- **Migration `20261104140000_add_offer_generations_entitlement_presets`** — presets nos três planos + backfill dos tenants com plano (`DO NOTHING`)
- **Testes** — `planPresets.test.ts` trava 5/20/null; `ApplyBillingEventUseCase.test.ts` cobre upgrade PRO→MAX sobrescrevendo com JSON null

#### Frontend — Rodízio de links com limites por canal (`linkRotation`) — app 0.76.0

- **`channelLimits.ts`**, **`RotationChannelUsage.tsx`** — uso e limite de links por canal no cabeçalho ("WhatsApp 1/1 · Telegram 0/1"; "Telegram: a partir do PRO" no LITE); seletor de sessão trava canal sem vaga com motivo e "Ver planos"; limite de grupos por link segue o canal do rodízio; `PLAN_LIMIT_REACHED` das 4 chaves abre o upgrade certo

#### Rodízio de links com limites por canal (`link-rotation`, `tenants`, `plans`) — api 0.57.0 · app 0.75.0

- **`channelLimits.ts`**, **`planPresets.ts`** — `telegram_link_rotations` / `telegram_link_rotation_groups` (LITE 0/0, PRO 1/5, MAX 2/10); `link_rotations`/`link_rotation_groups` passam a ser do WhatsApp
- **Use cases do rodízio** — criar, reativar, trocar sessão de canal, salvar grupos e plano rebaixado contam e limitam pelo canal do rodízio; `GET /link-rotation` devolve `limits`/`usage` por canal
- **Migration `20261104130000_add_telegram_link_rotation_entitlement_presets`** — presets das chaves do rodízio nos três planos + backfill
- **Planos** — linha "Rodízio de links" por canal na tabela; destaque "Rodízio de links no Telegram" com o limite no PRO e no MAX

#### Grupos onde a sessão pode postar/convidar (`messaging`, `campaigns`, `automation`, `link-rotation`) — api 0.56.0 · app 0.74.0

- **`BaileysMessagingEngineAdapter.listParticipatingGroups`** — WhatsApp passa a marcar `canPost` (grupo só-admins e sessão não admin → `false`, `ADMINS_ONLY`) e `canInvite` (só admin), do metadado já buscado; destino sem permissão → `GROUP_NOT_POSTABLE` também no WhatsApp
- **`TelegramMessagingEngineAdapter.ts`** — `postBlockedReason` (`CHANNEL_READONLY`/`ADMINS_ONLY`), `inviteBlockedReason`, cache de 60 s na lista de dialogs
- **Configs do Monitoramento e do Gerador** — grupos salvos trazem `canPost`/`postBlockedReason` (lista ao vivo; sessão fora → `null`); lista do rodízio não filtra mais e traz `canInvite`
- **Painel** — `HideUnavailableSwitch` + `UnavailableReason` (`app/src/components`): "Ocultar grupos onde não posso postar" ligado por padrão no disparo do Monitoramento e no Gerador, "…gerar convite" no Rodízio (grupo sem convite entra com link manual); grupo salvo bloqueado ganha chip "Envio bloqueado" e alerta

#### Frontend — Cross Channel nos planos (`plans`) — app 0.73.0

- **`catalog.ts`**, **`PlanCard.tsx`** — bloco em destaque **Cross Channel** no MAX (monitorar no Telegram e postar no WhatsApp e vice-versa), ícone com os logos dos dois canais (`featureIcon`)

#### Frontend — Cross Session nos planos (`plans`) — app 0.72.0

- **`catalog.ts`**, **`PlanCard.tsx`** — recurso de monitorar em uma sessão e disparar em outra do mesmo canal passa a se chamar **Cross Session** (`CROSS_SESSION_NAME`); benefício com `featureName` vira bloco em destaque (moldura em gradiente, ícone, nome, chip Exclusivo) no MAX

#### Rodízio de links com Telegram (`link-rotation`, `messaging`) — api 0.55.0 · app 0.71.0

- **`link-rotation/domain/services/inviteUrl.ts`** — link de convite por canal (canal = engine da sessão do rodízio): WhatsApp `chat.whatsapp.com/<code>`; Telegram `t.me/+<code>`, `t.me/joinchat/<code>`, `t.me/<username>`. Antes um grupo Telegram geraria `chat.whatsapp.com/+…` quebrado
- **Capacidade por canal** — WhatsApp 50–1.024 (padrão 1.000), Telegram 50–200.000 (padrão 10.000; canal de transmissão não tem teto real)
- **`TelegramMessagingEngineAdapter.ts`** — `canInvite` na lista de grupos (rodízio filtra por ele), `GROUP_INVITE_NOT_ALLOWED` sem permissão de admin, contagem de membros de supergrupo/canal
- **Painel** — seletor de sessão e chips com foto, logo do canal e flag de privacidade `linkRotation.sessionAvatar`; link e ajuda no formato do canal

#### Frontend — Destaque do Telegram nos planos (`plans`) — app 0.70.0

- **`catalog.ts`**, **`PlanCard.tsx`** — benefício com `channel`: linha em destaque com logo e faixa na cor da marca. PRO e MAX ganham "Telegram: monitore e envie em grupos e canais". Corrige rolagem lateral no celular (`srOnly` da `ChannelLimitsTable` com `width: 1` = 100% no MUI)

#### Telegram — monitorar canais só inscritos (`messaging`, `campaigns`, `automation`) — api 0.54.0 · app 0.69.0

- **`TelegramMessagingEngineAdapter.listParticipatingGroups`** — lista todos os grupos e canais ativos com `canPost` (antes escondia canais sem permissão de postar, e o canal do concorrente não podia ser monitorado)
- **`EnsureSessionGroupUseCase`** — `purpose` `monitor` × `send`; destino sem permissão → `GROUP_NOT_POSTABLE` (422). Monitoramento usa `monitor` nos monitorados e `send` no disparo; rodízio de links filtra `canPost`
- **`GroupPickerDialog.tsx`**, **`ConfigGroupsStep.tsx`** — seletor de monitorados mostra tudo; disparo e gerador escondem onde não dá para postar

#### Frontend — Monitoramento e Gerador por canal (`monitoring`, `offers`) — app 0.68.0

- **`features/monitoring/utils/channelLimits.ts`**, **`GroupUsageChip.tsx`**, **`GroupPickerDialog.tsx`** — uso e limite de grupos monitorados e de disparo por canal ("WhatsApp 3/10 · Telegram 1/10"), bloqueio por canal no seletor, logo do canal nas sessões e chips "Envia por"; aviso de "marcar todos" sem efeito no Telegram; erro de limite por canal abre o aviso de upgrade certo
- **`ConfigSessionStep.tsx`**, **`ConfigGroupsStep.tsx`**, **`ChannelCounterChips.tsx`**, **`offerErrors.ts`** — gerador conta sessões e grupos por canal; sessão cruzada só avisa com 2+ sessões do mesmo canal
- **`ChannelLogo.tsx`**, **`DashboardPage.tsx`** — logo do canal reutilizável; dashboard com "Sessões" de ambos os canais

#### Frontend — Planos com limites por canal (`plans`) — app 0.67.0

- **`ChannelLimitsTable.tsx`**, **`catalog.ts`** — cartão de plano com tabela canal × sessões/monitorados/disparo (Telegram "A partir do PRO" no LITE); teste trava catálogo × presets da API; regra de sessão cruzada por canal no texto
- **`planUpsell.ts`** — tipos de upgrade para grupos monitorados e de disparo por canal

#### Backend — Monitoramento e gerador de ofertas pelo Telegram (`messaging`, `chat`, `campaigns`) — api 0.53.0

- **`engines/telegram/telegramMessageId.ts`** — id de mensagem `<peerId>_<msgId>` (o id do Telegram é único só por chat; colidia na captura e no dedupe do chat); citação, reação e leitura extraem o msgId
- **`engines/telegram/whatsappToTelegramHtml.ts`** — texto de oferta (sintaxe WhatsApp) vira HTML do Telegram, protegendo links de afiliado; envio com `parseMode: 'html'`
- **`TelegramMessagingEngineAdapter.ts`** — `msgType` no enum do Baileys (a captura testava `IMAGE` e recebia `image`); mídia recebida baixada para o storage com a regra do WhatsApp (contato sempre, grupo com download automático); prévia de link nativa; menções ignoradas
- **`chat/domain/services/conversationChannel.ts`** — conversa grava `channel: 'telegram'` quando a sessão é Telegram (ingestão, nova conversa, grupo escolhido como destino)
- **`ProcessDueOfferDispatchesUseCase.ts`** — `TELEGRAM_FLOOD_WAIT` reagenda o envio (`notBefore` = agora + espera) em vez de falhar; espera ≥ 6 h falha
- **`offer.schema.ts`** — `groupJid` aceita ids de grupo do Telegram (`-…`, `-100…`)

#### Backend — Limites do plano por canal (`tenants`, `automation`, `campaigns`, `sessions`) — api 0.52.0

- **`tenants/domain/channelLimits.ts`** — regras puras: chave de limite por (tipo, engine), contagem/corte por canal, `requiresCrossSession` (só 2+ sessões do mesmo canal). Novas chaves `telegram_monitored_groups` e `telegram_broadcast_groups` (LITE 0/0, PRO 2/10, MAX 6/40); `monitored_groups`/`broadcast_groups` passam a ser do WhatsApp
- **`GroupMonitorConfigUseCases.ts`**, **`ProcessPendingCapturedOffersUseCase.ts`** — grupos monitorados e de disparo contados e cortados por canal (canal = engine da sessão dona); DTO com `channel`, `limits`/`usage` por canal (campos da raiz = WhatsApp, legado)
- **`OfferGeneratorConfigUseCases.ts`**, **`SendOfferUseCase.ts`**, **`offer.schema.ts`** — gerador limita sessões e grupos por canal; `GET /config` devolve `limits`/`usage` por canal
- **Migration `20261104120000_add_channel_limit_entitlement_presets`** — presets de sessões, grupos por canal, menção, IA e sessão cruzada nos três planos (até aqui ausentes em produção = ilimitado) + backfill para tenants com plano

#### Frontend — Assistentes de nova sessão redesenhados (`sessions`) — app 0.66.0

- **`sessionWizardStyle.ts`**, **`ChannelBridge.tsx`** — tokens por canal (cor da marca por modo, wash, foco, keyframes com `prefers-reduced-motion`) e a "ponte" celular ↔ canal (parada, aguardando, conectado)
- **`SessionWizardDialog.tsx`** — cabeçalho com logo do canal, "Passo n de N", stepper próprio, transição entre passos, rodapé fixo no celular; `actions` `null` omite o rodapé
- **`ChannelPickerDialog.tsx`**, **`SessionWizardFields.tsx`** — cartões de canal com barra de uso do plano e estado bloqueado acessível; prévia viva do cartão da sessão (com borrar)
- **`SessionConnectPanel.tsx`**, **`TelegramConnectPanel.tsx`**, **`SessionConnectedPanel.tsx`** — QR com cantoneiras, código de pareamento por casas, código/2FA do Telegram com mostrar senha e nota de segurança; Pronto com celebração (sem brilhos) e atalho para o Monitoramento no WhatsApp. Corrige o título do Pronto do Telegram (mostrava "WhatsApp conectado")
- **`strings.ts`** — textos revistos (subtítulos por passo, erros com próximo passo)

#### Frontend — Logos de marca dos canais — app 0.65.0

- **`components/brandIcons.tsx`** — `WhatsAppIcon`/`TelegramIcon` (Simple Icons, CC0) com assinatura `LucideIcon` para `AppIcon`; `brandColor(canal, modo)`. `CHANNEL_ICON` usa os logos; chip do canal na cor da marca. Regra em `docs/padrao-icones.md`

#### Backend — Sessões Telegram (`sessions`, `messaging`) — api 0.51.0

- **`engines/telegram/TelegramMessagingEngineAdapter.ts`** — segundo engine atrás de `IMessagingEngine`, conta de usuário via MTProto (lib `telegram`/GramJS). Login por telefone → código no app → senha 2FA, ou por QR (`tg://login?token=`); mensagens recebidas viram `MESSAGE_RECEIVED` (texto; mídia ainda sem download); envio de texto/mídia/reação/typing; grupos (`listParticipatingGroups`, resumo, convite, participantes). Sem número da plataforma e sem segundo número do usuário. Doc: `docs/sessoes-telegram.md`
- **`engines/telegram/TelegramAuthStatePersistence.ts`** — StringSession cifrada (`ISecretCipher`, AAD `tenantId:telegram:session`) em `SessionAuthKey` chave `session`, provider `telegram`
- **`MessagingEngineRouter.ts`** — única porta para o resto do sistema; despacha pela `Session.engine` (cache sessionId → engine). `MessagingEngineFactory.createRouter` monta Baileys sempre e Telegram só com `TELEGRAM_ENGINE_ENABLED` + `TELEGRAM_API_ID`/`TELEGRAM_API_HASH` + cifra
- **`IMessagingEngine`** — `requestLoginCode`/`submitLoginCode`/`submitLoginPassword` (`LoginStepResult`); Baileys responde `ENGINE_OPERATION_UNSUPPORTED`
- **`SessionLoginByCodeUseCases.ts`** / **`session.routes.ts`** — `POST /sessions/:id/telegram/send-code|sign-in|password`; `GET /sessions/limits` (usadas/limite por canal, `telegram.enabled`); `POST /sessions` aceita `engine: 'telegram'` (telefone internacional, `normalizeInternationalPhone`)
- **`SessionStatus`** — `AWAITING_CODE`, `AWAITING_PASSWORD` (migration `20261103120000_add_telegram_session_statuses`)
- **`entitlementKeys.ts`** / **`planPresets.ts`** — `telegram_sessions` 0 / 1 / 2 (Lite / Pro / Max)
- **`TelegramErrors.ts`** / **`MessagingErrors.ts`** — `TELEGRAM_PHONE_INVALID`, `TELEGRAM_CODE_INVALID`, `TELEGRAM_CODE_EXPIRED`, `TELEGRAM_PASSWORD_INVALID`, `TELEGRAM_FLOOD_WAIT` (429, `meta.seconds`), `TELEGRAM_LOGIN_NOT_PENDING`, `ENGINE_DISABLED` (503), `ENGINE_OPERATION_UNSUPPORTED` (422)

### Fixed

- **`TelegramMessagingEngineAdapter.sendMediaMessage`**, **`DispatchOutboundMediaUseCase.ts`** — mídia enviada pelo painel no Telegram ficava com o id provisório `tg-…` (eco descartado): citação e reação a ela quebravam. Agora grava o id real `<peer>_<msgId>` junto com o `SENT` (api 0.53.1)
- **`ProcessDueOfferDispatchesUseCase.ts`** — espera de `FLOOD_WAIT` usava o mesmo relógio da sessão offline (queda depois de flood derrubava envios na hora) e não tinha teto acumulado; agora relógios separados e 6 h de flood → `FAILED`
- **`whatsappToTelegramHtml.ts`** — URL colada em trecho de código vazava caractere de controle
- **`PrismaGroupMonitorRepository.tenantGroupJids`** — grupos de sessão apagada contavam na cota do canal

- **`TelegramMessagingEngineAdapter.listParticipatingGroups`**, **`mergeSessionGroups.ts`** — grupos do Telegram apareciam só com iniciais: a foto de grupo vinha apenas da conversa do chat (preenchida pela sincronização do WhatsApp). A listagem do Telegram agora traz `avatarUrl` (storage, por `photoId`, download em fila) e grava a foto nas conversas via `GROUP_AVATAR_UPDATED` (api 0.51.3)

- **`engines/telegram/TelegramMessagingEngineAdapter.ts`** — sessão Telegram ficava sem avatar em todo o painel (cards de sessão, seletor e resumo do Monitoramento, chips de grupos de disparo): `fetchProfilePicture` devolvia `null`. Agora baixa a foto da conta (ou de grupo/contato), salva no storage e cacheia 6 h, como o WhatsApp (api 0.51.2)

#### Monitoramento — intervalo entre envios a partir de 0 (api 0.51.1 · app 0.64.1)

- **`automation/domain/services/monitorSettings.ts`**, **`app/.../monitoring/utils/settingsDraft.ts`** — a faixa do intervalo começava em 1 min (60 s) e não permitia envio sem espera; piso agora é 0 (API e slider). Padrão 15–40 min mantido; fila já tratava gap 0 (`GREATEST(..., 0)`).

- **`PrismaSessionRepository.createWithinLimit`** — contava todas as sessões do tenant contra `whatsapp_sessions`; agora conta por engine (`SessionLimit.engine`), senão a 1ª sessão Telegram estouraria o limite do WhatsApp

### Changed

#### Backend — prisma/seed

- **`prisma/seed.ts`** — Lista `ADMINS` virou `TENANT_USERS` com campo `role`; o upsert de `UserTenant` passa a atualizar `role`. Adicionadas duas contas isoladas, cada uma com tenant próprio (`pedro-rodrigues`, `israel-daywis`) e dono ADMIN sem `isSuperAdmin`: `pedrorodrigues.silva5@gmail.com` e `eu.israeldaywis@gmail.com`. Flag `exclusive` remove vínculos com outros tenants (os dois estavam como `OPERATOR` no `acme-corp` em produção). Não têm acesso a Acme/Beta (isolamento por `tenantId`). Senha padrão do seed.

### Added

#### Backend — Provedores de IA (`assistants`)

- **`assistants/*`** — dois modos (IA da plataforma × chave do tenant) com invariante "nunca os dois desligados" (`platform_settings`); provedores da plataforma (`ai_platform_providers`) e chave do tenant (`tenant_ai_credentials`) cifrados com `ISecretCipher`; resolução por plano (`ai_rewrite_enabled`) e teto diário atômico (`ai_requests_per_day`, padrão 200); adapters Anthropic (`claude-haiku-5-5`) e OpenAI por `fetch`; log de uso sem conteúdo (`ai_usage_logs`); porta `IAiTextGenerator`
- **`ai.routes.ts`** — `/api/admin/ai` (super admin) e `/api/ai` (tenant). Doc: `docs/ia-provedores.md`
- **`aiProviderCatalog.ts`** — catálogo de provedores (Anthropic, OpenAI, Gemini, xAI, DeepSeek, Groq, Mistral, OpenRouter, endpoint próprio compatível com OpenAI): protocolo, URL base, modelo padrão, parâmetro de teto; `GET /api/ai/catalog` e `/api/admin/ai/catalog`. Migration `20261027090000_extend_ai_provider_kinds` (enum + `ai_platform_providers.baseUrl`)
- **`OpenAiCompatibleTextAdapter.ts`** — substitui `OpenAiTextAdapter`: Chat Completions em qualquer URL base; `max_completion_tokens` só na OpenAI, `max_tokens` nos demais; `fetch` sem seguir redirect
- **`customBaseUrl.ts`** / **`DnsAiBaseUrlGuard.ts`** — endpoint próprio (só super admin): https, porta padrão, sem IP/userinfo/host interno, ≤ 300; DNS público ao salvar e antes de cada chamada (rebinding). Tenant não pode usar `OPENAI_COMPATIBLE`

#### Frontend — Provedores de IA (`features/ai`)

- **`AiProviderDialog.tsx`** / **`TenantAiKeyForm.tsx`** — seletor montado pelo catálogo da API, modelo sugerido por tipo, campo "URL da API" no endpoint próprio, link de chave por provedor; erro de cifra detalhado só para super admin

#### Backend — Gerador de ofertas v2 (`campaigns`)

- **`OfferGeneratorConfigUseCases`** — `/config`: sessão, grupos (≤ `broadcast_groups`) e intervalo; substitui `/destinations`
- **`verifyAffiliateLink.ts`** — o link colado é o do usuário; bloqueia link de terceiro (Amazon `tag`, ML `matt_word`) e link sem afiliado
- **`HttpProductPageReader.ts`** / **`parseProductPage.ts`** — dados de ML/Amazon pela página (com sessão da extensão no ML), fallback manual
- **`OfferTextComposer`**, **`buildOfferTextPrompt.ts`**, **`RegenerateOfferTextUseCase`** — cupom, público-alvo com IA, gerar novamente, fallback para o modelo fixo
- **Marcar todos** — menções em texto e mídia (`mention_all_enabled`)

#### Backend — Sessão

- **`normalizeBrazilPhone.ts`**, **`RequestSessionPairingCodeUseCase`** — `declaredPhone`, `phoneMismatch` e pareamento por código (`POST /sessions/:id/pairing-code`, `requestPairingCode` na Baileys). Doc: `docs/sessoes-conexao.md`
- **Migration `20261026210000_add_session_phone_ai_providers_offer_config`**

#### Frontend

- **`features/sessions/`** — assistente "Nova sessão" em 4 passos com contagem regressiva do QR e conexão por código
- **`features/ai/`**, **`AdminAiPage`**, **`AiSettingsPage`** — IA da plataforma (super admin) e chave própria do cliente
- **`features/offers/`** — configuração guiada, link + cupom + público, prévia estilo WhatsApp, editar, gerar novamente, marcar todos e disparo

### Removed

- **`/campaigns/offers/destinations`**, geração de link de afiliado pelo sistema (`buildAffiliateUrl.ts`)

### Added

#### Backend — Gerador de ofertas (`campaigns`, M1-P)

- **`campaigns/domain/services/*`** — funções puras: marketplace por host com allowlist (`detectMarketplace`/`isSupportedProductUrl`), referência do produto, link de afiliado Amazon/ML, texto da oferta, agenda espaçada dos envios, início do dia em `America/Sao_Paulo`
- **`ShopeeAffiliateClient.ts`** — Affiliate Open API (assinatura SHA256), `productOfferV2` + `generateShortLink`, erros traduzidos sem vazar segredo
- **`HttpShortLinkExpander.ts`** / **`HttpOfferImageFetcher.ts`** — redirect manual revalidando cada salto (anti-SSRF); foto só de CDN permitida, ≤ 5 MB
- **`GenerateOfferUseCase`**, **`UpdateOfferUseCase`**, **`SendOfferUseCase`**, **`ProcessDueOfferDispatchesUseCase`**, destinos e uso — gerar, revisar, enviar espaçado e limite diário `offer_generations_per_day` (`PLAN_LIMIT_REACHED`, recontagem sob advisory lock)
- **`OfferDispatchWorker.ts`** — envio durável no banco (`SKIP LOCKED` + `claimToken`), atrás de `OFFER_DISPATCH_WORKER_ENABLED` (padrão `false`)
- **`offer.routes.ts`** — `/api/campaigns/offers` (gerar, editar, enviar, uso, destinos)
- **`SendStoredMediaMessageUseCase.ts`** (chat) — envia imagem já guardada no store; cada mensagem recebe a própria cópia
- **`ListConversationsUseCase`** — filtro opcional `isGroup`
- **`OfferErrors.ts`**, **`PlanErrors.ts`**, **`MediaNotFoundError`** — erros internos novos
- **Migration `20261026160000_create_offers_and_dispatches`** — tabelas `offers`, `offer_dispatches`, `offer_destinations`
- Doc: `docs/gerador-de-ofertas.md`

#### Frontend — Gerador de ofertas

- **`features/offers/`** + **`OfferGeneratorPage.tsx`** — colar link, prévia, edição (preço em BRL, foto por upload em partes, texto), destinos, confirmação e progresso por destino; rota `/offers` e item no menu

### Changed

- **`ResolveAffiliateCredentialUseCase.ts`** — decifra a sessão só para provider que usa sessão (ML); JSON inválido não vaza o texto decifrado na mensagem de erro

### Fixed

- **`detectMarketplace.ts`**, **`HttpShortLinkExpander.ts`**, **`GenerateOfferUseCase.ts`** — link curto `meli.la` do Mercado Livre era recusado como "não suportado": domínio fora da allowlist e o destino (`/social/<etiqueta>?matt_word=`) não traz o ID do produto. Agora expande, mantém o link colado como link de afiliado e marca atribuição verificada quando a etiqueta bate com a credencial
- **`DispatchOutboundMediaUseCase.test.ts`**, **`RetryOutboundMediaUseCase.test.ts`** — fakes adaptados ao `acquireLocalFile` do E1 (22 testes quebrados)

#### Backend — S3/R2 Media Storage (E1)

- **`IMediaFileStore.ts`** — contrato estendido com `saveBuffer`, `mediaExists`, `publicUrl` e `acquireLocalFile` (+ tipo `AcquiredMediaFile` com `release()` para limpeza de temporários)
- **`S3MediaFileStore.ts`** — implementação S3-compatível (Cloudflare R2) do `IMediaFileStore`: upload via `PutObjectCommand`, download sob demanda para arquivo temporário (`acquireLocalFile`), remoção e verificação de existência via `HeadObject`
- **`LocalMediaFileStore.ts`** — métodos novos do contrato implementados delegando ao legado `MediaStorage` (sem mudança de comportamento para `MEDIA_STORAGE_DRIVER=local`)
- **`mediaContainer.ts`** — swap point agora escolhe `S3MediaFileStore` ou `LocalMediaFileStore` conforme `env.S3_ENABLED`
- **`env.ts`** — variáveis `MEDIA_STORAGE_DRIVER`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`; derivada `S3_ENABLED`
- **`@aws-sdk/client-s3`**, **`@aws-sdk/s3-request-presigner`** — dependências adicionadas (v3.679.0)

#### Backend — Migração de consumidores para novo contrato de mídia

- **`BaileysMessagingEngineAdapter.ts`** — substituídas chamadas diretas a `saveMediaBuffer`/`mediaFileExists`/`mediaPublicUrl` (legado `MediaStorage`) por `mediaContainer.mediaFileStore.saveBuffer`/`mediaExists`/`publicUrl`; adapter agora funciona com disco ou S3 sem alteração
- **`DispatchOutboundMediaUseCase.ts`** — `resolveLocalPath` + `exists` substituídos por `acquireLocalFile` com `try/finally release()`, permitindo envio de mídia armazenada em S3 (download temporário transparente)
- **`RetryOutboundMediaUseCase.ts`** — verificação de existência migrada para `acquireLocalFile` + `release()` imediato

#### Frontend — CSP correto do painel versionado no Blueprint

- **`render.yaml`** — adiciona `Content-Security-Policy` em `/*` com `connect-src`/`media-src` em `api.copysync.app` (+ `wss:`) e `style-src 'unsafe-inline'` (MUI/Emotion); o CSP configurado à mão no dashboard apontava para domínios de outro projeto e bloqueava estilos inline, deixando login impossível e layout quebrado
- **`docs/app-bloqueio-indexacao.md`** — tabela explicando cada diretiva, registro do incidente e aviso para atualizar o header ao trocar domínio

#### Frontend — Painel invisível para buscadores (app.copysync.app)

- **`app/public/robots.txt`** — `Disallow: /` para todo `User-agent`; o painel é área privada e nenhum crawler deve rastreá-lo
- **`app/index.html`** — `<meta name="robots">` (+ `googlebot`, `bingbot`) com `noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate`; impede indexação mesmo se a URL for descoberta por link externo
- **`render.yaml`** — header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex` em `/*`, cobrindo também JS, CSS, imagens e manifest (a meta tag só vale para HTML); adiciona `X-Content-Type-Options: nosniff` e `Referrer-Policy`
- **`docs/app-bloqueio-indexacao.md`** — como as três camadas se complementam, por que `robots.txt` sozinho não basta e como verificar após deploy

#### Backend — Vitest

- **`vitest.config.mts`**, **`tsconfig.build.json`**, **`package.json`** — runner de testes na API, com testes co-locados (`Arquivo.test.ts` ao lado do código) e exclusão dos testes do build. Cobertura exigida por camada em `.specs/codebase/TESTING.md`: use cases, mappers e funções puras têm teste; repositórios Prisma e rotas Fastify seguem no smoke manual
- **`src/shared/utils/passwordPolicy.test.ts`** — primeiro teste, sobre código existente, garantindo que a política devolve todas as falhas de uma vez e lança `WeakPasswordError`

### Fixed

#### Backend — History sync do Baileys agora é realmente opt-in

- **`BaileysMessagingEngineAdapter.ts`** — adiciona guard clauses logo na entrada dos handlers de `messages.upsert` do tipo `append` e `messaging-history.set`; quando `BAILEYS_SYNC_FULL_HISTORY=false`, o fluxo retorna antes de chamar `mapMessagesToHistoryItems()` e antes de acionar `IngestHistorySyncUseCase`, impedindo que o reconnect dispare ingestão em lote de histórico no banco
- **`BaileysMessagingEngineAdapter.ts`** — mantém intacto o fluxo de mensagens em tempo real (`type === 'notify'`), então o corte atua apenas no histórico/gap sync; na prática, a API continua recebendo mensagens novas normalmente, mas deixa de abrir a sequência pesada de queries de contatos, conversas e mensagens históricas que estava pressionando o PostgreSQL da Render após reconectar sessões existentes

#### Backend — Deploy seguro sem reconexão automática de sessões WhatsApp

- **`api/src/shared/config/env.ts`** — adiciona `SESSION_BOOTSTRAP_ON_STARTUP` com default `false`, impedindo que a API reconecte sessões WhatsApp automaticamente a cada boot/deploy; isso evita que o startup dispare o Baileys, carregue blobs grandes de `session_auth_states` e gere novos `upsert`s enquanto o PostgreSQL ainda está instável ou enquanto `prisma migrate deploy` tenta validar o banco
- **`api/src/shared/config/env.ts`** — adiciona `SESSION_BOOTSTRAP_MAX_CONCURRENT` com default `1`, permitindo reativar o bootstrap de forma controlada sem reconectar várias sessões em paralelo
- **`api/src/app/server.ts`** — envolve o bootstrap em `if (env.SESSION_BOOTSTRAP_ON_STARTUP)`; quando desligado, a API sobe normalmente, registra os listeners e deixa as sessões desconectadas até reconexão manual pela API/UI, preservando disponibilidade HTTP e reduzindo pressão no banco durante deploy
- **`api/src/modules/sessions/application/services/SessionBootstrapService.ts`** — substitui o `Promise.allSettled` sobre todas as sessões por batches limitados por `maxConcurrent`; quando o bootstrap for ligado explicitamente, as reconexões passam a ocorrer de forma sequencial/controlada, evitando avalanche simultânea de conexão Baileys e persistência de auth state

#### Backend — Persistência do auth state do Baileys: eliminação de upserts desnecessários

- **`BaileysAuthStatePersistence.ts`** — adicionada `areSerializedValuesEqual(left, right)` que compara `JSON.stringify` de dois valores serializados; usada internamente para detectar se um valor realmente mudou antes de marcar o estado como sujo, eliminando gravações em banco provocadas por chamadas repetidas do Baileys com os mesmos dados
- **`BaileysAuthStatePersistence.ts`** — nova função `setStateValue(key, value)` que serializa o novo valor com `BufferJSON.replacer`, compara com o que já está no `stateMap` e só grava se houver diferença; retorna `true` apenas quando a mudança foi efetiva, permitindo que `saveCreds` e `keys.set` decidam de forma confiável se há algo a persistir
- **`BaileysAuthStatePersistence.ts`** — nova função `deleteStateValue(key)` que verifica com `hasOwnProperty` se a key existe antes de deletar; retorna `true` somente quando a remoção ocorreu de fato, evitando que `keys.set` marque dirty em tentativas de deletar keys inexistentes
- **`BaileysAuthStatePersistence.ts`** — nova função `markStateDirty()` que centraliza a atribuição `hasPendingPersist = true`; substitui o flag `dirtyAfterPersistStarted` com nome mais claro e semântica explícita de "há mudanças aguardando a próxima janela de persistência"
- **`BaileysAuthStatePersistence.ts`** — `persistStateWithRetry` passou a receber `statePayload: Record<string, unknown>` em vez de capturar `stateMap` pela closure; a chamada em `flushState` faz `{ ...stateMap }` antes de entrar no loop, garantindo que o snapshot gravado no banco corresponde ao estado no momento em que o flush começou — mudanças que chegam durante o `upsert` assíncrono não são gravadas parcialmente nem perdidas
- **`BaileysAuthStatePersistence.ts`** — `flushState` usa o snapshot explícito e mantém o loop `do … while (hasPendingPersist)` para repetir automaticamente se novas mudanças chegaram enquanto a gravação anterior ainda estava em andamento; a remoção do bloco `if (persistInFlight) { dirtyAfterPersistStarted = true; return }` anterior evita que uma segunda entrada em `flushState` ignore silenciosamente mudanças já marcadas
- **`BaileysAuthStatePersistence.ts`** — novo helper `scheduleDirtyStatePersist()` que combina `markStateDirty()` e `schedulePersistState()` em uma única chamada; simplifica `saveCreds` e `keys.set` que antes chamavam `schedulePersistState()` diretamente sem garantir que `hasPendingPersist` estava setado
- **`BaileysAuthStatePersistence.ts`** — `saveCreds` agora chama `setStateValue(CREDS_KEY, creds)` e agenda persistência somente se o valor retornado for `true`; elimina flushes causados pelo Baileys ao chamar o callback `creds.update` com as mesmas credenciais já persistidas (comportamento comum durante heartbeat e reconfirmação de sessão)
- **`BaileysAuthStatePersistence.ts`** — `keys.set` substitui o `dirty = true` incondicional por `dirty = setStateValue(key, value) || dirty` e `dirty = deleteStateValue(key) || dirty`; a persistência só é agendada quando pelo menos uma key teve mudança efetiva, eliminando upserts disparados por chamadas `keys.set` com dados idênticos aos já armazenados (frequentes durante descriptografia e sincronização de mensagens históricas)

### Changed

#### Backend — Simplificação do BaileysMessagingEngineAdapter: remoção de grupos, mídia, avatares e reply

- **`BaileysMessagingEngineAdapter.ts`** — refactor profundo que reverte o adapter a um estado estável focado exclusivamente em mensagens individuais (`@s.whatsapp.net`):
  - **Mensagens de grupo removidas**: `@g.us` agora é filtrado junto com `@broadcast` em `messages.upsert`; toda lógica de `isGroup`, `groupJid`, `groupName`, `participant` (incluindo resolução de LID de participante via `signalRepository.lidMapping.getPNForLID`) e `participantName` foi removida — os campos correspondentes deixaram de ser emitidos no evento `MESSAGE_RECEIVED`
  - **Download automático de mídia removido**: removidos imports de `downloadMediaMessage`, `saveMediaBuffer`, `mediaPublicUrl` e `mediaFileExists`; removido o cache in-memory `autoDownloadCache` e a dependência de `IChatConversationRepository`; o campo `mediaUrl` não é mais emitido no evento `MESSAGE_RECEIVED`
  - **Reply/quoted no envio removido**: `sendTextMessage` simplificado — a construção de `WAMessage` com proto por tipo (`imageMessage`, `videoMessage`, `audioMessage`, `documentMessage`, `conversation`) e o terceiro argumento `{ quoted }` do `socket.sendMessage()` foram removidos; envio é agora `socket.sendMessage(jid, { text: input.body })` puro
  - **Fetch de avatar em background removido**: chamadas `fetchAndSaveContactAvatar` eliminadas tanto no handler `messages.upsert` (para contatos individuais e grupos) quanto no handler `contacts.upsert`; o `contacts.upsert` agora chama `chatContactRepo.upsert({ tenantId, phone, name })` direto, sem await de avatar
  - **`mapMessagesToHistoryItems` simplificado**: método alterado de `async` para síncrono; parâmetros `socket` e `sessionId` removidos; grupos e broadcasts são filtrados; callback de `messages.upsert` e `messaging-history.set` passam de `async () =>` para `() =>`
  - **Imports removidos**: `downloadMediaMessage`, `WAMessage`, `IChatConversationRepository`, `saveMediaBuffer`, `mediaPublicUrl`, `mediaFileExists`

### Added

#### Backend — Resolução de LID → WID (phone real) em mensagens de grupo

- **`BaileysMessagingEngineAdapter.ts`** — ao extrair o `participant` de uma mensagem de grupo, detecta se o JID retornado termina em `@lid` (Linked Identity do WhatsApp); quando há LID, chama `socket.signalRepository.lidMapping.getPNForLID(lid)` para resolver o número de telefone real (`@s.whatsapp.net` → dígitos puros); fallback seguro para o LID bruto caso a resolução falhe. Isso garante que `fromParticipant` sempre carregue o WID/phone real exibido na sidebar de conversas, não um identificador interno do WhatsApp.

#### Frontend — Menu de contexto nas mensagens de grupo

- **`MessageBubble.tsx`** — ao passar o mouse sobre qualquer balão de mensagem aparece um botão `⌄` no canto superior direito (gradiente de fundo igual à cor do bubble, animação de opacidade); clicar abre um `<Menu>` MUI com as opções:
  - **Responder** — ativa o bloco de reply (mesmo comportamento do botão lateral já existente)
  - **Copiar** — copia o texto da mensagem para o clipboard via `navigator.clipboard`
  - **Conversar com [nome]** — visível apenas em mensagens de grupo recebidas; chama `onParticipantClick(phone, name)` para navegar à conversa direta com o participante

#### Frontend — Nome do participante clicável nos grupos

- **`MessageBubble.tsx`** — linha do nome/telefone do remetente em mensagens de grupo ganhou cursor pointer e underline no hover quando o handler `onParticipantClick` estiver disponível; clicar abre a conversa direta com aquele número; nova prop `onParticipantClick?: (phone: string, name: string) => void`

#### Frontend — Cadeia de propagação de `onParticipantClick`

- **`MessageList.tsx`** — nova prop `onParticipantClick?: (phone: string, name: string) => void` repassada para cada `<MessageBubble>`
- **`ChatWindow.tsx`** — nova prop `onParticipantClick` declarada e repassada para `<MessageList>`
- **`ChatPage.tsx`** — `handleParticipantClick` criado: busca em `conversations` a primeira conversa individual (`isGroup = false`) cujo `contact.phone === phone` e a seleciona via `handleSelectConversation`; caso não exista conversa direta com o contato, a ação é silenciosa

---

## [0.11.0] — 2026-03-21 — Chat V7: reply entregue no WhatsApp, bloco citado persistente e regras de processo no AGENTS.md

### Fixed

#### Backend — Reply nunca chegava ao destinatário no WhatsApp

- **`IMessagingEngine.ts`** — `SendTextMessageInput` ganhou campo `quotedMessage?: QuotedMessageRef | null`; novo tipo `QuotedMessageRef` com `externalId`, `remoteJid`, `fromMe`, `body` e `type` (tipo da mensagem citada, necessário para montar o proto correto)
- **`SendMessageUseCase.ts`** — busca a mensagem citada no repositório **antes** de chamar a engine (em vez de depois); passa `QuotedMessageRef` completo para `engine.sendTextMessage()` incluindo `externalMessageId`, `direction`, `type` e `content`; elimina o segundo `findById` redundante que existia apenas para montar o DTO de retorno
- **`BaileysMessagingEngineAdapter.ts`** — `sendTextMessage` agora constrói um `WAMessage` mínimo e passa como terceiro argumento (`{ quoted }`) ao `socket.sendMessage()`; proto `IMessage` montado por tipo para evitar crash: `image → imageMessage`, `video → videoMessage`, `audio → audioMessage`, `document → documentMessage`, `text/outros → conversation` com fallback `' '` para evitar que proto3 descarte string vazia (o que causava `TypeError: cannot read property of undefined` no `getContentType()` do Baileys)

#### Frontend — Bloco de mensagem citada sumia ~1s após o envio

- **`ChatPage.tsx`** — no `.then()` do `chatService.sendMessage()`, após substituir o otimístico pela mensagem real, aplica `resolveQuotedMessages` ao array completo para repopular `quotedMessage` a partir das mensagens já em memória; mesma correção aplicada ao handler WS `chat.message.created` (mensagens recebidas com `quotedMessageId` também são resolvidas)
- **`chat.api.types.ts`** — `ChatMessageApiDto` ganhou campo opcional `quotedMessage?: { id, type, content, mediaUrl, direction, isDeleted } | null`; `apiMessageToFrontend()` mapeia `dto.quotedMessage` para `QuotedMessagePreview` quando presente, eliminando dependência exclusiva do `resolveQuotedMessages` client-side
- **`ListMessagesUseCase.ts`** — novo tipo exportado `QuotedMessageSummary`; `ChatMessageDto` ganhou campo opcional `quotedMessage?: QuotedMessageSummary | null`
- **`ChatPresenter.ts`** — `presentMessage()` serializa `quotedMessage: dto.quotedMessage ?? null` na resposta HTTP
- **`SendMessageUseCase.ts`** — DTO de retorno inclui `quotedMessage` já resolvido (usando a entidade buscada antes do envio), sem custo de consulta adicional

### Changed

#### Docs — AGENTS.md: regras de processo e versionamento

- **`AGENTS.md`** — adicionadas seções 31–36 adaptadas ao monorepo WaioPrime: fluxo Git obrigatório (branches, workflow de feature/release/hotfix), SemVer com portadores de versão em `api/package.json` + `app/package.json` + `api/CHANGELOG.md` + TAG Git, template de documentação de feature no CHANGELOG, template de seção de release, padrão de commits com escopos (`auth`, `sessions`, `messaging`, `chat`, etc.), template de PR e lista de proibições absolutas de processo

---

## [0.10.0] — 2026-03-12 — Chat V6: envio real via WhatsApp, funcionalidade Responder e player nativo de mídia

### Fixed

#### Backend — Envio de mensagem nunca chegava ao WhatsApp

- **`SendMessageUseCase`** — corrigida falha crítica: o use case salvava a mensagem no banco mas **nunca chamava a engine** para enviar via WhatsApp. Adicionadas dependências `IChatContactRepository` e `IMessagingEngine | null`; agora o fluxo é: busca conversa → busca contato → chama `engine.sendTextMessage()` → salva no banco com o `externalMessageId` retornado pelo Baileys. Se a engine estiver indisponível (sessão desconectada), loga warning e salva sem envio real (sem quebrar o sistema)
- **`chat.routes.ts`** — `SendMessageUseCase` passou a ser instanciado **por-request** (igual ao `MarkConversationAsReadUseCase`), recebendo `contactRepo` e `getActiveEngine()` atualizados no momento do envio

### Added

#### Backend — Suporte a `quotedMessageId` no envio

- **`sendMessageBodySchema`** — campo opcional `quotedMessageId: string` adicionado ao schema de validação do Fastify
- **`SendMessageInput`** — aceita `quotedMessageId?: string | null`
- **`SendMessageUseCase`** — persiste `quotedMessageId` junto com a mensagem criada

#### Frontend — Funcionalidade Responder (reply)

- **`MessageBubble.tsx`** — hover sobre qualquer balão exibe botão `ReplyIcon` lateral (à esquerda para mensagens enviadas, à direita para recebidas); animação de opacidade `0 → 1` no hover; `onReply?: (message: ChatMessage) => void` como prop opcional
- **`MessageList.tsx`** — nova prop `onReply?: (message: ChatMessage) => void` repassada para cada `<MessageBubble>`
- **`MessageComposer.tsx`** — novas props `replyTo?: QuotedMessagePreview | null` e `onCancelReply?: () => void`; exibe banner acima do input com borda colorida lateral (`primary.main`), ícone e label do tipo da mensagem citada (Imagem, Áudio, Vídeo, Documento), texto truncado, botão `CloseIcon` para cancelar
- **`ChatWindow.tsx`** — gerencia estado `replyTo: ChatMessage | null`; `useEffect` limpa o reply ao trocar de conversa; `handleReply` e `handleCancelReply` encadeados para `MessageList` e `MessageComposer`; `handleSend` inclui `quotedMessageId` e limpa o reply após envio; constrói `QuotedMessagePreview` para passar ao composer; assinatura `onSendMessage` atualizada para `(text: string, quotedMessageId?: string | null) => void`
- **`chat.service.ts`** — `sendMessage()` aceita terceiro argumento `quotedMessageId?: string | null` e o inclui no body quando presente
- **`ChatPage.tsx`** — `handleSendMessage` inclui `quotedMessageId`; constrói `quotedMessage` otimista a partir do estado local de mensagens para exibição imediata; `resolveQuotedMessages()` popula `quotedMessage` em todos os itens ao carregar mensagens da API (lookup por `quotedMessageId` dentro do batch)

#### Frontend — Player nativo de áudio

- **`AudioMessage.tsx`** — substituído player customizado (MUI `Slider` + `IconButton`) por `<audio controls>` nativo; o browser fornece play/pause, barra de progresso, volume e menu ⋮ com "Baixar", "Velocidade da reprodução" e "PiP" sem código adicional; `minWidth: 280`, sem altura fixa para não cortar controles

---

## [0.9.0] — 2026-03-12 — Chat V5: tipos de mensagem, metadados, renders dedicados e paginação reversa

### Added

#### Backend — Novos tipos de mensagem

- **`ChatMessageType` (enum)** — adicionados `VIDEO`, `LOCATION`, `VCARD`, `CALL_LOG`; enum completo: `TEXT | IMAGE | AUDIO | DOCUMENT | VIDEO | STICKER | LOCATION | VCARD | CALL_LOG | EVENT`
- **`ChatMessage` (entidade de domínio)** — adicionados campos: `fileName?: string`, `durationSeconds?: number`, `isDeleted?: boolean`, `quotedMessageId?: string`
- **`IChatMessageRepository`** — `ChatMessageCreateData` extendido com os quatro novos campos
- **`PrismaChatMessageMapper`** — `toDomain()` mapeia os quatro novos campos do modelo Prisma para a entidade
- **`PrismaChatMessageRepository`** — `create()` persiste os quatro novos campos

#### Backend — Migração Prisma `20260312110628_add_message_types_and_fields`

- **`schema.prisma`** — `ChatMessageType` enum expandido; `ChatMessage` model com `fileName String?`, `durationSeconds Int?`, `isDeleted Boolean @default(false)`, `quotedMessageId String?`; relação auto-referencial `quotedMessage / quotedBy` para replies

#### Backend — Use cases atualizados

- **`ListMessagesUseCase`** — `ChatMessageDto` inclui `fileName`, `durationSeconds`, `isDeleted`, `quotedMessageId`
- **`SendMessageUseCase`** — retorno agora inclui todos os campos do `ChatMessageDto`
- **`IngestIncomingMessageUseCase`** — input aceita `msgType?`, `mediaUrl?`, `mimeType?`, `fileName?`, `durationSeconds?`, `isDeleted?`, `quotedMessageId?`, `body: string | null`; tipo persistido via `input.msgType ?? TEXT`; função auxiliar `buildPreview()` com labels emoji por tipo
- **`IngestHistorySyncUseCase`** — `HistoryMessageItem` aceita todos os novos campos; `processChunk` usa `item.msgType ?? TEXT`; função auxiliar `buildHistoryPreview()`

#### Backend — Adapter Baileys: extração completa de mensagens

- **`BaileysMessagingEngineAdapter`** — nova função `extractBaileysMessage(m)` que detecta e extrai dados estruturados para todos os tipos: `TEXT` (conversation, extendedTextMessage), `IMAGE`, `VIDEO`, `AUDIO`, `DOCUMENT`, `STICKER`, `LOCATION` (lat/lng → string `"lat,lng"`), `VCARD` (contactMessage, contactsArrayMessage), `CALL_LOG` (call); extrai `mimeType`, `fileName`, `durationSeconds`, `isDeleted` (via protocolMessage.type===0), `quotedMessageId` (via contextInfo.stanzaId); retorna `null` para reactionMessage, pollCreationMessage e protocolMessages não-deleção (não ingere)
- Handlers `messages.upsert` e `mapMessagesToHistoryItems` migrados para usar `extractBaileysMessage()` em vez de extração manual de texto

#### Backend — Eventos e apresentação

- **`InternalMessagingEvent`** — `MESSAGE_RECEIVED` contém `body: string | null`, `msgType?`, `mediaUrl?`, `mimeType?`, `fileName?`, `durationSeconds?`, `isDeleted?`, `quotedMessageId?`
- **`ChatPresenter`** — `presentMessage()` serializa `fileName`, `durationSeconds`, `isDeleted`, `quotedMessageId`
- **`ChatWebSocketPublisher`** — tipo `chat.message.created` inclui os quatro novos campos
- **`ChatIncomingMessageListener`** — passa todos os novos campos do payload para o use case e para o publish WS

#### Frontend — Tipos atualizados

- **`features/chat/types.ts`** — `MessageType` expandido com `'video' | 'location' | 'vcard' | 'call_log'`; nova interface `QuotedMessagePreview`; `ChatMessage.body` agora `string | null`; `ChatMessage` com `mimeType?`, `isDeleted?`, `quotedMessageId?`, `quotedMessage?`
- **`chat.api.types.ts`** — `ApiMessageType` expandido; `ChatMessageApiDto` com `fileName`, `durationSeconds`, `isDeleted`, `quotedMessageId`; `apiMessageToFrontend()` mapeia todos os novos campos

#### Frontend — Componentes de renderização dedicados

Criado diretório `app/src/features/chat/components/messages/` com 10 componentes:

- **`ImageMessage.tsx`** — `<img>` com lightbox modal ao clicar, fallback `BrokenImageOutlined`
- **`AudioMessage.tsx`** — `<audio controls>`, detecção de PTT (ogg/opus), display de duração, fallback
- **`DocumentMessage.tsx`** — card de arquivo com ícone, label de extensão, botão de download
- **`StickerMessage.tsx`** — `<img>` para sticker, fallback `EmojiEmotionsOutlined`
- **`VideoMessage.tsx`** — `<video controls>`, display de duração, fallback de erro
- **`LocationMessage.tsx`** — card com pin vermelho, parse lat/lng, link para Google Maps
- **`VCardMessage.tsx`** — card de contato, parse de vCard (FN/TEL), ícone verde
- **`CallLogMessage.tsx`** — pill centralizado (como eventos do sistema), detecção de chamada perdida/atendida
- **`DeletedMessage.tsx`** — "Mensagem apagada" em itálico com ícone `Block`
- **`QuotedMessage.tsx`** — bloco de reply com borda colorida lateral, ícones por tipo, texto truncado

#### Frontend — `MessageBubble.tsx` reescrito

- Substituído `MediaPlaceholder` genérico pelos 10 renderers especializados
- `call_log` renderiza como pill centralizado (fora da bolha)
- `event` renderiza como pill de sistema centralizado
- `isDeleted` → `DeletedMessage`
- Citação/reply → `QuotedMessage` no topo da bolha antes do conteúdo
- Switch completo por `message.type` para cada renderer dedicado

#### Frontend — Paginação reversa (scroll infinito para cima)

- **`MessageList.tsx`** — novas props: `hasMore`, `isLoadingMore`, `onLoadMore`, `scrollToBottom`; `onScroll` detecta quando `scrollTop < 80px` e dispara `onLoadMore`; `prevScrollHeight` ref preserva posição do scroll após prepend de mensagens antigas; spinner `CircularProgress` no topo durante carregamento; scroll ao fundo apenas no load inicial e quando `scrollToBottom` muda (não em todo re-render)
- **`ChatWindow.tsx`** — aceita e repassa `hasMore`, `isLoadingMore`, `onLoadMore`, `scrollToBottom` para `MessageList`
- **`ChatPage.tsx`** — `PAGE_SIZE = 40`; estados `hasMore`, `isLoadingMore`, `oldestTimestamp` por conversa; `handleSelectConversation` carrega primeiro lote com `limit: PAGE_SIZE` e inicializa cursores; `handleLoadMore` carrega lote anterior com `before: oldestTimestamp[id]` e prepende ao array; trigger `scrollToBottom` (toggle boolean) a cada nova mensagem WS

### Fixed

#### Backend — Filtragem de JIDs LID (Linked Identity)

- **`BaileysMessagingEngineAdapter`** — adicionado filtro `@lid` em todos os handlers (`messages.upsert`, `mapMessagesToHistoryItems`, `contacts.upsert`, `presence.update`); JIDs LID do WhatsApp eram processados como telefones reais, criando contatos e conversas duplicadas com números inválidos

#### Backend — Correção de pushName em mensagens fromMe

- **`IngestIncomingMessageUseCase`** — nome do contato agora só é extraído de `fromName` (pushName) quando `fromMe === false`; evita que o nome do próprio usuário sobrescreva o nome do contato
- **`IngestHistorySyncUseCase`** — mesma correção aplicada ao ingestion de histórico

#### Backend — Proteção contra nomes numéricos em contacts.upsert

- **`PrismaChatContactRepository`** — `findOrCreate` agora promove nomes numéricos para nomes reais quando disponíveis
- **`BaileysMessagingEngineAdapter`** — handler `contacts.upsert` ignora contatos sem nome real ou com nome puramente numérico, evitando sobrescrever nomes já válidos

#### Frontend — WebSocket em dev environment

- **`useChatWebSocket.ts`** — URL do WebSocket agora usa mesma estratégia do apiClient (`VITE_API_URL` com fallback para `http://localhost:3000/api`); compatível com proxy Vite e StrictMode do React

---

## [0.8.0] — 2026-03-10 — Chat V4: presence/typing sync e refinamento de inbox

### Added

#### Backend — Presence/typing sync

- **`InternalMessagingEvent`** — novo tipo `PRESENCE_UPDATED` com `phone` e `presence` (`composing` | `recording` | `available` | `unavailable` | `paused`)
- **`BaileysMessagingEngineAdapter`** — handler `presence.update` do Baileys: extrai `lastKnownPresence` do participante, filtra grupos/broadcasts, emite evento interno `PRESENCE_UPDATED`
- **`IMessagingEngine`** — novo método `presenceSubscribe(sessionId, phone): Promise<void>` para assinar atualizações de presença de um contato
- **`BaileysMessagingEngineAdapter.presenceSubscribe()`** — chama `socket.presenceSubscribe(jid)` no Baileys
- **`ChatPresenceListener.ts`** (novo) — ouve `PRESENCE_UPDATED` no event bus interno e publica `chat.presence.updated` via WebSocket; efêmero, sem persistência
- **`chat.routes.ts`** — `POST /conversations/:id/presence` — recebe ID de conversa, resolve contato, chama `engine.presenceSubscribe()`; retorna `{ subscribed: true/false }`
- **`ChatWebSocketPublisher`** — novo tipo de evento `chat.presence.updated` com `{ tenantId, phone, presence }`
- **`server.ts`** — `registerChatPresenceListener()` registrado no startup

#### Frontend — Presence/typing em tempo real

- **`useChatWebSocket.ts`** — novo tipo `WsPresenceUpdatedData` e evento `chat.presence.updated` no union `ChatWsPayload`
- **`chat.service.ts`** — `subscribePresence(conversationId)` → `POST /chat/conversations/:id/presence`
- **`ChatPage.tsx`** — estado `presenceMap` (phone → presence); handler WS `chat.presence.updated`; chama `subscribePresence()` ao selecionar conversa
- **`ChatWindow.tsx`** — aceita e repassa prop `presence?: string`
- **`ChatHeader.tsx`** — exibe indicador de presença abaixo do nome: "online" (verde), "digitando…" (verde/itálico), "gravando áudio…" (vermelho/itálico)

#### Frontend — Refinamento de inbox

- **`ConversationListItem.tsx`** — aceita prop `presence`; quando contato está digitando ou gravando, substitui preview de última mensagem por indicador colorido ("digitando…" ou "gravando áudio…")
- **`ConversationSidebar.tsx`** — repassa `presenceMap` para cada `ConversationListItem`

- **`BaileysMessagingEngineAdapter`** — adicionado filtro `@lid` em todos os handlers (`messages.upsert`, `mapMessagesToHistoryItems`, `contacts.upsert`, `presence.update`); JIDs LID do WhatsApp eram processados como telefones reais, criando contatos e conversas duplicadas com números inválidos

#### Backend — Correção de pushName em mensagens fromMe

- **`IngestIncomingMessageUseCase`** — nome do contato agora só é extraído de `fromName` (pushName) quando `fromMe === false`; evita que o nome do próprio usuário sobrescreva o nome do contato
- **`IngestHistorySyncUseCase`** — mesma correção aplicada ao ingestion de histórico

#### Backend — Proteção contra nomes numéricos em contacts.upsert

- **`PrismaChatContactRepository`** — `findOrCreate` agora promove nomes numéricos para nomes reais quando disponíveis
- **`BaileysMessagingEngineAdapter`** — handler `contacts.upsert` ignora contatos sem nome real ou com nome puramente numérico, evitando sobrescrever nomes já válidos

#### Frontend — WebSocket em dev environment

- **`useChatWebSocket.ts`** — URL do WebSocket agora usa mesma estratégia do apiClient (`VITE_API_URL` com fallback para `http://localhost:3000/api`); compatível com proxy Vite e StrictMode do React

---

## [0.8.0] — 2026-03-10 — Chat V4: presence/typing sync e refinamento de inbox

### Added

#### Backend — Presence/typing sync

- **`InternalMessagingEvent`** — novo tipo `PRESENCE_UPDATED` com `phone` e `presence` (`composing` | `recording` | `available` | `unavailable` | `paused`)
- **`BaileysMessagingEngineAdapter`** — handler `presence.update` do Baileys: extrai `lastKnownPresence` do participante, filtra grupos/broadcasts, emite evento interno `PRESENCE_UPDATED`
- **`IMessagingEngine`** — novo método `presenceSubscribe(sessionId, phone): Promise<void>` para assinar atualizações de presença de um contato
- **`BaileysMessagingEngineAdapter.presenceSubscribe()`** — chama `socket.presenceSubscribe(jid)` no Baileys
- **`ChatPresenceListener.ts`** (novo) — ouve `PRESENCE_UPDATED` no event bus interno e publica `chat.presence.updated` via WebSocket; efêmero, sem persistência
- **`chat.routes.ts`** — `POST /conversations/:id/presence` — recebe ID de conversa, resolve contato, chama `engine.presenceSubscribe()`; retorna `{ subscribed: true/false }`
- **`ChatWebSocketPublisher`** — novo tipo de evento `chat.presence.updated` com `{ tenantId, phone, presence }`
- **`server.ts`** — `registerChatPresenceListener()` registrado no startup

#### Frontend — Presence/typing em tempo real

- **`useChatWebSocket.ts`** — novo tipo `WsPresenceUpdatedData` e evento `chat.presence.updated` no union `ChatWsPayload`
- **`chat.service.ts`** — `subscribePresence(conversationId)` → `POST /chat/conversations/:id/presence`
- **`ChatPage.tsx`** — estado `presenceMap` (phone → presence); handler WS `chat.presence.updated`; chama `subscribePresence()` ao selecionar conversa
- **`ChatWindow.tsx`** — aceita e repassa prop `presence?: string`
- **`ChatHeader.tsx`** — exibe indicador de presença abaixo do nome: "online" (verde), "digitando…" (verde/itálico), "gravando áudio…" (vermelho/itálico)

#### Frontend — Refinamento de inbox

- **`ConversationListItem.tsx`** — aceita prop `presence`; quando contato está digitando ou gravando, substitui preview de última mensagem por indicador colorido ("digitando…" ou "gravando áudio…")
- **`ConversationSidebar.tsx`** — repassa `presenceMap` para cada `ConversationListItem`
- **`ConversationDetailsPanel.tsx`** — seção "Conversa" agora exibe "Última atividade" e "Não lidas" (quando > 0)

---

## [0.7.0] — 2026-03-10 — History sync, read receipts, delivery status e fromMe

### Added

#### Backend — History sync (messaging-history.set + append)

- **`IngestHistorySyncUseCase.ts`** (novo) — recebe batch de mensagens históricas do Baileys; deduplicação por `externalMessageId`; cria contato + conversa automaticamente; persiste mensagens com timestamp original
- **`BaileysMessagingEngineAdapter`** — handlers `messaging-history.set` e `messages.upsert` type `append` delegam ao `IngestHistorySyncUseCase` via `setImmediate` (não-bloqueante)
- **`mapMessagesToHistoryItems()`** — método privado no adapter que extrai `HistoryMessageItem[]` de mensagens brutas do Baileys, filtrando grupos, broadcasts e mensagens sem conteúdo

#### Backend — Suporte a `fromMe` (mensagens enviadas pelo telefone)

- **`InternalMessagingEvent.MESSAGE_RECEIVED`** — adicionado campo `fromMe?: boolean`
- **`IngestIncomingMessageUseCase`** — recebe `fromMe`; define `direction = OUTBOUND` quando `true`; não incrementa `unreadCount` para mensagens outbound
- **`BaileysMessagingEngineAdapter`** — `messages.upsert` handler não mais pula mensagens `fromMe`; repassa o campo no evento interno

#### Backend — Read receipts (double blue tick)

- **`IMessagingEngine`** — novo método `markMessagesRead(input: MarkMessagesReadInput): Promise<void>`
- **`BaileysMessagingEngineAdapter.markMessagesRead()`** — chama `socket.readMessages()` com keys `fromMe: false`; usa `normalizeJid()` para evitar sufixo `@s.whatsapp.net` duplicado
- **`MarkConversationAsReadUseCase.ts`** (novo) — reseta `unreadCount` no DB + envia receipt da última mensagem INBOUND via engine; recebe engine como nullable (se sessão offline, só reseta DB)
- **`chat.routes.ts`** — `POST /conversations/:id/read` chama o use case e publica `chat.unread.updated` via WS
- **`chat.service.ts` (frontend)** — `markAsRead(conversationId)` → `POST /conversations/:id/read`
- **`ChatPage.tsx`** — `handleSelectConversation` chama `markAsRead` fire-and-forget ao selecionar conversa

#### Backend — Delivery / read status em tempo real (✓✓ ticks)

- **`BaileysMessagingEngineAdapter`** — novo handler `messages.update`: detecta acks de mensagens enviadas (`key.fromMe === true`); status 3 → `MESSAGE_DELIVERED`, status 4/5 → `MESSAGE_READ`
- **`IChatMessageRepository`** — novo método `updateStatusByExternalId(externalId, tenantId, status)`
- **`PrismaChatMessageRepository`** — implementação: busca por `externalMessageId` + atualiza `status`
- **`ChatMessageStatusListener.ts`** (novo) — ouve `MESSAGE_DELIVERED` e `MESSAGE_READ` no event bus; atualiza status no DB; publica `chat.message.status.updated` via WebSocket
- **`ChatWebSocketPublisher`** — novo tipo de evento `chat.message.status.updated` com `{ conversationId, messageId, status }`
- **`server.ts`** — `registerChatMessageStatusListener(chatMessageRepo)` no startup

#### Backend — Engine singleton compartilhado

- **`activeEngine.ts`** (novo) — `setActiveEngine()` / `getActiveEngine()` para compartilhar a instância entre módulos sem acoplamento direto
- **`session.routes.ts`** — chama `setActiveEngine()` após criação da engine

#### Frontend — Status de mensagens em tempo real

- **`useChatWebSocket.ts`** — novo tipo `WsMessageStatusUpdatedData` e evento `chat.message.status.updated` no union `ChatWsPayload`
- **`ChatPage.tsx`** — handler `chat.message.status.updated`: localiza a mensagem pelo `messageId` no estado e atualiza `status` → `MessageBubble` renderiza o tick correto (✓ sent → ✓✓ delivered → ✓✓ azul read)

### Fixed

- **`BaileysMessagingEngineAdapter`** — `messaging-history.set` handler corrigido: antes fazia `histMsgs.map(h => h.message)` que stripava a `key` e descartava tudo; agora passa `histMsgs` direto
- **`BaileysMessagingEngineAdapter`** — `messages.upsert` não mais ignora mensagens `fromMe` (antes tinha `if (msg.key.fromMe) continue`)
- **`markMessagesRead`** — corrigido risco de JID duplicado (`@s.whatsapp.net@s.whatsapp.net`) usando `normalizeJid()` em vez de concatenação direta
- **`vite.config.ts`** — adicionado `ws: true` no proxy `/api` para que conexões WebSocket passem pelo Vite em dev

### Changed

- `IngestIncomingMessageUseCase` — aceita `fromMe` no input; lógica de direction e unread condicional
- `InternalMessagingEvent` — adicionados tipos `MESSAGE_READ` e campo `fromMe` em `MESSAGE_RECEIVED`
- `MessagingEngineFactory` — aceita `chatContactRepo` e `ingestHistorySyncUseCase` como dependências para injeção no adapter

---

## [0.6.0] — 2026-03-10 — Chat V3: WebSocket em tempo real + deduplicação de mensagens

### Added

#### Backend — WebSocket gateway

- **`@fastify/websocket@8.3.1`** instalado (compatível com Fastify v4; v11 exigia Fastify v5)
- **`ws@8.x`** e **`@types/ws`** adicionados como dependências
- **`app.ts`** — `await app.register(websocket)` registrado após o plugin JWT
- **`chat.ws.routes.ts`** (novo) — gateway WebSocket em `GET /api/chat/ws?token=&tenantId=`; autentica via `sseAuthHook` (mesma lógica do SSE); registra/desregistra cliente no `ChatWebSocketPublisher`; keepalive JSON ping a cada 25 s; limpa timer e desregistra ao fechar
- **`routes.ts`** — `chatWsRoutes` registrado sob `/api/chat` após as rotas REST

#### Backend — ChatWebSocketPublisher

- **`ChatWebSocketPublisher.ts`** (novo) — singleton (`chatWsPublisher`) que mantém `Map<tenantId, Set<WebSocket>>`; métodos `subscribe`, `unsubscribe`, `publish`, `pingAll`; remove automaticamente clientes mortos no `publish`
- **`ChatWsEvent`** — union type discriminado com quatro eventos: `chat.message.created`, `chat.conversation.updated`, `chat.unread.updated`, `chat.session.updated`; campo `event: 'ping'` para keepalive

#### Backend — deduplicação de mensagens inbound

- **`IChatMessageRepository`** — adicionado método `findByExternalId(externalId, tenantId): Promise<ChatMessage | null>`
- **`PrismaChatMessageRepository`** — implementação: `prisma.chatMessage.findFirst({ where: { externalMessageId, tenantId } })`
- **`IngestIncomingMessageUseCase`** — step 3 de deduplicação: se `externalMessageId` já existir no banco, retorna `null` sem duplicar; use case agora retorna `IngestIncomingMessageResult | null` com `{ conversationId, message, isNewConversation, unreadCount }` em vez de `void`

#### Backend — publicação automática via WS

- **`ChatIncomingMessageListener`** — após ingestão bem-sucedida, publica `chat.message.created` + `chat.unread.updated` via `chatWsPublisher`; se resultado for `null` (duplicata), ignora silenciosamente
- **`chat.routes.ts`** — handler `PATCH /conversations/:id` publica `chat.conversation.updated` via `chatWsPublisher` após atualizar a conversa

#### Frontend — hook WebSocket

- **`useChatWebSocket.ts`** (novo) — hook React com reconexão automática (backoff exponencial 2 s → 30 s); constrói URL `ws://` a partir de `VITE_API_URL` (compatível com proxy Vite em dev e URL absoluta em produção); tipagem completa de `ChatWsPayload`
- `WsMessageCreatedData`, `WsConversationUpdatedData`, `WsUnreadUpdatedData`, `WsSessionUpdatedData` — interfaces tipadas espelhando `ChatWsEvent` do backend

#### Frontend — ChatPage integrado com WebSocket

- **`ChatPage.tsx`** — substituído `useChatSSE` por `useChatWebSocket`; tratamento diferenciado por evento:
  - `chat.message.created` com `isNewConversation=true` → recarrega lista completa (nova conversa ainda não no estado)
  - `chat.message.created` com conversa já existente → atualiza preview inline no estado sem refetch
  - `chat.message.created` com conversa aberta → insere mensagem diretamente no `messages[id]` sem HTTP
  - `chat.conversation.updated` → atualiza campos da conversa inline
  - `chat.unread.updated` → atualiza badge de não lidos inline

### Fixed

- **`chat.ws.routes.ts`** — assinatura do handler corrigida para `@fastify/websocket` v8: recebe `connection: SocketStream` (com `connection.socket: WebSocket`), não o `WebSocket` diretamente como na v11

### Changed

- `IngestIncomingMessageUseCase.execute()` — assinatura alterada de `Promise<void>` para `Promise<IngestIncomingMessageResult | null>`; `ChatIncomingMessageListener` atualizado correspondentemente

### Tested

- `tsc --noEmit` (api/) — zero erros
- `tsc --noEmit` (app/) — zero erros
- Handshake WebSocket autenticado — `WS CONNECTED OK`
- End-to-end: PATCH conversa → evento `chat.conversation.updated` recebido via WS em < 400 ms
- 2 PATCHes consecutivos → 2 eventos WS independentes entregues (`[PASS] WS sync OK`)
- Baileys conectado e online (`AwaitingInitialSync → Online`) durante os testes

---

## [0.5.0] — 2026-03-10 — Chat V2: ingestão de mensagens WhatsApp em tempo real + SSE

### Added

#### Backend — pipeline de ingestão

- **`InternalMessagingEvent`** — `MESSAGE_RECEIVED` enriquecido com campos `fromName?: string` e `externalMessageId?: string`
- **`IChatConversationRepository`** — novo método `findActiveByContactAndSession(contactId, sessionId, tenantId)` — localiza conversa não-CLOSED para o par contato+sessão
- **`PrismaChatConversationRepository`** — implementação: `status: { notIn: ['CLOSED'] }`, ordenado por `lastMessageAt desc`
- **`IngestIncomingMessageUseCase`** (novo) — orquestra: findOrCreate contato → findActive ou cria conversa → persiste mensagem → atualiza preview + incrementa não lidos
- **`BaileysMessagingEngineAdapter`** — handler `messages.upsert` com `type === 'notify'`: extrai `from`, `body`, `externalMessageId` (key.id), `pushName`; emite `MESSAGE_RECEIVED` no event bus interno
- **`ChatIncomingMessageListener`** (novo) — subscreve `MESSAGE_RECEIVED` no event bus; delega ao `IngestIncomingMessageUseCase`; loga erros sem crashar
- **`server.ts`** — instancia repositórios de chat, `IngestIncomingMessageUseCase` e registra o listener no startup

#### Backend — SSE (Server-Sent Events)

- **`sseAuthHook.ts`** (novo) — preHandler que lê `?token=` e `?tenantId=` da query string, injeta no header `Authorization` e chama `jwtVerify`; resolve tenant context (incluindo super-admin)
- **`chat.routes.ts`** — endpoint `GET /api/chat/events` (SSE): emite `event: message_received` para clientes do tenant; keepalive `:ping` a cada 25 s; desregistra listener ao fechar

#### Frontend — integração SSE

- **`useChatSSE.ts`** (novo) — hook com `EventSource`, lê `?token=` e `?tenantId=` do localStorage; reconexão automática com backoff exponencial (2 s → 30 s)
- **`ChatPage.tsx`** — integrado `useChatSSE`; recarrega lista de conversas e mensagens da conversa aberta ao receber `message_received`

### Tested

- `tsc --noEmit` (api/) — zero erros
- `tsc --noEmit` (app/) — zero erros
- Ingestão verificada via curl (mensagens armazenadas no banco com contato e conversa criados automaticamente)

---

## [0.4.0] — 2026-03-09 — Redesign SaaS do painel + correções de QR e persistência de sessão de usuário

### Added

#### Tema global — dark/light mode

- **`buildTheme(mode: PaletteMode)`** — factory de tema MUI substituindo o export estático anterior; suporta alternância claro/escuro em runtime
- Paleta nova: `primary #4f70e0`, `secondary #7c3aed`; dark: `background.default #0f1117`, `paper #1a1d27`; light: `background.default #f4f6fb`, `paper #ffffff`
- Overrides de componentes MUI: `Button`, `Card`, `Drawer`, `AppBar`, `TextField`, `Chip`, `ListItemButton`, `Dialog`, `IconButton`, `Alert`, `Tooltip`; scroll global customizado

#### ThemeContext — persistência do tema

- **`src/contexts/ThemeContext.tsx`** — `ColorModeProvider` com hook `useColorMode()`; modo persiste em `localStorage.colorMode`; `App.tsx` atualizado para usar `ColorModeProvider` em vez de `ThemeProvider` direto

#### Componentes reutilizáveis — `src/components/`

- **`PageHeader.tsx`** — cabeçalho de página: `{ title, subtitle, action, sx }`; flex layout responsivo
- **`StatCard.tsx`** — cartão de métrica: `{ label, value, icon, accentColor }`; barra lateral de acento colorido + caixa de ícone
- **`EmptyState.tsx`** — estado vazio com borda tracejada: `{ icon, title, description, action }`
- **`SectionCard.tsx`** — card com header e divisor: `{ title, subtitle, action, children, noPadding }`
- **`src/components/index.ts`** — barrel export dos quatro componentes

#### AppLayout — sidebar SaaS

- Reescrito com `DRAWER_WIDTH=248`; componente `NavLogo` com ícone "W" gradiente; seção "EM BREVE" com itens desabilitados (Contatos, Campanhas, Flows, Automação, Assistentes, Métricas) e `<Chip label="Em breve" />` inline
- Botão de toggle claro/escuro na topbar; chip do tenant ativo; bloco inferior da sidebar exibe **e-mail** e **papel** do usuário (`Super Admin` / `Usuário`)

#### LoginPage — layout split-panel

- Reescrita com painel esquerdo (gradiente `primary.dark → secondary.main`) contendo logo, lista de features da plataforma e círculos decorativos; painel direito com formulário de login
- toggle de tema no canto superior direito; painel esquerdo oculto em `xs/sm` (responsivo); card de credenciais de desenvolvimento exibido só em `IS_DEV`

#### DashboardPage — visão geral operacional

- Reescrita com saudação por horário (Bom dia / Boa tarde / Boa noite), chip do tenant ativo, 4 `StatCard` com cores de acento (total/conectadas/aguardando/com problemas)
- `SectionCard` com preview das 5 sessões mais recentes (dot de status + nome + telefone) e botão "Gerenciar"
- `SectionCard` com lista dos próximos módulos (Chatbots, Flows visuais, Campanhas, Assistentes IA, Métricas)

#### SessionsPage

- Atualizada para usar `PageHeader` + `EmptyState` dos componentes reutilizáveis; lógica de negócio intacta

#### SessionCard — card moderno

- Reescrito: avatar com inicial + dot de status (verde/amarelo/vermelho/cinza) posicionado no canto inferior-direito do avatar
- `SessionStatusChip` inline; linha com ícone de telefone + número; data formatada de `updatedAt`
- Efeito hover: `border-color alpha(primary, 0.35)` + `box-shadow`; ações separadas em grupo esquerdo (connect/disconnect/reconnect/logout como `IconButton`) e grupo direito (QR + delete)

#### QrCodeDialog — modal refinado

- Reescrito: sem `DialogTitle` — header customizado com nome da sessão, `SessionStatusChip`, botão de refresh e close
- Frame do QR: `border 2px solid alpha(primary, 0.4)` + `boxShadow` de glow; fundo sempre branco para o QR
- Dot animado com `@keyframes pulse` (opacidade 1→0.3→1 a 1,5s) indicando polling ativo

### Fixed

#### QR — renderização correta

- Instalado `qrcode.react`; tela de QR substituída de `<img src={qrCode}>` (que não renderizava string raw do Baileys) para `<QRCodeSVG value={qrCode} />` — QR agora scaneável corretamente

#### QR — loop infinito de polling

- **Causa raiz:** callback `onStatusChange` criava novo objeto `{ ...prev, status }` → referência de `session` mudava → `useEffect([session])` disparava novamente → novo `setInterval` → loop exponencial
- **Correção 1** (`QrCodeDialog`): dependência trocada de `session` (objeto) para `session?.id` (string primitiva); `fetchStateRef` para evitar stale closure no intervalo; cleanup ao fechar o dialog
- **Correção 2** (`SessionsPage`): `handleStatusChange` memoizado com `useCallback` para estabilizar referência entre re-renders

#### Persistência do usuário após reload

- **Causa:** `loadInitialState` em `AuthContext` só restaurava `accessToken` do `localStorage`; `user` voltava como `null` após qualquer reload, quebrando a exibição de e-mail/papel na sidebar
- **Correção:** objeto `user` serializado em `localStorage.authUser` no login; restaurado no `loadInitialState`; removido no logout

### Tested

- `tsc --noEmit` (app/) — zero erros de tipagem
- Smoke test manual no browser:
  - Login → token e dados do usuário persistidos corretamente (e-mail e papel exibidos na sidebar após reload)
  - Toggle claro/escuro → persist no localStorage, aplicado imediatamente em toda a UI
  - Dashboard → StatCards renderizando totais corretos de sessões; preview de sessões ativas listando corretamente
  - Sessões → `SessionCard` com dot de status correto; ações de connect/disconnect/reconnect/logout funcionando
  - QR dialog → QR code renderiza e é scaneável; polling a cada 5 s sem loops; indicador de pulse visível durante atualização
  - Responsividade verificada (painel esquerdo do login oculto em telas menores)

---

## [0.3.0] — 2026-03-09 — OpenAPI 3.0 / Swagger UI

### Added

#### Dependências

- **`@fastify/swagger@8.15.0`** — geração automática de spec OpenAPI 3.0.3 a partir dos schemas das rotas; versão 8.x compatível com Fastify v4
- **`@fastify/swagger-ui@4.2.0`** — interface Swagger UI servida em `GET /docs`

#### Spec OpenAPI

- Título, versão (0.3.0), descrição e contato cadastrados em `openapi.info`
- Dois servidores declarados: `http://localhost:<PORT>` (local) e `https://waioprime-api.onrender.com` (produção)
- Security scheme **`bearerAuth`** (HTTP Bearer JWT) configurado globalmente; bearer obtido via `POST /api/auth/login`
- Tags declaradas: `Health`, `Auth`, `Tenants`, `Me`, `Sessions`

#### Schemas compartilhados — `app.addSchema()`

Todos registrados via `addSchema()` para reuso por `$ref` em todas as rotas:

- **`LoginResponse`** — objeto com `success`, `data.accessToken`, `data.refreshToken`, `data.user`, `data.tenants`
- **`TenantItem`** — objeto com `id`, `name`, `slug`, `role` (enum OWNER/ADMIN/MEMBER/SUPER_ADMIN), `status`
- **`SessionStatus`** — enum dos 8 estados possíveis de sessão
- **`SessionItem`** — objeto completo de sessão com todos os campos
- **`ErrorResponse`** — objeto `{ success: false, error: { code, message } }`

#### Anotações por rota

Todas as rotas receberam `schema: { tags, summary, description?, security?, headers?, body?, params?, response }`:

- **`GET /health`** — tag Health; response 200 com `status`, `timestamp`, `environment`
- **`POST /api/auth/login`** — body existente reaproveitado; response 200 `LoginResponse`, 401 `ErrorResponse`
- **`POST /api/auth/refresh`** — response 200 `{ accessToken }`, 401 `ErrorResponse`
- **`POST /api/auth/logout`** — `security: [bearerAuth]`; response 204, 401 `ErrorResponse`
- **`GET /api/tenants`** — `security: [bearerAuth]`; response 200 array de `TenantItem`
- **`POST /api/tenants/switch`** — `security: [bearerAuth]`; response 200 `{ accessToken, tenantId, tenantName }`
- **`GET /api/me`** — `security: [bearerAuth]`; response 200 com perfil completo e tenants
- **10 rotas de sessions** — todas com `security: [bearerAuth]`, header `x-tenant-id` obrigatório, params `sessionIdParamSchema` quando aplicável, responses tipados por rota:
  - `POST /api/sessions` → 201 `SessionItem`
  - `GET /api/sessions` → 200 `{ sessions: SessionItem[], total }`
  - `GET /api/sessions/:id` → 200 `SessionItem`
  - `GET /api/sessions/:id/status` → 200 `{ sessionId, status, phone, lastConnectedAt, lastDisconnectedAt }`
  - `POST /api/sessions/:id/connect` → 200 `{ sessionId, status, qrCode?, pairingCode? }`
  - `POST /api/sessions/:id/disconnect` → 200 `{ sessionId, status }`
  - `POST /api/sessions/:id/reconnect` → 200 `{ sessionId, status, qrCode?, pairingCode? }`
  - `POST /api/sessions/:id/logout` → 200 `{ sessionId, status }`
  - `GET /api/sessions/:id/qr` → 200 `{ sessionId, qrCode }`
  - `GET /api/sessions/:id/pairing-code` → 200 `{ sessionId, pairingCode }`

#### Swagger UI

- Servido em `GET /docs` (sem autenticação)
- `docExpansion: 'list'`, `deepLinking: true`, `persistAuthorization: true`

#### CORS

- `allowedHeaders` atualizado para incluir `x-tenant-id`

### Tested

- `tsc --noEmit` — zero erros de tipagem
- Servidor sobe sem erros (`pnpm run dev`)
- `GET /docs` retorna `200 OK` com a interface Swagger UI
- spec JSON disponível em `GET /docs/json`

---

## [0.2.0] — 2026-03-09 — Integração real do Baileys ao módulo de sessions

### Added

#### Baileys — infra da engine de mensageria

- **`@whiskeysockets/baileys@7.0.0-rc.9`** instalado via npm (inclui `lib/` pré-compilado; build scripts de `postinstall` ignorados pelo pnpm por segurança — comportamento esperado)
- **`BaileysAuthStatePersistence.ts`** — implementação de `AuthenticationState` com persistência em banco (tabela `SessionAuthState`); substitui `useMultiFileAuthState`:
  - armazena credenciais e chaves Signal em um único blob JSON por sessão (`statePayload`)
  - serialização via `BufferJSON.replacer/reviver` para roundtrip correto de `Buffer`/`Uint8Array`
  - chaves de tipo `app-state-sync-key` deserializadas via `proto.Message.AppStateSyncKeyData.fromObject()`
- **`BaileysSessionRegistry.ts`** — registro em memória de conexões `WASocket` ativas; singleton compartilhado pelo processo:
  - `ActiveSessionEntry { socket, tenantId, latestQr?, latestPairingCode? }`
  - métodos: `set / get / has / delete / setQr / clearQr / setPairingCode / getQr / getPairingCode / getAll()`
- **`BaileysErrorTranslator.ts`** — tradução de erros e motivos de desconexão Baileys para `AppError` internos:
  - `translateDisconnect(sessionId, lastError)` retorna `{ shouldReconnect, error }` para cada `DisconnectReason`
  - `translateEngineError(err)` para erros genéricos de socket
  - duck-typing sobre `Boom` (sem dependência direta de `@hapi/boom`)

#### BaileysMessagingEngineAdapter — implementação completa

- Substituído stub anterior pela implementação real de `IMessagingEngine`:
  - **`connectSession`** — abre socket Baileys com versão WA buscada via `fetchLatestBaileysVersion()`, auth de banco via `BaileysAuthStatePersistence`, browser fingerprint `Browsers.ubuntu('Chrome')`
  - **`disconnectSession`** — fecha socket, remove do registry, atualiza status `DISCONNECTED`
  - **`reconnectSession`** — delega para `connectSession` (reabre socket com credenciais persistidas)
  - **`logoutSession`** — executa `socket.logout()` + fecha socket + atualiza status `LOGGED_OUT`; credenciais limpos pelo use case
  - **`getSessionStatus`** — inspeciona `ws.readyState` do socket ativo
  - **`getSessionQr`** — lê QR code em memória do registry
  - **`getSessionPairingCode`** — lê pairing code em memória do registry
  - **Reconexão automática com backoff exponencial**: base 3s, máximo 5 tentativas; falha permanente → status `FAILED`
  - Emite todos os eventos internos: `SESSION_CONNECTING`, `SESSION_CONNECTED`, `SESSION_DISCONNECTED`, `SESSION_QR_UPDATED`, `SESSION_LOGGED_OUT`

#### Schema e domínio

- **`SessionStatus`** — adicionados dois novos estados:
  - `AWAITING_QR` — socket aberto aguardando scan do QR
  - `AWAITING_PAIRING` — aguardando código de pareamento
- **Migration** `20260309185659_add_session_awaiting_states` aplicada e versionada
- **`Session.canDisconnect()`** atualizado: inclui `AWAITING_QR` e `AWAITING_PAIRING` como estados desconectáveis

#### IMessagingEngine — novos tipos e métodos

- Interfaces de input explícitas: `ConnectSessionInput`, `DisconnectSessionInput`, `ReconnectSessionInput`, `LogoutSessionInput` (todas com `tenantId`)
- Novos métodos no contrato: `getSessionQr(sessionId)` e `getSessionPairingCode(sessionId)`
- `MessagingEngineFactory.create()` agora recebe `sessionRepo` e `authStateRepo` como parâmetros

#### ISessionRepository — método de bootstrap

- **`findActiveSessionsForBootstrap()`** — retorna todas as sessões (cross-tenant) com status em `CONNECTING | AWAITING_QR | AWAITING_PAIRING | CONNECTED`; usado somente no startup para reconectar sessões ativas

#### Use Cases — integração com engine real

- **`ConnectSessionUseCase`** — injeta `IMessagingEngine`; chama `engine.connectSession()` após atualizar status para `CONNECTING`
- **`DisconnectSessionUseCase`** — injeta `IMessagingEngine`; chama `engine.disconnectSession()` antes de atualizar status
- **`ReconnectSessionUseCase`** — injeta `IMessagingEngine`; chama `engine.reconnectSession()`
- **`LogoutSessionUseCase`** — injeta `IMessagingEngine`; chama `engine.logoutSession()` + limpa `SessionAuthState`

#### Novos Use Cases

- **`GetSessionQrUseCase`** — valida tenant ownership, delega para `engine.getSessionQr()`
- **`GetSessionPairingCodeUseCase`** — valida tenant ownership, delega para `engine.getSessionPairingCode()`

#### SessionBootstrapService

- **`SessionBootstrapService`** — serviço de startup: consulta sessões ativas no banco e chama `engine.reconnectSession()` para cada uma em paralelo (`Promise.allSettled`); falhas individuais são logadas e a sessão é marcada `DISCONNECTED`, sem bloquear o boot

#### Presentation

- **`SessionPresenter`** — adicionados `toQrResult()` e `toPairingCodeResult()`
- **`session.routes.ts`** — engine singleton instanciado via `MessagingEngineFactory`; 2 novas rotas:
  - `GET /api/sessions/:id/qr` — retorna QR code atual (ou `null`)
  - `GET /api/sessions/:id/pairing-code` — retorna pairing code atual (ou `null`)
- **`server.ts`** — chama `SessionBootstrapService.bootstrap()` após o servidor iniciar; falha do bootstrap não derruba o processo

### Changed

- `api/prisma/schema.prisma` — enum `SessionStatus` com 2 novos valores
- `api/package.json` — dependência `@whiskeysockets/baileys@7.0.0-rc.9` adicionada; `package-lock.json` substituído por `pnpm-lock.yaml`

### Tested

- `tsc --noEmit` — zero erros de tipagem
- Smoke test manual end-to-end:
  - `POST /api/auth/login` → token OK
  - `POST /api/sessions` → sessão criada com status `PENDING`
  - `POST /api/sessions/:id/connect` → status muda para `CONNECTING`
  - `GET /api/sessions/:id/status` (após ~8s) → status `AWAITING_QR`
  - `GET /api/sessions/:id/qr` → QR code string retornado corretamente

---

## [0.1.0] — 2026-03-09 — Módulo de sessions com ciclo de vida completo (commit 2ef19eb)

### Added

#### Módulo de Sessions — ciclo de vida completo

- **Schema Prisma** — adicionados campos ao model `Session`:
  - `engine String @default("baileys")` — engine de mensageria da sessão
  - `externalRef String?` — referência externa fornecida pela engine
  - `lastConnectedAt DateTime?` — última conexão confirmada
  - `lastDisconnectedAt DateTime?` — última desconexão/logout
  - `deletedAt DateTime?` — soft delete
- **Schema Prisma** — model `SessionAuthState` revisado:
  - campo `data Json` renomeado para `statePayload Json`
  - adicionados `tenantId String`, `provider String @default("baileys")`, `version Int @default(0)`
  - adicionada relação com `Tenant` e índice em `tenantId`
- **Migration** `20260309175545_add_session_lifecycle_fields` aplicada e versionada

#### Domain

- **`Session.ts`** — entidade atualizada com 6 novos campos e métodos de máquina de estados:
  - `canConnect()` — PENDING | DISCONNECTED | FAILED → CONNECTING
  - `canDisconnect()` — CONNECTED | CONNECTING → DISCONNECTED
  - `canReconnect()` — DISCONNECTED | FAILED | LOGGED_OUT → CONNECTING
  - `isDeleted()` — suporte a soft delete
- **`ISessionRepository.ts`** — contratos revisados com interfaces explícitas `SessionCreateData` e `SessionStatusUpdate`
- **`ISessionAuthStateRepository.ts`** — novo contrato de persistência do estado de autenticação da engine

#### Shared — Audit

- **`IAuditLogRepository.ts`** — contrato de auditoria com tipo `AuditAction` desacoplado do Prisma
- **`PrismaAuditLogRepository.ts`** — implementação via `prisma.auditLog.create()`

#### Application — DTOs e Use Cases

- **`SessionDto.ts`** — DTOs explícitos: `CreateSessionInputDto`, `SessionItemDto`, `SessionStatusDto`, `SessionActionDto` (com `qrCode?` e `pairingCode?` reservados para integração com engine)
- **`CreateSessionUseCase`** — cria sessão em estado `PENDING`, audita `SESSION_CREATED`
- **`ListSessionsUseCase`** — lista sessões ativas do tenant
- **`GetSessionByIdUseCase`** — busca sessão por id com isolamento de tenant
- **`GetSessionStatusUseCase`** — retorna status resumido da sessão
- **`ConnectSessionUseCase`** — valida `canConnect()`, muda para `CONNECTING`, audita `SESSION_CONNECTED`; placeholder para `IMessagingEngine.connectSession()`
- **`DisconnectSessionUseCase`** — valida `canDisconnect()`, muda para `DISCONNECTED`, registra `lastDisconnectedAt`, audita `SESSION_DISCONNECTED`; placeholder para engine
- **`ReconnectSessionUseCase`** — valida `canReconnect()`, muda para `CONNECTING`, audita `SESSION_CONNECTED` com `meta.action = reconnect_requested`; placeholder para engine
- **`LogoutSessionUseCase`** — muda para `LOGGED_OUT`, limpa `SessionAuthState` via repositório, audita `SESSION_LOGGED_OUT`; placeholder para engine

#### Infrastructure

- **`PrismaSessionMapper.ts`** — converte `PrismaSession` → `Session` (domínio)
- **`PrismaSessionRepository.ts`** — implementação com padrão `updateMany({ where: {id, tenantId} })` para isolamento de tenant em nível de banco (defense-in-depth); `findById` usa `deletedAt: null`
- **`PrismaSessionAuthStateRepository.ts`** — upsert com incremento de `version`; `deleteMany` no logout

#### Presentation

- **`SessionPresenter.ts`** — transforma outputs dos use cases em respostas HTTP (`toSessionItem`, `toSessionList`, `toSessionStatus`, `toConnectResult`, `toActionResult`)
- **`session.schema.ts`** — schemas de validação JSON Schema para Fastify (`createSessionBodySchema`, `sessionIdParamSchema`)
- **`session.routes.ts`** — 8 rotas registradas, todas com `preHandler: [authHook, tenantHook]`:
  - `POST /api/sessions` — cria sessão
  - `GET /api/sessions` — lista sessões do tenant
  - `GET /api/sessions/:id` — detalhe da sessão
  - `GET /api/sessions/:id/status` — status resumido
  - `POST /api/sessions/:id/connect` — solicita conexão
  - `POST /api/sessions/:id/disconnect` — solicita desconexão
  - `POST /api/sessions/:id/reconnect` — solicita reconexão
  - `POST /api/sessions/:id/logout` — logout e limpeza de credenciais
- **`routes.ts`** — registradas as rotas de sessions em `${API_PREFIX}/sessions`

### Changed

- `api/src/app/routes.ts` — importa e registra `sessionRoutes`
- `api/prisma/schema.prisma` — modelos `Session`, `SessionAuthState` e `Tenant` atualizados

### Fixed

- Padrão `updateMany` no repositório de sessões contorna limitação do Prisma (`update` só aceita campos únicos no `where`), garantindo isolamento de tenant em todas as mutações

---

## [0.1.0] — 2026-03-09 — Commit inicial

### Added

- Estrutura inicial do monorepo (`api/`, `app/`, `panel/`, `scripts/`)
- Base da API com **Fastify + TypeScript + Prisma + PostgreSQL**
- Configuração centralizada com `dotenv`
- Logger estruturado (`pino`)
- Tratamento global de erros e healthcheck (`GET /health`)
- Módulo de **autenticação** (login, access token, refresh token)
- Módulo de **tenants** (criação, listagem, gerenciamento)
- Módulo de **usuários** (me, update)
- Multi-tenancy com `tenantHook` e `authHook`
- Schema Prisma inicial com entidades: `Tenant`, `User`, `UserTenant`, `Session`, `SessionAuthState`, `Message`, `Contact`, `AuditLog`
- Migrations versionadas
- Seed de dados iniciais
