# Aquecedor de Chip — Tarefas

**Design**: `design.md` · **Status**: T1–T40 e T42–T50 concluídas em 2026-12-03 (worktree `wt-copysync-warmer`; T48–T50 na central, branch `hub/copysync-warmer`); T41 depende do dono. Sem push nem deploy. Legenda: ✅ com commit · 🟡 em aberto
Branch: `feature/chip-warmer` a partir de `feature/rebranding-app`. Cada tarefa = 1 subagente + 1 commit
`type(warmer): …`. Gate: `.specs/codebase/TESTING.md` (`quick` ao fim, `full` antes do commit). Migration e testes de
integração só em Postgres descartável (`api/scripts/postgres-descartavel.sh`); nunca `api/.env`. `git add` só com
caminhos explícitos. `[P]` = paralela dentro da fase. Teto local: 8 subagentes, 3 com banco, RAM em uso ≤ 90 %; cada
subagente com subpasta própria do scratchpad e porta própria.

## Plano de execução

```
Fase 0               T1 roadmap e decisões
Fase 1 (paralelo)    T1 ─┬→ T2 produto, planos, chaves [P]
                         ├→ T3 audiência e flags [P]
                         ├→ T4 domínio: enums, entidades, contratos, limites, permissões [P]
                         └→ T9 figurinha na porta do engine [P]
                     T4 ─┬→ T5 ritmo humano, rampa, janela [P]
                         ├→ T6 estratégias de par [P]
                         ├→ T7 disjuntor e nota [P]
                         ├→ T8 configuração do motor e saneamento de texto [P]
                         ├→ T42 detector de restrição (regra) [P]
                         └→ T45 mapa de trocas (regra) [P]
Fase 2               T2,T4 → T10 schema e migrations
                     T10 ─┬→ T11 perfil leve no socket
                          ├→ T12 vaga de sessão e sessão dedicada
                          ├→ T13 repos: números, aceite, trava de vaga
                          ├→ T14 repos: conversas, fila de turnos, pares
                          ├→ T15 repos: diário, roteiros, mídia, configuração (também T8)
                          └→ T43 repos: eventos de restrição, evidência e totais por par
                     T13,T14,T15,T43 → T16 container
Fase 3 (paralelo)    T16 ─┬→ T17 inscrição (cliente) [P]            (também T3)
                          ├→ T18 planejador [P]                     (também T5,T6,T7)
                          ├→ T19 executor de envio e lido [P]       (também T5,T7)
                          ├→ T20 recebimento e recibos [P]
                          ├→ T21 queda de sessão, manutenção, nota [P]   (também T7)
                          ├→ T22 supressão no chat [P]
                          ├→ T23 conteúdo: roteiro e IA [P]         (também T8)
                          ├→ T24 acervo de mídia [P]                (também T9)
                          ├→ T25 admin: painel e ações [P]
                          ├→ T26 admin: configuração e extras [P]
                          ├→ T27 avisos por e-mail [P]
                          ├→ T44 detectar e resolver restrição [P]  (também T42)
                          └→ T46 mapa de trocas (leitura) [P]       (também T45)
                     T12,T16 → T28 conectar sessão dedicada
Fase 4 (sequencial)  T18,T19,T20,T21,T23,T24,T27,T44 → T29 jobs, listener, flags
                     T17,T22,T25,T26,T28,T29,T46 → T30 rotas, registro, teste de independência
Fase 5 (painel)      T30 → T31 base do painel → T32 menu e rotas ─┬→ T33 Números (cliente) [P]
                                                                  ├→ T34 Planos e assinatura [P]   (também T2)
                                                                  ├→ T35 admin: Visão geral [P]
                                                                  ├→ T36 admin: Números e restrições [P]
                                                                  ├→ T37 admin: Trocas [P]
                                                                  ├→ T38 admin: Configurações [P]
                                                                  ├→ T39 admin: Conteúdo [P]
                                                                  └→ T47 admin: Mapa de trocas [P]
Central (outro repo) T48 permissões e seed de planos [P] · T49 templates de e-mail [P] → T50 versão, release e ordem de deploy
                     (independe das fases 1–5; T27 espelha a lista de variáveis da T49)
Fase 6               T33..T39,T47,T50 → T40 docs, changelog, versões → T41 QA visual e smoke
```

## Tarefas

### T1 ✅ Roadmap e decisões
**What**: preencher o item "Aquecedor de Chip" em `docs/produto-roadmap.md` (funcionalidades, seção "Planos do Aquecedor" com 1/5/15, preços, extra, ordem de entrega) a partir de `context.md`.
**Where**: `docs/produto-roadmap.md` · **Depends**: — · **Req**: regra do `AGENTS.md` · **Tests**: none · **Gate**: —
**Done when**: três planos, preços mensal/anual, extra R$ 24,90, audiência só super admin e pendências de venda escritos. **Commit**: `docs(warmer): produto no roadmap`.

### T2 ✅ Produto, planos e chaves [P]
**What**: `WARMER` em `PRODUCTS` (fora de `LEGACY_PRODUCTS`); `WARMER_PLAN_SLUGS` + `WARMER_PLAN_PRESETS`; ramo em `presetOf`/`planPresetRows`; família em `NEW_PRODUCT_FAMILIES` (`/^copysync-warmer-(lite|pro|max)-(mensal|anual)$/`); chaves `WARMER_NUMBERS`, `WARMER_EXTRA_NUMBERS`; linha em `subscriptionLimits.ts`.
**Where**: `api/src/modules/tenants/domain/{services/resolveProductAccess,planPresets,planCatalog,entitlementKeys}.ts`, `services/subscriptionLimits.ts` (+ testes).
**Depends**: T1 · **Reuses**: T2 do Saver · **Req**: WARM-01,02,03 · **Tests**: unit · **Gate**: quick
**Done when**: preset 1/5/15; `whatsapp_sessions: 0` e `telegram_sessions: 0` explícitos (teste falha se omitidos); slugs em `ALL_PLAN_SLUGS` e fora de `PLAN_SLUGS`; oferta e permissão `WARMER_PRO` resolvem produto `WARMER` sem `warn`; merge de chaves compartilhadas com Afiliados mantém o maior. **Commit**: `feat(warmer): produto, planos e chaves`.

