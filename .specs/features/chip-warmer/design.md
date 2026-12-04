# Aquecedor de Chip — Design

**Spec**: `spec.md` · **Decisões**: `context.md` · **Status**: Implementado em 2026-12-03 (api 0.108.0 · app 0.131.0). Corrigido onde o código divergiu de propósito; resumo no §11
Nomes técnicos: produto `WARMER`, módulo `api/src/modules/warmer/`, painel `app/src/features/warmer/` e
`features/warmerAdmin/`, rotas `/warmer/*` e `/admin/warmer/*`, tabelas `warmer_*`. Nada leva o nome do app.

## 1. Alternativas avaliadas

| Tema | Alternativa | Veredito | Por quê |
| --- | --- | --- | --- |
| Onde roda o envio | Job único (`JobLease`) chamando o engine | ❌ | Só alcança sessão do próprio worker (`arquitetura-escala.md` §3.3) |
| | Worker chamar o engine remoto (fila `engine-cmd-*`) | ❌ | Inédito no worker; RPC de 10 s; presença + espera não cabem |
| | **Planejador único grava no banco + executor em cada worker com claim por dono** | ✅ | Molde `offer_dispatches`/Saver; sobrevive a restart; sem estado em memória |
| Usar números de todos os workers | Worker pedir a outro worker a fila de contatos disponíveis (RPC/Redis entre workers) | ❌ | Resolve o que o banco já resolve, com mais peças: canal novo worker↔worker, resposta que envelhece em segundos, falha quando o outro worker reinicia. `http` → worker já tem prazo de 10 s |
| | **Diretório único no banco: todo número ativo com sessão conectada e lease vivo, de qualquer worker** | ✅ | O planejador lê o conjunto inteiro e forma pares sem olhar o worker; cada lado é executado pelo próprio dono. A "conversa entre workers" é a linha do turno: um grava, o outro lê |
| Ritmo | `setTimeout` em memória por turno | ❌ | Proibido (§3.6): perde no restart, não escala |
| | **`dueAt` na linha + tick curto** | ✅ | Durável; atraso = dado |
| Confirmar recebimento | Só recibo de entrega no remetente | ⚠️ parcial | Não prova que o servidor do destinatário recebeu |
| | **Recibo no remetente + listener no worker do destinatário** | ✅ | Bus é por processo; cada lado grava o que vê |
| Não poluir o chat | Filtrar no adapter Baileys | ❌ | `chat-ingestao-por-entitlement.md`: gate nunca no adapter |
| | Marcar a conversa e esconder na listagem | ❌ | Grava lixo, gasta banco, vaza em contadores |
| | **Porta de supressão consultada nos use cases de ingestão** | ✅ | Mesmo ponto do gate de entitlement; nada é gravado |
| Perfil leve | Flag só no módulo, socket igual | ❌ | Não reduz custo (histórico, grupos, contatos seguem) |
| | **`Session.ingestionMode = WARMER` lido ao abrir o socket** | ✅ | Já previsto em §7; opção de socket é configuração do engine, não regra de negócio |
| Vaga da sessão dedicada | Somar em `whatsapp_sessions` | ❌ | Decisão D2 |
| | **Contagem de `whatsapp_sessions` ignora `ingestionMode = WARMER`** | ✅ | Uma linha no `count`; vaga do aquecedor tem trava própria |
| Texto | IA por mensagem | ❌ | Custo e latência por turno |
| | **Roteiros em tabela + IA gerando a conversa inteira no planejamento** | ✅ | 1 chamada por conversa, com orçamento e fallback |
| Configuração | Variáveis de ambiente | ❌ | Muda sem deploy é requisito |
| | **`platform_settings.warmer_engine` com `expectedUpdatedAt`** | ✅ | Molde `worker_scaling` |
| Número extra | Quantidade no evento de billing | ⏳ P2 | A central não envia hoje |
| | **`tenant_entitlements.warmer_extra_numbers` pelo super admin** | ✅ v1 | Tabela já existe |

## 2. Arquitetura

```mermaid
graph TD
  subgraph http
    R1[/warmer/* tenant/] --> UC1[Inscrição]
    R2[/admin/warmer/* super admin/] --> UC2[Painel, configurações, conteúdo]
  end
  subgraph "worker (1 réplica por JobLease)"
    P[planejador: WarmerLeasedJob] -->|cria conversa + 1º turno| DB[(warmer_*)]
    M[manutenção: WarmerLeasedJob] -->|nota, fecho do dia, retenção, órfãos| DB
  end
  subgraph "cada worker (sessões que ele possui)"
    X[WarmerExecutorJob] -->|claim: turno vencido de sessão própria| DB
    X -->|lido → digitando → enviar| ENG[engine local]
    L[WarmerEngineListener] -->|MESSAGE_RECEIVED / DELIVERED / READ / FAILED / SESSION_*| DB
  end
  ENG -.-> WA((WhatsApp)) -.-> L
  CHAT[chat: use cases de ingestão] -->|deve ignorar?| SUP[IChatIngestSuppression]
  SUP --> DB
  ADP[adapter Baileys: abrir socket] -->|perfil| PRF[ISessionProfileReader]
```

**Todos os workers, um conjunto só.** O planejador não enxerga "números do meu worker": lê `warmer_numbers` +
`sessions` (conectada, `leaseUntil > now()`) de todos os processos e pareia livremente. Par no mesmo worker e par em
workers diferentes seguem o mesmo fluxo. Disponibilidade muda sozinha: sessão que troca de dono (adoção) passa a ser
executada pelo novo dono no próximo tick, sem aviso entre processos. O painel mostra o worker de cada número.

Fluxo de uma conversa A↔B (A no worker 1, B no worker 2):

1. Planejador escolhe o par, monta os turnos (roteiro ou IA) e grava `warmer_dialogues` + mensagens; a 1ª com `dueAt`.
2. Executor do worker 1 pega o turno de A (`FOR UPDATE SKIP LOCKED`, `ownerWorkerId = eu AND leaseUntil > now()`),
   marca `SENDING`, faz `sendPresence('composing')` pelo tempo sorteado, envia, grava `SENT` + id externo.
3. Worker 1 recebe `MESSAGE_DELIVERED`/`MESSAGE_READ` → grava `deliveredAt`/`readAt`. `MESSAGE_FAILED` (recusa do servidor
   depois do envio) → o turno vira `FAILED` e o número é avaliado.
4. Worker 2 recebe `MESSAGE_RECEIVED` de A em sessão de B → grava `receivedAt`, define `readDueAt` e o `dueAt` do
   turno seguinte (de B). O chat de B consulta a supressão e ignora.
5. Executor do worker 2 marca como lida no prazo e, no `dueAt`, repete o passo 2 com B.
6. Último turno: fecha `DONE`, atualiza o par e os contadores do dia. Prazo estourado: `ABORTED`.

## 3. Reuso

| O quê | Onde | Como |
| --- | --- | --- |
| Produto novo, gate, concessão | `tenants/domain/services/resolveProductAccess.ts`, `app/productRoutes.ts`, `tenantProductAdmin.routes.ts` | Incluir `WARMER`; `withProduct('WARMER', warmerRoutes)` |
| Planos e presets | `tenants/domain/{planPresets,planCatalog,entitlementKeys}.ts`, `services/subscriptionLimits.ts` | Família `WARMER` igual à `SAVER` |
| Audiência | `tenants/domain/featureAudience.ts`, `infrastructure/featureAudience.ts`, `saverAudienceHook` | Chave `warmer`; hook igual |
| Claim por dono | `campaigns/.../PrismaOfferDispatchRepository.claimDue`, `saver/.../PrismaSaverExtractionQueue.ts:76-80` | Mesmo SQL de dono + `SKIP LOCKED` |
| Job + flag + papel | `app/processJobs.ts`, `server.ts`, `PrismaJobLease` | 1 entrada em `WORKER_JOBS` (`warmerEngine`), que sobe executor, três passos sob lease e listener |
| Configuração com 409 | `PrismaWorkerScalingSettingsRepository.ts:29-51`, `workerScalingSettingsProvider` | Chave `warmer_engine`, refresh 30 s, `.current()` a cada uso |
| Leitura de produto em job | `productAccessReader()` (Saver) | Planejador só considera tenant com `WARMER` ativo |
| Presença, lido, envio | `IMessagingEngine` `:262-285` | Sem método novo, exceto figurinha |
| Gate de ingestão | `messaging/.../ingestGate/chatIngestComposition.ts` | Compor a supressão no mesmo lugar |
| IA | `IPlatformAiTextGenerator` (novo em `assistants`, sem conta) | Atrás de `IWarmerDialogueWriter` |
| E-mail | `IEmailSender`, `hubEmailMapping.ts` | Quatro templates próprios (§10) |
| Upload | `chunkedUpload` (`docs/chat-midias-anexos.md`) | Acervo de mídia |
| Painel admin | `features/workersAdmin` (config + 409), `featureUsage` (abas, cursor, gráfico), `infraCosts` (`CursorResetNotice`) | Copiar estrutura |
| Painel tenant | `features/saver` (`SaverRoute`, `plans/`, `SessionStatusChip`) | Copiar estrutura |
| Aceite de risco | `MarketplaceRiskAcceptance` (formato) | Tabela própria (a existente é presa a `AffiliateProvider`) |

## 4. Dados

Migrations (uma por assunto): `add_session_ingestion_mode`, `create_warmer_tables`, `add_audit_actions_warmer`,
`add_warmer_plan_presets` (`ON CONFLICT DO NOTHING`), `seed_warmer_scripts`. Os links de compra **não** têm migration: as URLs da Cakto
ainda não existem; o super admin os cadastra em `/admin/redirect-links`.