### T3 ✅ Audiência e flags [P]
**What**: chave `warmer` em `FEATURE_AUDIENCE_KEYS`; valor inicial por `WARMER_AUDIENCE` (padrão `super_admin`); `WARMER_ENGINE_JOB_ENABLED` (padrão `false`) em `env.ts`.
**Where**: `tenants/domain/featureAudience.ts`, `tenants/infrastructure/featureAudience.ts`, `shared/config/env.ts`.
**Depends**: T1 · **Req**: WARM-04,05 · **Tests**: unit · **Gate**: quick
**Done when**: `warmer` vira linha `WARMER` em `/admin/plan-entitlements` (teste do `ListAdminPlanEntitlementsUseCase`); padrão fechado. **Commit**: `feat(warmer): audiência e flags`.

### T4 ✅ Domínio base [P]
**What**: enums, entidades, contratos de repositório/portas do §5, `warmerLimits.ts`, `warmerPermissions.ts`.
**Where**: `api/src/modules/warmer/domain/{enums,entities,contracts,services}/`.
**Depends**: T1 · **Reuses**: `saver/domain` · **Req**: WARM-03,10,16 · **Tests**: unit · **Gate**: quick
**Done when**: ausente = 0, soma com extra, extra negativo = 0; `OPERATOR` não habilita. **Commit**: `feat(warmer): domínio base`.

### T5 ✅ Ritmo humano, rampa e janela [P]
**What**: `humanTiming.ts`, `rampPolicy.ts`, `activeWindow.ts` (RNG e relógio injetados).
**Where**: `warmer/domain/services/` · **Depends**: T4 · **Req**: WARM-23,24 · **Tests**: unit · **Gate**: quick
**Done when**: valores sempre dentro das faixas; digitando proporcional com teto; fase certa nas viradas (dia 3→4, 7→8, 14→15); fator da nota reduz o teto; janela que cruza a meia-noite e `weekdaysMask`. **Commit**: `feat(warmer): ritmo e rampa`.

### T6 ✅ Estratégias de par [P]
**What**: `pairingStrategies.ts` com `RING`, `COVERAGE`, `AFFINITY`.
**Where**: `warmer/domain/services/` · **Depends**: T4 · **Req**: WARM-21,27 · **Tests**: unit · **Gate**: quick
**Done when**: `RING` com N números cobre todos os pares em N−1 rodadas (N par e ímpar); `COVERAGE` escolhe o nunca feito, depois o mais antigo; respeita `allowSameTenantPairs`, `maxDialoguesPerPairPerDay` e `newPartnersPerDay`; 0 ou 1 candidato devolve `null`. **Commit**: `feat(warmer): estratégias de par`.

### T7 ✅ Disjuntor e nota [P]
**What**: `circuitBreaker.ts` (transições) e `healthScore.ts`.
**Where**: `warmer/domain/services/` · **Depends**: T4 · **Req**: WARM-30,32 · **Tests**: unit · **Gate**: quick
**Done when**: 3 falhas abrem; 429 abre com prazo longo; prazo vencido → meia-abertura; sucesso fecha, falha reabre; nota 100 sem sinais ruins, monotônica por sinal, sempre 0–100; sem dados = neutra. **Commit**: `feat(warmer): disjuntor e nota`.

### T8 ✅ Configuração do motor e saneamento [P]
**What**: `engineSettings.ts` (tipo, padrões do §4, validação com campo do erro) e `sanitizeDialogue.ts`.
**Where**: `warmer/domain/services/` · **Depends**: T4 · **Req**: WARM-41,63 · **Tests**: unit · **Gate**: quick
**Done when**: faixa invertida, fase fora de ordem e percentual > 100 recusados com o campo; JSON inválido → padrões; texto com link, telefone, e-mail ou acima de `maxChars` recusado; resposta da IA vira N turnos ou é recusada. **Commit**: `feat(warmer): configuração e saneamento`.

### T9 ✅ Figurinha na porta do engine [P]
**What**: `'sticker'` em `OutboundMediaKind`; envio no adapter Baileys; Telegram recusa com `ENGINE_OPERATION_UNSUPPORTED`.
**Where**: `messaging/domain/contracts/IMessagingEngine.ts`, `engines/baileys/` (montagem do conteúdo de mídia), `engines/telegram/`.
**Depends**: T1 · **Req**: WARM-42 · **Tests**: unit (função pura de montagem) · **Gate**: quick
**Done when**: `kind sticker` gera conteúdo de figurinha WebP; demais tipos inalterados (testes existentes passam); nada de `relayMessage`. **Commit**: `feat(messaging): envio de figurinha`.

### T10 ✅ Schema e migrations
**What**: modelos do §4 (inclui `WarmerRestrictionEvent` e o motivo `RESTRICTION`) e as seis migrations (a de links de compra veio depois, com as URLs da Cakto).
**Where**: `api/prisma/schema.prisma`, `api/prisma/migrations/*`, `shared/audit/IAuditLogRepository.ts`.
**Depends**: T2, T4 · **Reuses**: migrations do Saver · **Req**: WARM-02,12,15,40 · **Tests**: integration · **Gate**: integration-db
**Done when**: `prisma migrate deploy` limpo em banco descartável; `ingestionMode` padrão `FULL` em sessões existentes; índice único parcial de telefone recusa 2º ativo e aceita após `REMOVED`; presets inseridos com `ON CONFLICT DO NOTHING`; ≥ 20 roteiros semeados. **Commit**: `feat(warmer): schema e migrations`.

### T11 ✅ Perfil leve no socket
**What**: `ISessionProfileReader`, `socketProfile.ts` (puro) e leitura do perfil em `openSocketOnce`.
**Where**: `messaging/domain/contracts/`, `engines/baileys/socketProfile.ts`, `BaileysMessagingEngineAdapter.ts`, `sessions/infrastructure` (leitor), `localEngineContainer.ts`.
**Depends**: T10 · **Req**: WARM-50 · **Tests**: unit · **Gate**: quick
**Done when**: `FULL` devolve exatamente as opções e listeners de hoje (teste de igualdade); `WARMER` sem histórico, ignora grupo/lista/canal/status, sem contatos/conversas/presença/reação/histórico; falha ao ler o perfil = `FULL`. **Commit**: `feat(messaging): perfil leve de sessão`.

### T12 ✅ Vaga de sessão e sessão dedicada
**What**: `createWithinLimit` conta só `ingestionMode FULL`; `createDedicated` (sem limite de `whatsapp_sessions`); leitores de sessão de Afiliados, Chat e Saver filtram `FULL`; `ingestionMode` no mapper e na entidade.
**Where**: `sessions/infrastructure/repositories/PrismaSessionRepository.ts`, mapper, contrato; leitores `PrismaSaverSessionReader` e equivalentes.
**Depends**: T10 · **Req**: WARM-13,53 · **Tests**: integration · **Gate**: integration-db
**Done when**: tenant com 1 sessão `FULL` + 3 `WARMER` e limite 1 não cria 2ª `FULL` e a contagem ignora as dedicadas; dedicada não aparece nas listas dos outros produtos. **Commit**: `feat(sessions): sessão dedicada fora do limite`.

### T13 ✅ Repositórios: números e aceite
**What**: `PrismaWarmerNumberRepository` (trava `warmer-limit:<tenant>`, habilitar dentro do limite, telefone único), `PrismaWarmerTermAcceptanceRepository`, `PrismaWarmerSessionReader`, mapper.
**Where**: `warmer/infrastructure/{repositories,mappers}/` · **Depends**: T10 · **Req**: WARM-11,12,14,15 · **Tests**: integration + unit (mapper) · **Gate**: integration-db
**Done when**: duas habilitações simultâneas com 1 vaga → só uma entra; `PAUSED` segura a vaga, `REMOVED` libera; toda consulta do tenant filtra `tenantId`. **Commit**: `feat(warmer): repositório de números`.

### T14 ✅ Repositórios: conversas, turnos e pares
**What**: `PrismaWarmerDialogueRepository`, `PrismaWarmerMessageQueue` (`claimDueSend`, `claimDueRead`, `closeStuck`), `PrismaWarmerPairRepository`.
**Where**: `warmer/infrastructure/repositories/` · **Depends**: T10 · **Reuses**: `PrismaOfferDispatchRepository.claimDue`, `PrismaSaverExtractionQueue.ts:76-80` · **Req**: WARM-22,25 · **Tests**: integration · **Gate**: integration-db
**Done when**: turno de sessão com lease de outro worker ou vencido não é pego; dois claims simultâneos não pegam a mesma linha; turno `SENDING` velho fecha como `FAILED`; par é criado uma vez (ordem `low/high`). **Commit**: `feat(warmer): fila de turnos`.

### T15 ✅ Repositórios: diário, conteúdo e configuração
**What**: `PrismaWarmerDailyRepository` (incremento atômico por `numberId + dayKey`), `PrismaWarmerScriptRepository`, `PrismaWarmerMediaAssetRepository`, `PrismaWarmerEngineSettingsRepository` (otimista), `warmerEngineSettingsProvider` (refresh 30 s).
**Where**: `warmer/infrastructure/` · **Depends**: T10, T8 · **Reuses**: `PrismaWorkerScalingSettingsRepository.ts:29-51` · **Req**: WARM-40,42,63 · **Tests**: integration · **Gate**: integration-db
**Done when**: gravação com `expectedUpdatedAt` errado = conflito; primeira gravação com `null`; incrementos concorrentes somam certo. **Commit**: `feat(warmer): diário, conteúdo e configuração`.

### T16 ✅ Container
**What**: `warmerContainer.ts` com composição tardia de repositórios, engine (`getActiveEngine()`), leitor de produto e relógio.
**Where**: `warmer/infrastructure/warmerContainer.ts` · **Depends**: T13, T14, T15, T43 · **Reuses**: `saverContainer.ts` · **Req**: WARM-52 · **Tests**: none (só fiação) · **Gate**: quick
**Done when**: `tsc` limpo; importar o container não abre conexão. **Commit**: `feat(warmer): container`.

### T17 ✅ Inscrição (cliente) [P]
**What**: `GetWarmerOverview`, `EnableWarmerNumber`, `Pause/Resume/Remove`, `AcceptWarmerTerm`, `GetWarmerAccess`.
**Where**: `warmer/application/use-cases/` · **Depends**: T16, T3 · **Req**: WARM-04,10,11,12,14,15,16 · **Tests**: unit · **Gate**: quick
**Done when**: sem vaga → `PlanLimitReachedError`; sem aceite da versão atual → `WARMER_TERM_REQUIRED`; Telegram/desconectada → `WARMER_SESSION_NOT_ELIGIBLE`; saída do overview não tem contadores, parceiros nem nota (teste do formato); remover encerra conversas e audita. **Commit**: `feat(warmer): inscrição de números`.