```
Session            + ingestionMode  SessionIngestionMode  @default(FULL)   // FULL | WARMER

WarmerNumber       id, tenantId, sessionId @unique, phone, dedicated,
                   status   ACTIVE | PAUSED | REMOVED
                   pauseReason  USER | PROTECTION | RESTRICTION | PLAN_LIMIT | ADMIN | null
                   enrolledAt, activeDays, lastActiveDayKey, nextPlanAt,
                   dialoguesInitiated,               -- posição no anel (`RING`)
                   breakerState CLOSED | OPEN | HALF_OPEN, breakerUntil, breakerReason, consecutiveFailures,
                   breakerOpenedAt,                  -- disjuntor geral e medição de entrega
                   healthScore, healthAt, removedAt
                   índice único parcial (phone) WHERE status <> 'REMOVED'    -- SQL cru
                   @@index([status, nextPlanAt])  @@index([tenantId, status])

WarmerPair         id, lowNumberId, highNumberId @@unique, dialogues, lastDialogueAt   -- criado sob demanda

WarmerDialogue     id, pairId, initiatorId, responderId, strategy, source SCRIPT | AI, scriptId?,
                   turns, status RUNNING | DONE | ABORTED, abortReason, startedAt, finishedAt
                   @@index([status, startedAt])
                   índices únicos parciais: uma conversa RUNNING por iniciador e por destinatário

WarmerMessage      id, dialogueId, turn, senderId, recipientId, senderSessionId, recipientSessionId,
                   kind TEXT | IMAGE | VOICE | STICKER, body, mediaAssetId?,
                   status PLANNED | DUE | SENDING | SENT | FAILED | SKIPPED,
                   dueAt, typingMs, claimToken, claimedAt, externalMessageId, inboundExternalId,
                   sentAt, deliveredAt, receivedAt, readDueAt, readAt, errorCode, createdAt
                   -- deliveredAt = primeiro sinal de chegada (recebida, entregue ou lida); receivedAt = só o destinatário
                   @@unique([dialogueId, turn])  @@index([status, dueAt])  @@index([recipientSessionId, readDueAt])
                   @@index([externalMessageId])  @@index([inboundExternalId])
                   @@index([sentAt])  @@index([senderId, sentAt])  @@index([recipientId, sentAt])
                   índice único parcial (senderId) WHERE status = 'SENDING'

WarmerNumberDaily  numberId + dayKey @@id, sent, received, delivered, read, failed, rateLimited,
                   disconnects, newPartners, healthScore

WarmerScript       id, title, turns Json, enabled, updatedById, updatedAt        -- da plataforma, sem tenantId
WarmerMediaAsset   id, kind, storageKey, mimeType, sizeBytes, sha256 @unique, enabled, createdById
WarmerTermAcceptance  id, tenantId, noticeVersion, acceptedByUserId, acceptedAt   @@unique([tenantId, noticeVersion])
WarmerNotification id, numberId, kind, audience TENANT | PLATFORM, sentAt   @@index([numberId, kind, audience, sentAt])  -- teto 1/24 h
WarmerRestrictionEvent  id, numberId, tenantId, signal, evidence Json, detectedAt,
                   resolvedAt, resolvedByUserId, resolution RESUMED | REMOVED | null
                   signal: SESSION_FORBIDDEN | UNDELIVERED_OUTBOUND | UNREACHABLE_INBOUND | RATE_LIMIT_REPEATED | SEND_REJECTED
                   @@index([numberId, detectedAt])  @@index([resolvedAt])
                   índice único parcial (numberId) WHERE resolvedAt IS NULL
```

`evidence` guarda só contagens, ids de mensagem e códigos de erro (nunca texto nem telefone de terceiros).

`platform_settings`: `warmer_engine` (configuração), `feature_audience.warmer` (audiência).
`tenant_entitlements`: `warmer_extra_numbers`.
Dia = `dayKey` em `America/Sao_Paulo`. `body` guarda só texto gerado pela plataforma (não é conteúdo de cliente).

### Configuração do motor (`warmer_engine`, padrões em `domain/services/engineSettings.ts`)

```ts
{
  enabled: false,                          // chave geral
  strategy: 'COVERAGE',                    // RING | COVERAGE | AFFINITY
  allowSameTenantPairs: true,
  activeHours: { startMinute: 480, endMinute: 1320, weekdaysMask: 127 },
  turnsPerDialogue: [2, 8],
  delays: { readSeconds: [4, 90], replySeconds: [8, 240], typingCharsPerSecond: [3, 7],
            betweenDialoguesMinutes: [12, 90] },
  phases: [                                // por dias ativos
    { untilDay: 3,  messagesPerDay: [8, 16],  newPartnersPerDay: 2, mediaPercent: 0 },
    { untilDay: 7,  messagesPerDay: [16, 35], newPartnersPerDay: 4, mediaPercent: 5 },
    { untilDay: 14, messagesPerDay: [30, 60], newPartnersPerDay: 6, mediaPercent: 10 },
    { untilDay: null, messagesPerDay: [20, 45], newPartnersPerDay: 4, mediaPercent: 10 }, // manutenção
  ],
  maxDialoguesPerPairPerDay: 2,
  timeouts: { deliverySeconds: 600, replySeconds: 1800, sendingSeconds: 180 },
  breaker: { consecutiveFailures: 3, minDeliveryRate: 0.6, openMinutes: 360, rateLimitOpenMinutes: 720 },
  globalBreaker: { openSharePercent: 25, minNumbers: 8 },
  health: { reduceBelow: 60, pauseBelow: 30, reduceFactor: 0.5 },
  content: { aiPercent: 30, aiDialoguesPerDay: 200, maxChars: 220 },
  media: { enabled: false, maxBytes: 307200 },
  restriction: { enabled: true, windowMinutes: 180, minUndelivered: 3, minDistinctPeers: 2,
                 rateLimitsPerDay: 2, sendRejections: 3 },
  notifications: { enabled: false, disconnectedMinutes: 30, platformEmails: [] }, // vazio = todos os super admins
  retentionDays: 30,
}
```

Os números acima são **ponto de partida do agente**, não medida validada: o dono ajusta no painel após o smoke.

## 5. Componentes (API)

**Domínio (`domain/services/`, funções puras, sem dependência)**

| Arquivo | Faz |
| --- | --- |
| `warmerLimits.ts` | Vagas = `warmer_numbers` + `warmer_extra_numbers`; ausente = 0 |
| `warmerPermissions.ts` | `ADMIN` habilita, pausa, remove e aceita o termo; `OPERATOR` só vê |
| `engineSettings.ts` | Tipo, padrões, validação; JSON inválido → padrões |
| `rampPolicy.ts` | Fase pelo número de dias ativos; teto do dia = sorteio na faixa × fator da nota |
| `humanTiming.ts` | Sorteio de lido, resposta, digitando (tamanho ÷ velocidade, com teto), pausa entre conversas; RNG injetado |
| `pairingStrategies.ts` | `pickPartner(strategy, self, candidates, pairHistory, rng)` para `RING`/`COVERAGE`/`AFFINITY` |
| `circuitBreaker.ts` | Transições `CLOSED → OPEN → HALF_OPEN → CLOSED` a partir de sinais |
| `healthScore.ts` | Nota 0–100 pelos totais de 7 dias |
| `restrictionDetector.ts` | `detect(evidência da janela, limiares) → sinal \| null`; decide quem culpar quando falta entrega |
| `exchangeMap.ts` | Totais por par → nós, ligações com os dois sentidos, cobertura, corte nos 60 mais ativos, vizinhança de um número |
| `sanitizeDialogue.ts` | Recusa link, telefone, e-mail, tamanho; separa a resposta da IA em turnos |
| `activeWindow.ts` | Dentro da janela? Próximo início |

**Contratos (`domain/contracts/`)**: `IWarmerNumberRepository`, `IWarmerPairRepository`, `IWarmerDialogueRepository`,
`IWarmerMessageQueue` (claims), `IWarmerDailyRepository`, `IWarmerScriptRepository`, `IWarmerMediaAssetRepository`,
`IWarmerTermAcceptanceRepository`, `IWarmerEngineSettingsRepository`, `IWarmerSessionReader`,
`IWarmerDialogueWriter` (IA), `IWarmerNotifier` (e-mail), `IWarmerTeamReader` (admins do tenant).

**Use cases (`application/use-cases/`)**

| Use case | Entrada → saída |
| --- | --- |
| `GetWarmerOverviewUseCase` | tenant → vagas, números (estado, motivo, dia, fase), termo pendente |
| `EnableWarmerNumberUseCase` | sessão → número `ACTIVE` (trava `warmer-limit:<tenant>`, termo, telefone único), com 2 min até a 1ª conversa |
| `SetWarmerNumberActive` / `RemoveWarmerNumber` | número → estado |
| `AcceptWarmerTermUseCase` | versão → aceite |
| `ConnectDedicatedSessionUseCase` | nome, telefone declarado → sessão `ingestionMode WARMER` (trava de vaga) |
| `EnrollConnectedDedicatedSessionsUseCase` | dedicadas já conectadas → habilitadas; chamado pelo evento, pelo overview e pela manutenção |
| `PlanWarmerDialoguesUseCase` | agora → conversas criadas (um passo do planejador) |
| `ExecuteDueWarmerSendUseCase` | workerId → 1 turno enviado/falho |
| `ExecuteDueWarmerReadUseCase` | workerId → mensagens marcadas como lidas |
| `RecordWarmerInboundUseCase` | evento recebido → `receivedAt` + próximo turno |
| `RecordWarmerReceiptUseCase` | entregue/lido → campos |
| `RecordWarmerSendRejectedUseCase` | recusa do servidor depois do envio → turno `FAILED`, disjuntor, detector |
| `HandleWarmerSessionDownUseCase` | sessão caiu → disjuntor, conversas `ABORTED` |
| `RunWarmerMaintenanceUseCase` | `FREQUENT` (1 min): presos, sessões excluídas, prazos, entrega, disjuntor geral · `HOUSEKEEPING` (15 min): plano, nota, desconectados, retenção |
| `DetectWarmerRestrictionUseCase` | número → evento + pausa `RESTRICTION` + conversas `ABORTED` + avisos; chamado pelo executor (falha/429), pela queda de sessão e pela manutenção (janela de entrega) |
| `ResolveWarmerRestrictionUseCase` | `ADMIN` do tenant ou super admin → meia-abertura + evento fechado |
| `NotifyWarmerUseCase` | número + tipo → e-mail aos `ADMIN` do tenant e, em restrição, aos super admins (teto 24 h por público) |
| `GetWarmerExchangeMapUseCase` | janela, foco → nós + ligações + cobertura |
| Admin: `GetWarmerAdminOverview`, `ListWarmerNumbers`, `AdminWarmerNumberAction`, `ListWarmerExchanges`, `Get/UpdateWarmerEngineSettings`, `SetWarmerExtraNumbers`, `WarmerScriptUseCases`, `WarmerMediaAssetUseCases` | cursor opaco assinado; ações auditadas |

**Infra**: `warmerContainer.ts` (composição tardia), `repositories/Prisma*`, `mappers/PrismaWarmerMapper.ts`,
`warmerEngineContainer.ts` (monta e sobe o motor), `warmerPanelContainer.ts`,
`jobs/{WarmerExecutorJob,WarmerLeasedJob}.ts`, `listeners/WarmerEngineListener.ts`, `adapters/{AiWarmerDialogueWriter,HubWarmerNotifier}.ts`,
`suppression/CachedWarmerPeerSuppression.ts`.

**Apresentação**: `routes/warmer.routes.ts` (`[authHook, warmerAudienceHook, tenantHook]` + gate de produto: a audiência vem antes,
para responder 404 sem revelar o módulo), `routes/warmerAdmin.routes.ts` (`[authHook, warmerSuperAdminHook]`, 403 em vez do 401
do `superAdminHook`, que o painel trata como sessão vencida), `schemas/`, `presenters/`.