### T18 ✅ Planejador [P]
**What**: `PlanWarmerDialoguesUseCase`: elegíveis (ativo, sessão conectada com lease vivo, produto ativo, disjuntor fechado, dentro da janela, abaixo do teto, sem conversa em andamento) → par → conversa + turnos.
**Where**: `warmer/application/use-cases/` · **Depends**: T16, T5, T6, T7 · **Req**: WARM-05,20,21,24,27 · **Tests**: unit · **Gate**: quick
**Done when**: `enabled: false` não cria nada; fora da janela não cria; teto do dia e de contatos novos respeitados; < 2 elegíveis = ocioso; meia-abertura cria no máximo 1 conversa; tenant sem produto fica fora. **Commit**: `feat(warmer): planejador`.

### T19 ✅ Executor de envio e lido [P]
**What**: `ExecuteDueWarmerSendUseCase` (lido pendente → digitando → enviar → `SENT`/`FAILED` + disjuntor + diário) e `ExecuteDueWarmerReadUseCase`.
**Where**: `warmer/application/use-cases/` · **Depends**: T16, T5, T7 · **Req**: WARM-22,23,30 · **Tests**: unit · **Gate**: quick
**Done when**: ordem lido → digitando → envio verificada; falha não reenvia e aborta a conversa; `EngineRateLimitedError` abre o disjuntor longo; turno de mídia usa `sendMediaMessage`; sessão sumiu → `SKIPPED`. **Commit**: `feat(warmer): executor`.

### T20 ✅ Recebimento e recibos [P]
**What**: `RecordWarmerInboundUseCase` (casa por id externo, senão pela mais antiga `SENT` do par; grava `receivedAt`, `readDueAt`, `dueAt` do próximo turno; fecha a conversa no último) e `RecordWarmerReceiptUseCase`.
**Where**: `warmer/application/use-cases/` · **Depends**: T16 · **Req**: WARM-25 · **Tests**: unit · **Gate**: quick
**Done when**: mensagem de fora do conjunto é ignorada; duplicata não agenda dois turnos; último turno → `DONE` + par e diário atualizados. **Commit**: `feat(warmer): recebimento`.

### T21 ✅ Queda de sessão, manutenção e nota [P]
**What**: `HandleWarmerSessionDownUseCase` e `RunWarmerMaintenanceUseCase` (órfãos, prazos de entrega/resposta, fecho do dia e `activeDays`, nota, pausa por `PLAN_LIMIT`, retenção em lotes, disjuntor geral).
**Where**: `warmer/application/use-cases/` · **Depends**: T16, T7 · **Req**: WARM-17,26,30,31,32,65 · **Tests**: unit · **Gate**: quick
**Done when**: prazo estourado → `ABORTED` com motivo; acima do limite pausa os mais novos e não apaga; disjuntor geral desliga `enabled`, audita e loga `error`; retenção apaga só mensagens antigas, nunca o diário. **Commit**: `feat(warmer): manutenção e proteção`.

### T22 ✅ Supressão no chat [P]
**What**: porta `IChatIngestSuppression`; consulta em `IngestIncomingMessageUseCase`, `IngestHistorySyncUseCase`, upsert de contato e política de mídia; `CachedWarmerPeerSuppression`; composição em `chatIngestComposition.ts`.
**Where**: `chat/domain/contracts/`, `chat/application/use-cases/`, `messaging/.../ingestGate/`, `warmer/infrastructure/suppression/`.
**Depends**: T16 · **Req**: WARM-51 · **Tests**: unit · **Gate**: quick
**Done when**: par ativo → nada gravado nos dois sentidos (recebido e eco); sessão dedicada → nada gravado de ninguém; padrão e falha de leitura → comportamento atual (testes existentes do chat passam sem alteração). **Commit**: `feat(chat): supressão de conversa automática`.

### T23 ✅ Conteúdo: roteiro e IA [P]
**What**: escolha de roteiro com variações; `AiWarmerDialogueWriter` sobre `IAiTextGenerator` (IA da plataforma, orçamento diário, saneamento, fallback).
**Where**: `warmer/application/services/pickDialogueContent.ts`, `warmer/infrastructure/adapters/`.
**Depends**: T16, T8 · **Req**: WARM-40,41 · **Tests**: unit · **Gate**: quick
**Done when**: erro/tempo/orçamento/texto reprovado → roteiro; **verificar se a porta permite forçar a IA da plataforma; se não, entregar com `aiPercent: 0` e registrar `SPEC_DEVIATION`**; nunca usa chave do tenant (teste com dublê). **Commit**: `feat(warmer): conteúdo por roteiro e IA`.

### T24 ✅ Acervo de mídia [P]
**What**: use cases do acervo (enviar por `chunkedUpload`, listar, ligar/desligar, limite de tamanho e tipo) e sorteio de mídia por fase no conteúdo.
**Where**: `warmer/application/use-cases/WarmerMediaAssetUseCases.ts` · **Depends**: T16, T9 · **Req**: WARM-42 · **Tests**: unit · **Gate**: quick
**Done when**: tipo fora de imagem/OGG/WebP ou acima de `maxBytes` recusado; `media.enabled: false` ou fase com 0 % nunca sorteia; duplicado por `sha256` não regrava. **Commit**: `feat(warmer): acervo de mídia`.