| Rota | Quem | Faz |
| --- | --- | --- |
| `GET /warmer/access` | autenticado (sem gate de produto) | `{ visible }` |
| `GET /warmer/overview` | tenant | Vagas + números |
| `POST /warmer/numbers` · `PATCH /warmer/numbers/:id` · `DELETE /warmer/numbers/:id` | `ADMIN` | Habilitar · pausar/retomar · remover |
| `POST /warmer/term-acceptances` | `ADMIN` | Aceite |
| `POST /warmer/dedicated-sessions` | `ADMIN` | Sessão só para aquecer |
| `POST /warmer/numbers/:id/resume-after-restriction` | `ADMIN` | Retomar após restrição |
| `GET /admin/warmer/map?window=24h\|7d\|30d&focus=<id>` | super admin | Mapa de trocas |
| `GET /admin/warmer/restrictions` | super admin | Eventos de restrição (cursor) |
| `GET /admin/warmer/overview` · `/numbers` · `/exchanges` · `/exchanges/:id` | super admin | Painel |
| `POST /admin/warmer/numbers/:id/actions` | super admin | Pausar, retomar, remover, rearmar |
| `GET` · `PUT /admin/warmer/settings` | super admin | Configuração (409 por `expectedUpdatedAt`) |
| `GET` · `PUT /admin/warmer/tenants/:tenantId/extra-numbers` | super admin | Números extras |
| `/admin/warmer/scripts*` · `/admin/warmer/media*` | super admin | Conteúdo |

Erros (`shared/errors/internal/WarmerErrors.ts`): `WARMER_UNAVAILABLE` 404, `WARMER_TERM_REQUIRED` 409,
`WARMER_NUMBER_ALREADY_ENROLLED` 409, `WARMER_SESSION_NOT_ELIGIBLE` 422, `WARMER_NUMBER_NOT_FOUND` 404,
`WARMER_ACTION_NOT_ALLOWED` 409, `WARMER_SETTINGS_INVALID` 400, `WARMER_SETTINGS_CONFLICT` 409, `WARMER_CURSOR_INVALID` 400;
limite usa `PlanLimitReachedError` existente, que é **403**.

### Mudanças fora do módulo (mínimas)

| Arquivo | Mudança |
| --- | --- |
| `messaging/domain/contracts/ISessionProfileReader.ts` (novo) | `profileOf(sessionId): 'FULL' \| 'WARMER'` |
| `engines/baileys/socketProfile.ts` (novo, puro) | Perfil → opções de socket + quais listeners registrar |
| `BaileysMessagingEngineAdapter.ts` `openSocketOnce` | Ler o perfil antes do `makeWASocket`; erro ou 2 s de demora = `FULL`; `WARMER`: `syncFullHistory: false`, `shouldSyncHistoryMessage: () => false`, `shouldIgnoreJid` (grupo, lista, canal, status); não registrar `contacts.*`, `chats.*`, `presence.update`, `messages.reaction`, `messaging-history.set`; `messages.upsert` sem metadado de grupo nem download; busca o nome do perfil ao conectar (sem ele não há "digitando") |
| `BaileysErrorTranslator.ts`, `InternalMessagingEvent.ts` | 429 no envio vira `EngineRateLimitedError` (o chat o devolve como 503, como antes); recusa depois do envio vira `MESSAGE_FAILED` com `reason`/`errorCode`; `SESSION_DISCONNECTED` ganha `wasConnected` |
| `PrismaSessionRepository.updateStatus` | `lastDisconnectedAt` gravado uma vez por queda (`droppedAt`): o detector e o aviso dependem da data certa |
| `IMessagingEngine.ts` + adapters | `OutboundMediaKind` ganha `'sticker'` (Baileys envia; Telegram recusa com `ENGINE_OPERATION_UNSUPPORTED`) |
| `chat/domain/contracts/IChatIngestSuppression.ts` (novo) | `shouldSkip({ sessionId, tenantId, peerPhone })` |
| `IngestIncomingMessageUseCase`, `IngestHistorySyncUseCase`, estado da conversa, presença, recibo, reação, política de mídia | Consultar a supressão antes de gravar. `contacts.upsert` fica de fora: é a agenda do aparelho |
| `chatIngestComposition.ts` | Injetar a implementação do warmer (padrão: nunca suprime) |
| `PrismaSessionRepository.createWithinLimit` | `count` com `ingestionMode: 'FULL'` |
| Seletores de sessão de Afiliados/Chat/Saver (leitores) | `PRODUCT_SESSION_WHERE` (`ingestionMode <> WARMER`) na API e `productSessions()` no painel |
| `processJobs.ts`, `server.ts`, `env.ts` | `warmerEngine`; `WARMER_ENGINE_JOB_ENABLED` (ligar no `http` e no `worker`), `WARMER_AUDIENCE` |

Supressão: `CachedWarmerPeerSuppression` mantém o conjunto de telefones não removidos (pausado ainda recebe resposta) e de sessões dedicadas com validade de
60 s; a fonte é o banco (cache derivado, como `CachedProductAccessReader`). Regra: sessão dedicada → sempre ignora;
sessão habilitada + par ativo → ignora. Falha de leitura → **não** suprime (o chat nunca perde mensagem real).

### Detector de restrição (WARM-33)

Diferente do disjuntor: o disjuntor trata falha passageira e volta sozinho; o detector trata **suspeita de restrição
do número**, pausa e só volta por decisão humana.

| Sinal | Evidência | Quando roda |
| --- | --- | --- |
| `SESSION_FORBIDDEN` | `SESSION_DISCONNECTED` com motivo deslogado/proibido em número `ACTIVE`, sem logout, desconexão ou exclusão pedidos na plataforma | Na queda da sessão |
| `UNDELIVERED_OUTBOUND` | Na janela: ≥ `minUndelivered` enviadas sem `deliveredAt` (nenhum sinal de chegada, destinatário conectado desde antes do envio), para ≥ `minDistinctPeers` parceiros, e esses parceiros receberam de outros no mesmo período | Manutenção (a cada ciclo) |
| `UNREACHABLE_INBOUND` | ≥ `minDistinctPeers` parceiros saudáveis com envio sem entrega para ele, sessão dele `CONNECTED` | Manutenção |
| `RATE_LIMIT_REPEATED` | ≥ `rateLimitsPerDay` limites de taxa no dia | No executor |
| `SEND_REJECTED` | ≥ `sendRejections` recusas seguidas em 24 h: `MESSAGE_SEND_FAILED` de texto, `FORBIDDEN` ou `ACCOUNT_RESTRICTED` (463) | No executor e na recusa depois do envio |

Culpa: falta de entrega só conta contra o lado que falha com **vários** parceiros que estão bem com os demais; um
par isolado não acusa ninguém. Ao detectar: número `PAUSED/RESTRICTION`, evento gravado, auditoria
`WARMER_RESTRICTION_DETECTED`, log `warn`, e-mails. Não existe sinal oficial de "banido" no Baileys (401 e 403 caem
no mesmo caminho): o nome na tela é **"Possível restrição"**, nunca "banido".


## 6. Painel

```
app/src/features/warmer/
  pages/{WarmerNumbersPage,WarmerPlansPage}.tsx
  components/{WarmerRoute,NumberRow,SlotsSummary,TermDialog,DedicatedSessionDialog,NumberStatusChip}.tsx
  hooks/{useWarmerAccess,useWarmerOverview}.ts
  plans/{catalog.ts,strings.ts,WarmerPlanCard.tsx}
  strings.ts · errors.ts · types.ts · rules.ts
app/src/features/warmerAdmin/
  components/{OverviewTab,NumbersTab,ExchangesTab,ExchangeDrawer,SettingsTab,SettingsConfirmDialog,ContentTab}.tsx
  components/map/{MapTab,ExchangeWheel,ExchangeMatrix,MapLegend,MapNodeCard,MapToolbar}.tsx
  map/{wheelLayout.ts,matrixScale.ts}              // funções puras: posição dos pontos, curva e espessura, escala de cor
  hooks/ · strings.ts · types.ts · rules.ts
app/src/pages/admin/AdminWarmerPage.tsx          // abas por rota: /admin/warmer/{map,overview,numbers,exchanges,settings,content}; `map` é a inicial
app/src/services/{warmer,adminWarmer}.service.ts
```

- Menu: trocar `soon('chip-warmer', …)` por produto com `lockIfMissing(…, 'warmer-plans')`; `warmerVisible` vindo de
  `/warmer/access`; item "Aquecedor" no bloco da plataforma. Ícone `Flame` (sem brilhos).
- Tela do cliente: uma lista. Linha = logo do canal, nome e telefone (borrados por flag), chip de estado,
  "Dia 4 · Fase 2", `Switch`. Topo: "2 de 5 números" + botão "Conectar número só para aquecer". Estado vazio leva às sessões.
- **Mapa de trocas** (aba inicial do Aquecedor no admin), duas visões da mesma resposta:
  - **Roda**: números em círculo, agrupados por conta; ponto colorido pelo estado (aquecendo, pausado, possível
    restrição, desconectado) e com tamanho pela fase. Cada par é uma curva: espessura = volume, e a curva é dividida
    em duas metades coloridas pelo sentido (A→B, B→A), então um par desequilibrado aparece na hora. Passar o cursor
    ou tocar em um ponto apaga o resto e mostra o cartão do número; clique abre o detalhe.
  - **Matriz**: linhas = quem envia, colunas = quem recebe, cor mais forte = mais mensagens, célula vazia = par que
    ainda não conversou. É a leitura direta de "todos enviaram para todos?" e serve de alternativa acessível
    (`<table>` com cabeçalhos e valor em texto em cada célula).
  - Topo: janela (24 h, 7 dias, 30 dias), cobertura (%), totais, busca/foco em um número, legenda. Atualiza a cada
    30 s com `serverNow()`. Acima de 60 números: os mais ativos + aviso + foco.
  - SVG próprio (o painel tem `@mui/x-charts`, que não tem grafo; mapa de calor é da edição paga). Cores por
    `chartColors(mode)` com contraste nos dois temas; estado nunca só por cor (ícone + rótulo na legenda e no cartão).
    Sem biblioteca nova.
- Cliente: número com restrição mostra chip "Possível restrição", texto curto do que fazer e botão "Retomar" (com confirmação).
- Privacidade (`privacyFlags.ts`): `warmer.sessionName`, `warmer.phone`; `warmerAdmin.tenantName`,
  `warmerAdmin.phone`, `warmerAdmin.messageText`, `warmerAdmin.platformEmails`.
- Persistência: filtros e rascunho das configurações em `usePersistedState` (`tab`); rascunho descartado ao gravar ou em 409.
- Gráficos `@mui/x-charts` com `chartColors(mode)`; ícones por `AppIcon`; ícone sozinho com Tooltip + `aria-label`;
  claro, escuro e sistema; todo texto em `strings.ts`.