### T25 ✅ Admin: painel e ações [P]
**What**: `GetWarmerAdminOverview`, `ListWarmerNumbers`, `ListWarmerExchanges`, `GetWarmerExchange`, `AdminWarmerNumberAction`.
**Where**: `warmer/application/use-cases/` · **Depends**: T16 · **Reuses**: `shared/http/pagination/OpaqueCursor.ts` · **Req**: WARM-60,61,62 · **Tests**: unit · **Gate**: quick
**Done when**: cursor inválido = 400; ações auditadas com `WARMER_ADMIN_ACTION`; rearmar fecha o disjuntor. **Commit**: `feat(warmer): painel do super admin`.

### T26 ✅ Admin: configuração e extras [P]
**What**: `Get/UpdateWarmerEngineSettings` (validação da T8, conflito 409, auditoria com diferença) e `SetWarmerExtraNumbers`.
**Where**: `warmer/application/use-cases/` · **Depends**: T16 · **Req**: WARM-06,63 · **Tests**: unit · **Gate**: quick
**Done when**: conflito → `WARMER_SETTINGS_CONFLICT`; inválido → 400 com `meta.field`; extra grava `tenant_entitlements` e audita; **verificar que a sincronização de preset do billing não apaga a chave** (teste; se apagar, excluir a chave da sincronização). **Commit**: `feat(warmer): configuração e números extras`.

### T27 ✅ Avisos por e-mail [P]
**What**: `NotifyWarmerUseCase` (públicos `TENANT` e `PLATFORM`, teto 1 por número, tipo e público a cada 24 h) + `HubWarmerNotifier`; os quatro templates do `design.md` §10 em `hubEmailMapping.ts` com a mesma lista de variáveis da central (T49); leitor de destinatários (admins do tenant; super admins ou `platformEmails`).
**Where**: `warmer/application/use-cases/`, `warmer/infrastructure/adapters/`, `integrations/infrastructure/email/hubEmailMapping.ts`.
**Depends**: T16 · **Req**: WARM-70,71 · **Tests**: unit · **Gate**: quick
**Done when**: 2º aviso igual em 24 h não sai; envio sem `await` no caminho do motor; `notifications.enabled: false` não envia; restrição gera um e-mail ao tenant e um à plataforma; nenhuma variável fora da lista; e-mail nunca leva telefone; `SESSION_DISCONNECTED` não é usado pelo módulo. **Commit**: `feat(warmer): avisos por e-mail`.

### T28 ✅ Conectar sessão dedicada
**What**: `ConnectDedicatedSessionUseCase`: checa vaga do aquecedor, cria sessão `WARMER`, inscreve ao conectar.
**Where**: `warmer/application/use-cases/` · **Depends**: T12, T16 · **Req**: WARM-13 · **Tests**: unit · **Gate**: quick
**Done when**: sem vaga → limite; sessão criada não consome `whatsapp_sessions`; excluir a sessão remove o número. **Commit**: `feat(warmer): sessão só para aquecer`.

### T29 ✅ Jobs, listener e flags
**What**: `WarmerPlannerJob` e `WarmerMaintenanceJob` (sob `JobLease`), `WarmerExecutorJob` (por worker, tick curto sem sobreposição), `WarmerInboundListener` (bus), `startWarmerJobs`; entradas em `processJobs.ts` e `server.ts` (start/stop).
**Where**: `warmer/infrastructure/{jobs,listeners}/`, `app/processJobs.ts`, `app/server.ts`.
**Depends**: T18, T19, T20, T21, T23, T24, T27, T44 · **Reuses**: `OfferHuntSchedulerJob.ts`, `startSaverExtractionJob` · **Req**: WARM-05,20,22 · **Tests**: unit · **Gate**: quick
**Done when**: `jobsFor('http')` não inclui os três; flag falsa não inicia nada nem assina o bus; erro em um tick não derruba o processo; timers com `.unref()`. **Commit**: `feat(warmer): jobs do motor`.

### T30 ✅ Rotas, registro e independência
**What**: `warmer.routes.ts`, `warmerAdmin.routes.ts`, schemas, presenters, `warmerAudienceHook`, erros; `ROUTE_PRODUCT_MAP`, exceção `GET /warmer/access`, `withProduct('WARMER', …)`; `warmerIndependence.test.ts`.
**Where**: `warmer/presentation/`, `shared/errors/internal/WarmerErrors.ts`, `app/{routes,productRoutes}.ts`.
**Depends**: T17, T22, T25, T26, T28, T29, T46 · **Req**: WARM-01,04,52 · **Tests**: unit (`productRoutes.test.ts`, independência) · **Gate**: full
**Done when**: testes de registro de rota passam; fora da audiência → 404; hooks async respondem com `return reply…`; módulo não importa `chat`, `campaigns`, `automation`, `saver`, `link-rotation`, `storefront`. **Commit**: `feat(warmer): rotas`.

### T31 ✅ Base do painel
**What**: `types.ts`, `strings.ts`, `errors.ts`, `rules.ts`, serviços HTTP, `WARMER` em `productAccess.ts` e `api.types.ts`, flags em `privacyFlags.ts`.
**Where**: `app/src/features/{warmer,warmerAdmin}/`, `app/src/services/`, `features/products/`, `features/privacy/`.
**Depends**: T30 · **Req**: WARM-64 · **Tests**: unit (`rules.ts`) · **Gate**: quick
**Done when**: nenhum texto fora de `strings.ts`; cinco flags registradas. **Commit**: `feat(warmer): base do painel`.

### T32 ✅ Menu e rotas
**What**: produto disponível com `lockIfMissing`, `warmerVisible`, item admin; `WarmerRoute`, rotas em `AppRoutes.tsx`; `plansPathFor`.
**Where**: `features/navigation/model.ts`, `app/AppLayout.tsx`, `routes/AppRoutes.tsx`, `features/warmer/components/WarmerRoute.tsx`.
**Depends**: T31 · **Req**: WARM-04 · **Tests**: unit (`model.test`) · **Gate**: quick
**Done when**: sem visibilidade o produto some; sem produto mostra cadeado + Planos; super admin vê o item da plataforma. **Commit**: `feat(warmer): menu e rotas`.

### T33 ✅ Números (cliente) [P]
**What**: `WarmerNumbersPage`, `NumberRow`, `SlotsSummary`, `NumberStatusChip`, `TermDialog`, `DedicatedSessionDialog`.
**Where**: `features/warmer/` · **Depends**: T32 · **Skill**: `ui-ux-pro-max`, `copywriting` · **Req**: WARM-10..16 · **Tests**: unit (Testing Library, claro e escuro) · **Gate**: quick
**Done when**: `Switch` do tema; motivo de indisponível visível; 409 de limite leva aos planos; nome e telefone com `Blurred`; estado vazio; nenhum contador ou parceiro na tela; número com restrição mostra "Possível restrição", o que fazer e "Retomar" com confirmação. **Commit**: `feat(warmer): tela de números`.

### T34 ✅ Planos e assinatura [P]
**What**: `plans/catalog.ts` (+ teste contra o preset), `WarmerPlanCard`, `WarmerPlansPage`; `WARMER` em `subscription/{productLimits,strings}.ts` e nomes em `planEntitlementsAdmin/strings.ts`.
**Where**: `features/warmer/plans/`, `features/subscription/`, `features/planEntitlementsAdmin/` · **Depends**: T32, T2 · **Skill**: `copywriting` · **Req**: WARM-07 · **Tests**: unit · **Gate**: quick
**Done when**: mensal 29,90/119,00/299,00; anual em 12x de 19,90/89,90/223,50 + à vista 192,67/870,40/2.163,90; extra 24,90; texto sem promessa contra bloqueio. **Commit**: `feat(warmer): planos`.

### T35 ✅ Admin: Visão geral [P]
**What**: `AdminWarmerPage` (abas por rota) + `OverviewTab` (indicadores e tendência).
**Where**: `pages/admin/`, `features/warmerAdmin/` · **Depends**: T32 · **Reuses**: `AdminUsagePage`, `UsageKpiRow`, `chartColors` · **Req**: WARM-60 · **Tests**: unit · **Gate**: quick
**Commit**: `feat(warmer): visão geral do admin`.

### T36 ✅ Admin: Números e restrições [P]
**What**: `NumbersTab` (tabela por cursor, filtros persistidos, ações com `ConfirmDialog`, worker dono) + lista de eventos de restrição (sinal, evidência, horário, quem resolveu).
**Where**: `features/warmerAdmin/` · **Depends**: T32 · **Reuses**: `FeatureTenantsTable`, `CursorResetNotice` · **Req**: WARM-61,64 · **Tests**: unit · **Gate**: quick
**Commit**: `feat(warmer): números no admin`.

### T37 ✅ Admin: Trocas [P]
**What**: `ExchangesTab` + `ExchangeDrawer` (linha do tempo dos turnos).
**Where**: `features/warmerAdmin/` · **Depends**: T32 · **Req**: WARM-62,64 · **Tests**: unit · **Gate**: quick
**Done when**: texto e telefone com `Blurred`; horários pelo `serverNow()`. **Commit**: `feat(warmer): trocas no admin`.

### T38 ✅ Admin: Configurações [P]
**What**: `SettingsTab` + `SettingsConfirmDialog` (chave geral, estratégia, janela, faixas com `RangeSlider`, fases, disjuntor, conteúdo).
**Where**: `features/warmerAdmin/` · **Depends**: T32 · **Reuses**: `workersAdmin/useWorkerSettings.ts`, `SettingsTab` · **Req**: WARM-63 · **Tests**: unit · **Gate**: quick
**Done when**: rascunho em `usePersistedState`; 409 recarrega e descarta; confirmação mostra a diferença; erro de campo no campo. **Commit**: `feat(warmer): configurações do motor`.

### T39 ✅ Admin: Conteúdo [P]
**What**: `ContentTab`: roteiros (listar, criar, editar, ligar) e acervo de mídia (enviar por `chunkedUpload`, ligar).
**Where**: `features/warmerAdmin/` · **Depends**: T32 · **Req**: WARM-40,42 · **Tests**: unit · **Gate**: quick
**Commit**: `feat(warmer): conteúdo do motor`.

### T40 ✅ Documentação e versões
**What**: `docs/aquecedor-de-chip.md` (o que faz, o que não fazer, flags, checklist de deploy, riscos); linha no `AGENTS.md`; `acesso-por-produto.md`, `navegacao-produtos.md`, `arquitetura-escala.md` §7, `produto-roadmap.md`; changelogs; api 0.108.0, app 0.131.0.
**Depends**: T33..T39, T47, T50 · **Req**: WARM-80 · **Tests**: none · **Gate**: full
**Commit**: `docs(warmer): documentação e versões`.