- Vitrine: `plans/catalog.ts` com mensal, anual (equivalente mensal + total cobrado), extra R$ 24,90;
  `catalog.test.ts` trava a quantidade de números contra o preset da API. Checkout por `/redirect/warmer-*`, atrás de
  `WARMER_CHECKOUT_ENABLED` (nasce `false`: botão "Em breve").
- Assinatura: `subscription/productLimits.ts` e `strings.ts` passam a conhecer `WARMER`.

## 7. Erros

| Cenário | Tratamento | O cliente vê |
| --- | --- | --- |
| Envio falha | `FAILED`, conversa `ABORTED`, conta no disjuntor; sem nova tentativa | Nada (ou "pausado por proteção" se abrir) |
| Limite de taxa (429) | Disjuntor abre pelo prazo longo | "Pausado por proteção" |
| Sessão cai / logout | Conversas `ABORTED`; número fica `ACTIVE` sem planejar; e-mail após o prazo | "Desconectado" |
| Worker morre em `SENDING` | Manutenção fecha como `FAILED` após `sendingSeconds` | Nada |
| IA indisponível / orçamento | Roteiro | Nada |
| Sem roteiro ativo | Planejador não cria; log `warn` | Nada |
| Leitura de produto falha no job | Tenant fora do ciclo (produto novo é fail-closed) | Nada |
| Disjuntor geral | `enabled` efetivo falso + log `error` + auditoria | Números "aguardando" |
| Supressão não consegue ler | Não suprime | Conversa pode aparecer no chat (preferível a perder mensagem real) |

## 8. Decisões técnicas não óbvias

| Decisão | Escolha | Motivo |
| --- | --- | --- |
| Conversa inteira planejada de uma vez | Sim; só o 1º turno nasce `DUE` | Texto coerente; os demais turnos ganham `dueAt` ao receber o anterior |
| Casar recebimento | Por `externalMessageId`; se não casar, pelo 1º turno do par em aberto com o mesmo texto (mídia: sem comparar texto) | O id é o mesmo nos dois lados; a reserva cobre recebimento antes de o id do envio ser gravado |
| "Chegou" | Recebida **ou** entregue **ou** lida; o primeiro sinal grava `deliveredAt` | O recibo depende do aparelho do destinatário estar ativo: sozinho acusaria número saudável |
| Um turno por vez por número | Sim | Evita rajada; `nextPlanAt` por número |
| Pares | Linha só quando o par conversa | Evita N² linhas |
| "Todos com todos" | Meta de cobertura ao longo dos dias, limitada por `newPartnersPerDay` | Contato novo em massa no mesmo dia é o padrão que o WhatsApp pune |
| IA sem conta | Porta nova `IPlatformAiTextGenerator`: sempre o provedor da plataforma. Não grava `ai_usage_logs` (exige conta): o custo sai só em log | Nunca gastar a cota ou a chave do cliente |
| Figurinha | `kind` novo na porta, sem `relayMessage` | Tipo de mídia comum do Baileys |
| Nota de voz | Arquivo já pronto em OGG/Opus no acervo | Sem ffmpeg no módulo |
| Auditoria | `WARMER_NUMBER_ENABLED/PAUSED/REMOVED`, `WARMER_TERM_ACCEPTED`, `WARMER_SETTINGS_UPDATED`, `WARMER_ADMIN_ACTION`, `WARMER_EXTRA_NUMBERS_SET`, `WARMER_CONTENT_CHANGED`, `WARMER_GLOBAL_BREAKER_TRIPPED`, `WARMER_RESTRICTION_DETECTED`, `WARMER_RESTRICTION_RESOLVED` | Enum `AuditAction` + união em `IAuditLogRepository.ts` |
| Teto do worker | Sessão dedicada conta normalmente | Ocupa socket de verdade |

## 9. Riscos

| Risco | Mitigação |
| --- | --- |
| Muitos números no mesmo IP conversando só entre si é padrão detectável | Volume baixo, rampa, disjuntor geral, termo sem promessa; documentar em `docs/aquecedor-de-chip.md` |
| Conjunto pequeno no início (só números do super admin) | `allowSameTenantPairs`, teto por par |
| Adapter Baileys é grande e frágil (2.623 linhas) | Mudança isolada em `socketProfile.ts` puro + um ponto de leitura; `FULL` inalterado por teste |
| Mudança nos use cases de ingestão do chat | Supressão padrão = nunca; fail-open; testes dos dois caminhos |
| Crescimento de `warmer_messages` | Retenção em lotes por conversa encerrada (`startedAt`); as mensagens caem em cascata |
| Template de e-mail novo depende da central | Seed e templates no plano (T48, T49); `notifications.enabled: false` até o deploy da central |
| Detector acusar número saudável (falso positivo) | Exige vários parceiros saudáveis; par isolado não acusa; limiares no painel; retomada em 1 clique; evento guarda a evidência |
| Mapa ilegível com muitos números | Teto de 60, foco em um número, matriz como segunda leitura |

## 10. Central (`pulsosocial_api`)

Verificado no repositório da central em 2026-12-03 (produção = `feature/calibracao-backend`, api 1.110.1). Trabalho na
worktree `pulsosocial_api.worktrees/copysync-warmer`, branch `hub/copysync-warmer`. Molde: Saver (release 1.97.0).