### T41 🟡 QA visual e smoke
**What**: `agent-browser` nas telas (claro, escuro, celular); smoke com ≥ 3 sessões reais; medir memória de sessão dedicada × completa.
**Depends**: T40 · **Req**: critérios de sucesso do `spec.md` · **Tests**: smoke · **Gate**: smoke
**Done when**: os cinco critérios de sucesso marcados com evidência; itens "não verificado" do `spec.md` resolvidos e anotados no doc. Depende do dono (sessões reais, deploy com flags). **Status**: 🟡 ajustes visuais feitos na execução (`8a7ef2f4`); **nenhum número real usado**, smoke não iniciado. Roteiro com 15 passos em `docs/aquecedor-de-chip.md`.

### T42 ✅ Detector de restrição (regra) [P]
**What**: `restrictionDetector.ts`: evidência da janela + limiares → sinal ou `null`, com a regra de culpa.
**Where**: `warmer/domain/services/` · **Depends**: T4 · **Req**: WARM-33 · **Tests**: unit · **Gate**: quick
**Done when**: cada um dos cinco sinais dispara no limiar e não dispara abaixo; falta de entrega com um parceiro só → `null`; parceiro que também não recebe de outros não conta como "saudável"; `restriction.enabled: false` → `null`; evidência devolvida sem texto nem telefone. **Commit**: `feat(warmer): regra do detector de restrição`.

### T43 ✅ Repositórios: restrição, evidência e totais por par
**What**: `PrismaWarmerRestrictionEventRepository`; consultas de evidência (enviadas sem entrega por parceiro na janela, parceiros que receberam de outros, limites de taxa do dia) e de totais por par e sentido na janela (para o mapa).
**Where**: `warmer/infrastructure/repositories/` · **Depends**: T10 · **Req**: WARM-33,66 · **Tests**: integration · **Gate**: integration-db
**Done when**: totais por sentido batem com mensagens semeadas; janela respeitada; um evento aberto por número (segundo sinal não duplica); consultas usam os índices de `createdAt` (conferir com `EXPLAIN`). **Commit**: `feat(warmer): evidência de restrição e totais por par`.

### T44 ✅ Detectar e resolver restrição [P]
**What**: `DetectWarmerRestrictionUseCase` (evento, pausa `RESTRICTION`, conversas `ABORTED`, auditoria, avisos) e `ResolveWarmerRestrictionUseCase` (meia-abertura, evento fechado).
**Where**: `warmer/application/use-cases/` · **Depends**: T16, T42 · **Req**: WARM-33,70,71 · **Tests**: unit · **Gate**: quick
**Done when**: detectar duas vezes não cria dois eventos nem dois e-mails; número com restrição não é retomado pela manutenção nem pelo disjuntor; `OPERATOR` não resolve; resolver por tenant de outra conta → 404; falha no e-mail não desfaz a pausa. **Commit**: `feat(warmer): detector de restrição`.

### T45 ✅ Mapa de trocas (regra) [P]
**What**: `exchangeMap.ts`: totais por par e sentido → nós, ligações, cobertura (%), corte nos 60 mais ativos, vizinhança de um número.
**Where**: `warmer/domain/services/` · **Depends**: T4 · **Req**: WARM-66 · **Tests**: unit · **Gate**: quick
**Done when**: cobertura = pares que conversaram ÷ pares possíveis (0 e 1 número = 0 %); A→B e B→A separados; corte mantém os mais ativos e informa quantos ficaram de fora; foco devolve só o número e seus parceiros. **Commit**: `feat(warmer): regra do mapa de trocas`.

### T46 ✅ Mapa de trocas (leitura) [P]
**What**: `GetWarmerExchangeMapUseCase` (janela `24h|7d|30d`, foco opcional) + presenter.
**Where**: `warmer/application/use-cases/` · **Depends**: T16, T45 · **Req**: WARM-66 · **Tests**: unit · **Gate**: quick
**Done when**: janela inválida = 400; resposta traz estado, fase, nota, worker dono e marca de restrição por nó; sem dados devolve mapa vazio (não erro). **Commit**: `feat(warmer): leitura do mapa de trocas`.

### T47 ✅ Admin: Mapa de trocas [P]
**What**: `MapTab` (aba inicial), `ExchangeWheel` (SVG), `ExchangeMatrix` (tabela), `MapToolbar`, `MapLegend`, `MapNodeCard`; `wheelLayout.ts` e `matrixScale.ts` puros.
**Where**: `features/warmerAdmin/{components/map,map}/` · **Depends**: T32 · **Skill**: `ui-ux-pro-max` · **Reuses**: `chartColors(mode)`, `AppIcon`, Tooltip do tema, `serverNow()` · **Req**: WARM-66,64 · **Tests**: unit (funções puras + Testing Library, claro e escuro) · **Gate**: quick
**Done when**: roda e matriz mostram os mesmos totais; curva dividida por sentido; cursor/toque destaca só as ligações do número; matriz é `<table>` com cabeçalhos e valor em texto; estado nunca só por cor; teclado alcança todos os pontos; janela e visão persistidas (`usePersistedState`); conta e telefone com `Blurred`; atualização a cada 30 s sem piscar; nenhuma biblioteca nova. **Commit**: `feat(warmer): mapa de trocas`.

### T48 ✅ Central: permissões e seed de planos [P]
**What**: migration `add_copysync_warmer_permission_keys`, chaves em `permission-aliases.ts`, `scripts/seed-application-copysync-warmer.ts` (+ script npm, testes, doc do webhook).
**Where**: `pulsosocial_api.worktrees/copysync-warmer/api/` (branch `hub/copysync-warmer`) · **Depends**: — · **Reuses**: seed do Saver (central 1.97.0) · **Req**: WARM-81 · **Tests**: unit + integração do seed (banco descartável da central) · **Gate**: typecheck + testes da central
**Done when**: simulação lista os seis planos; `--apply` grava os seis com os ids do código; segunda execução não cria nada; planos nascem `isActive: false`. **Status**: ✅ commit `2b698842` na central; seed e migrations testados em Postgres descartável (simulação, recusa, gravação e repetição). Os seis ids de oferta chegaram em 2026-12-03 e entram no próprio seed (sem `--offer`). Falta deploy. **Commit**: `feat(hub): permissões e seed do Aquecedor`.

### T49 ✅ Central: templates de e-mail [P]
**What**: migrations do tipo e da liberação para `copysync`; quatro templates (base em todos os idiomas + versão da copysync em pt_BR/en); lista e montagem das variáveis; testes; docs.
**Where**: mesma worktree · **Depends**: — · **Reuses**: `RESET_PASSWORD`, `LOGIN_VERIFICATION`, versão copysync de `SESSION_DISCONNECTED` · **Req**: WARM-81 · **Tests**: unit · **Gate**: `check:email-templates` + typecheck + testes
**Done when**: os quatro templates passam no verificador; variável fora da lista = 400; link obrigatório ausente = 400; texto sem promessa contra bloqueio e sem o termo proibido. **Status**: ✅ commit `aec963cf` na central; `check:email-templates` e testes de banco verdes; versões pt_BR abertas no Chrome, não em Gmail/Outlook; traduções fora de pt_BR/en sem revisão de nativo. **Commit**: `feat(hub): templates de e-mail do Aquecedor`.

### T50 ✅ Central: versão, release e ordem de deploy
**What**: versão minor do `api/package.json` da central, `docs/releases/<versão>.md` com a ordem do `design.md` §10 e os comandos de shell.
**Where**: mesma worktree · **Depends**: T48, T49 · **Req**: WARM-81 · **Tests**: none · **Gate**: build da central
**Done when**: release descreve deploy → simulação → `--apply` → Cakto; conferir a versão em produção (`GET /`) antes de numerar. **Status**: ✅ commit `77ea4cee` na central (1.111.0). **Commit**: `docs(hub): release do Aquecedor`.

## Verificações

**Granularidade**: todas com 1 entrega coesa. ⚠️ T10 (schema + 6 migrations: um assunto, uma revisão), T21 (manutenção: um use case com passos), T30 (rotas + registro: só fecham juntos por causa do teste de registro). Nenhuma ❌.

**Diagrama × `Depends`**

| Tarefa | Depends (corpo) | Diagrama | |
| --- | --- | --- | --- |
| T2, T3, T4, T9 | T1 | T1 → | ✅ |
| T5, T6, T7, T8 | T4 | T4 → | ✅ |
| T10 | T2, T4 | T2,T4 → | ✅ |
| T11, T12, T13, T14 | T10 | T10 → | ✅ |
| T15 | T10, T8 | T10 → (também T8) | ✅ |
| T16 | T13, T14, T15, T43 | → T16 | ✅ |
| T42, T45 | T4 | T4 → | ✅ |
| T43 | T10 | T10 → | ✅ |
| T44 | T16, T42 | T16 → (também T42) | ✅ |
| T46 | T16, T45 | T16 → (também T45) | ✅ |
| T47 | T32 | T32 → | ✅ |
| T48, T49 | — | independentes | ✅ |
| T50 | T48, T49 | → T50 | ✅ |
| T17 | T16, T3 | T16 → (também T3) | ✅ |
| T18 | T16, T5, T6, T7 | T16 → (também T5,T6,T7) | ✅ |
| T19 | T16, T5, T7 | ✅ | ✅ |
| T20, T22, T25, T26, T27 | T16 | T16 → | ✅ |
| T21 | T16, T7 | ✅ | ✅ |
| T23 | T16, T8 | ✅ | ✅ |
| T24 | T16, T9 | ✅ | ✅ |
| T28 | T12, T16 | T12,T16 → | ✅ |
| T29 | T18, T19, T20, T21, T23, T24, T27, T44 | ✅ | ✅ |
| T30 | T17, T22, T25, T26, T28, T29, T46 | ✅ | ✅ |
| T31 → T32 → T33..T39 | cadeia | ✅ (T34 também T2) | ✅ |
| T40, T41 | T33..T39, T47, T50; T40 | ✅ | ✅ |

**Testes × matriz**

| Tarefas | Camada | Matriz pede | Tarefa diz | |
| --- | --- | --- | --- | --- |
| T2–T8, T42, T45 | domínio puro / tenants domain | unit | unit | ✅ |
| T9, T11 | normalização pura do engine | unit | unit | ✅ |
| T10, T12–T15, T43 | SQL, trava, claim, migration | integration | integration | ✅ |
| T16 | fiação | nenhum | none | ✅ |
| T17–T28, T44, T46 | use cases | unit | unit | ✅ |
| T29 | jobs (papel, flag) | unit | unit | ✅ |
| T30 | rotas | nenhum (por ora) | unit dos guardas existentes | ✅ |
| T31–T39, T47 | funções puras e componentes do painel | unit | unit | ✅ |
| T48–T50 | outro repositório (central) | regras de teste da central | unit + integração do seed | ✅ |
| T1, T40 | docs | nenhum | none | ✅ |

Integração não é paralela: T12–T15 e T43 rodam o gate de banco **em série**, mesmo com o código escrito em paralelo.

## Ferramentas por tarefa

MCP Postgres só leitura (conferir produção, nunca escrever); `context7` para Baileys (T9, T11). Skills: `ui-ux-pro-max`
e `copywriting` (T33, T34), `agent-browser` (T41), `caveman-review` ao fim de cada fase.