| O que o dono pediu | Como a central funciona de fato | Entrega |
| --- | --- | --- |
| Seed de permissões | Chave de permissão é **enum do Postgres** (`SubscriptionPermissionKey`): não se cadastra por seed. Exige migration (roda no boot do deploy) + lista em `permission-aliases.ts` | Migration `add_copysync_warmer_permission_keys` + código |
| Seed de planos | Seed por shell, só cria, simulação por padrão, `DATABASE_URL` explícita | `pnpm seed:application-copysync-warmer` com `--offer <plano>=<id da oferta>`; sem os seis ids, `--apply` recusa |
| Seed de templates de e-mail | Template é **arquivo** (base em 19 idiomas + versão da copysync em pt_BR/en), tipo é enum e a liberação por aplicação é migration. Não há tabela de template | 2 migrations (tipo; liberação para `copysync`) + arquivos + lista de variáveis |
| Número extra R$ 24,90 | O webhook da copysync só casa plano `STANDARD` e o evento de saída não leva quantidade | Fora da central na v1; manual no CopySync |

Templates e variáveis (a lista do CopySync em `hubEmailMapping.ts` espelha a da central; chave fora dela = 400 lá):

| Template | Para quem | Variáveis | Quando |
| --- | --- | --- | --- |
| `WARMER_NUMBER_PAUSED` | `ADMIN` do tenant | `name`, `sessionName`, `pausedAt`, `manageUrl` | Disjuntor abriu (volta sozinho) |
| `WARMER_NUMBER_DISCONNECTED` | `ADMIN` do tenant | `name`, `sessionName`, `disconnectedAt`, `reconnectUrl` | Sessão caída além do prazo |
| `WARMER_RESTRICTION_DETECTED` | `ADMIN` do tenant | `name`, `sessionName`, `detectedAt`, `manageUrl` | Detector de restrição |
| `WARMER_RESTRICTION_ALERT` | super admins | `name`, `sessionName`, `workspaceName`, `signal`, `detectedAt`, `adminUrl` | Detector de restrição |

Regras da central que o CopySync tem de respeitar (conferidas no código escrito em 2026-12-03): links só `https://`
e obrigatórios (`manageUrl`, `reconnectUrl`, `adminUrl`), senão 400; datas em ISO 8601; `signal` é rótulo de 1 a 80
caracteres em uma linha (mandar o rótulo legível, não o código interno); qualquer variável fora da lista ou valor com
`<` = 400; sempre enviar `locale: pt-BR` (sem ele sai em inglês). Os avisos contam no limite diário de e-mails da
aplicação `copysync` na central: conferir o limite antes de ligar `notifications.enabled`.

O e-mail identifica o número pelo nome da sessão, nunca pelo telefone. `SESSION_DISCONNECTED` não é reaproveitado: o
texto dele fala de ofertas, errado para quem só tem o Aquecedor.

Ordem de ponta a ponta:

1. Dono cria as seis ofertas na Cakto e anota os ids (parte antes do `_` na URL de pagamento).
2. Deploy da central com a branch `hub/copysync-warmer` mesclada (as migrations rodam no boot).
3. Shell da Render da central: `pnpm seed:application-copysync-warmer --offer …` (simulação), conferir, repetir com `--apply`.
4. Apontar as ofertas para o webhook da copysync na Cakto.
5. Deploy do CopySync com o módulo; `PRODUCT_ACCESS_GATE_MODE=enforce` antes de vender.
6. CopySync: links `/redirect/warmer-*` com as URLs de pagamento; `notifications.enabled: true` no painel.
7. Abrir a audiência em `/admin/plan-entitlements` quando o smoke passar.

Sem os passos 2–3 o CopySync continua funcionando por concessão manual (`PUT /admin/tenants/:id/products/WARMER`),
que é o modo previsto enquanto o módulo é só do super admin.

## 11. Divergências do desenho original

O texto acima já está corrigido. O que mudou na execução e por quê:

| Tema | Desenho | Código | Motivo |
| --- | --- | --- | --- |
| Limite de vagas | 409 | 403 `PLAN_LIMIT_REACHED` | `PlanLimitReachedError` do projeto já é 403 |
| Super admin sem plano | não definido | 0 vagas | O motor ignora conta sem produto; piloto = liberar a conta |
| Posição no `RING` | rodada global | `WarmerNumber.dialoguesInitiated` | Sem contador global para concorrer; entrada e saída de número não embaralham |
| Entrega | recibo no remetente | primeiro sinal entre recebida, entregue e lida | Recibo sozinho acusava número saudável |
| Disjuntor em meia-abertura | fecha no envio aceito | só fecha em conversa `DONE` | Envio aceito não prova que chegou |
| Recusa depois do envio | não prevista | `MESSAGE_FAILED` + `RecordWarmerSendRejectedUseCase` | O `sendMessage` resolve antes da resposta do servidor |
| Jobs | três entradas e três classes | uma entrada, `WarmerLeasedJob` genérico, manutenção em duas cadências | Custo fixo a cada minuto, consulta por conta só a cada 15 |
| Audiência × produto | audiência depois do gate (Saver) | audiência antes | 404 sem revelar o módulo |
| `PAUSE` do super admin | só número ativo | também toma o lugar de `USER`, `PROTECTION` e `PLAN_LIMIT` | Senão o cliente desfaria a pausa do suporte |
| Telefone trocado | não previsto | estado `PHONE_CHANGED` | A sessão pode ser pareada com outro número |
| Links de compra | migration | cadastro em `/admin/redirect-links` | URLs da Cakto ainda não existem |
| Liberação de conta | só API e números extras | diálogo "Liberar conta" no admin | O piloto depende dela |
