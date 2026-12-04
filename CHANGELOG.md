# Changelog

Todas as mudanças notáveis neste projeto serão documentadas neste arquivo.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

---

## [Unreleased]

### Fixed — app 0.135.1 — Conexão de sessão: "Reconectando…" e QR velho escondido

#### app ([`docs/sessoes-conexao.md`](docs/sessoes-conexao.md))

- **`useSessionConnection.ts`**, **`SessionConnectPanel.tsx`**, **`sessions/strings.ts`** — enquanto nenhum servidor segurava a sessão (`ENGINE_NOT_READY`), a tela mostrava um erro vermelho e deixava o QR antigo, que não valia mais. Agora mostra "Reconectando…", esconde o QR e a contagem, e o código novo aparece sozinho. Falha de rede continua com o aviso de antes.

### Added — app 0.135.0 — Saver: área do super admin com abas

#### app ([`docs/navegacao-produtos.md`](docs/navegacao-produtos.md))

- **`pages/admin/AdminSaverPage.tsx`** (novo), **`features/saverAdmin/paths.ts`** (novo), **`routes/AppRoutes.tsx`**, **`features/navigation/model.ts`**, **`features/saver/strings.ts`** — a tela "Base de contatos" virou a área "Saver" da seção Plataforma, com abas por sub-rota no molde do Aquecedor: `/admin/saver/{overview,accounts,contacts,settings}`. `/admin/saver` abre a visão geral; a base de contatos fica na aba de mesmo nome. Item do menu com `matchPrefix`.
- **`components/OverviewTab.tsx`**, **`ExtractionsChart.tsx`**, **`overviewRules.ts`** (novos) — faixa do estado do motor (tarefas desligadas no ambiente, pausa geral ou funcionando), seis indicadores, extrações de 14 dias em barras empilhadas com alternativa em tabela, contas por plano e por origem, pausas por limite e exportações recentes. Atualiza a cada 30 s.
- **`components/AccountsTab.tsx`**, **`AccountsTable.tsx`**, **`AccountsFilters.tsx`**, **`UsageBar.tsx`** (novos) — contas com o Saver por cursor assinado, filtros salvos na aba, uso × limite em barras (grupos, contatos, leituras em 24 h), origem da liberação (suporte × cobrança) e cartões no celular.
- **`components/ReleaseAccountDialog.tsx`** (novo) — "Liberar conta": busca por nome, plano LITE/PRO/MAX do catálogo, suspender com confirmação, aviso de conta suspensa/cancelada e aviso de que a cobrança não corta o que o suporte libera (em vermelho quando a conta paga pela cobrança). Abre por `?release=`.
- **`features/productRelease/ReleaseDialogShell.tsx`** (novo), **`useServerSearch.ts`** (movido de `warmerAdmin/hooks`) — moldura de "Liberar conta" comum aos produtos. **`warmerAdmin/components/ReleaseTenantDialog.tsx`** passou a usá-la, com a mesma aparência e o mesmo comportamento (testes do Aquecedor intactos).
- **`warmerAdmin/hooks/useCursorList.ts`**, **`useWarmerResource.ts`** — aceitam o leitor de erros de outro produto; sem ele, tudo igual.
- **`components/SettingsTab.tsx`**, **`SettingsConfirmDialog.tsx`**, **`hooks/useSaverEngineSettings.ts`**, **`settingsRules.ts`** (novos) — motor de extração: chave "Pausar extrações da plataforma" com aviso, intervalo entre leituras, pausa por limite, tentativas, espera, idade máxima e aviso de contatos, com explicação por campo, faixas vindas da API, rascunho que sobrevive a reload, erro do servidor no campo (`meta.field`), confirmação com antes e depois, restaurar padrão e 409 que recarrega. Cartão que explica onde ficam a audiência e os limites por plano, com link para "Recursos por plano".
- **`PlatformContactsPage.tsx`** — virou a aba "Base de contatos": sem cabeçalho próprio, exportar como ação da aba; filtros, contato aberto e chaves de `usePersistedState` iguais.
- **`services/saverAdmin.service.ts`**, **`adminTypes.ts`** (novo) — rotas novas de `/admin/saver` (visão geral, contas, busca, motor) e concessão pela rota de produtos.
- **`privacyFlags.ts`** — grupo "Saver (super admin)"; nome e endereço de conta das telas novas usam `saverAdmin.tenantNames`.

#### app — "Recursos por plano": limites do Saver e do Aquecedor ([`docs/acesso-por-produto.md`](docs/acesso-por-produto.md))

- **`pages/admin/AdminPlanEntitlementsPage.tsx`**, **`features/planEntitlementsAdmin/types.ts`**, **`usePlanEntitlementsAdmin.ts`**, **`services/adminPlanEntitlements.service.ts`** — uma tabela por produto (Afiliados, Saver, Aquecedor de Chip), cada uma com os planos do produto. Limites de grupos, contatos e leituras do Saver, atualização diária e `warmer_numbers` passam a ser editáveis; a confirmação diz quantas contas mudam e que reduzir abaixo do uso não apaga nada.
- **`features/planEntitlementsAdmin/PlanLimitCell.tsx`** (novo) — campo de limite com salvar explícito e a opção "Ilimitado" nas chaves que aceitam (`null` no corpo).
- **`features/planEntitlementsAdmin/strings.ts`** — coluna "Só super admin" do Saver e do Aquecedor: ligada, as contas com o plano ativo continuam vendo; desligada, toda conta vê o produto no menu (vitrine) e só usa quem tem o plano. Dica, confirmação e aviso de sucesso dizem isso nos dois sentidos (antes, ao desligar, falavam em "planos marcados").

#### app — vitrines do Saver e do Aquecedor leem os limites gravados dos planos ([`docs/saver.md`](docs/saver.md), [`docs/aquecedor-de-chip.md`](docs/aquecedor-de-chip.md))

- **`components/planShowcase/useShowcaseLimits.ts`** (novo) — leitura dos limites de uma vitrine por usuário e conta: sem valor enquanto carrega ou se falhar (sem erro na tela), relê a cada visita e abre com a última leitura boa.
- **`features/saver/plans/useSaverPlanCatalog.ts`** (novo), **`catalog.ts`** (`withSaverPlanLimits`, `fitWhenLimited`), **`SaverPlanCard.tsx`**, **`strings.ts`**, **`pages/SaverPlansPage.tsx`**, **`services/saver.service.ts`** (`getPlans`), **`features/saver/types.ts`** — `/saver/plans` mostra os limites de `GET /saver/plans` (os editados em `/admin/plan-entitlements`) no cartão e no destaque; o catálogo fixo é o padrão enquanto carrega, em falha ou para plano com resposta fora do contrato, sem esqueleto nem salto de layout. Textos por função para qualquer valor (zero, singular, milhar, milhão, ilimitado só de um lado); MAX que deixa de ser ilimitado troca o "Ideal para". Preço, nome e demais textos seguem do catálogo.
- **`features/warmer/plans/useWarmerPlanCatalog.ts`** (novo), **`catalog.ts`** (`withWarmerPlanLimits`), **`WarmerPlanCard.tsx`**, **`strings.ts`**, **`pages/WarmerPlansPage.tsx`**, **`services/warmer.service.ts`** (`getPlans`), **`features/warmer/types.ts`** — `/warmer/plans` mostra a quantidade de números de `GET /warmer/plans`, com o mesmo padrão em falha; texto para zero, um e vários.
- Testes: `planShowcase.test.tsx`, `SaverPlansPage.test.tsx`, `WarmerPlansPage.test.tsx` e os `catalog.test.ts` das duas vitrines (claro e escuro).

#### app — `saverAdmin`: ajustes da revisão e do QA

- **`components/AccountsTable.tsx`**, **`ReleaseAccountDialog.tsx`**, **`adminTypes.ts`** — a lista de contas mostra só grupos e leituras em 24 h; contatos ficam no diálogo ("Indisponível agora" quando a contagem não vem). Rótulos dos planos e o aviso de plano menor que o uso vêm de `planLimits` da API (presets reais), não do catálogo da vitrine. Conta que paga pela cobrança: aviso e confirmação de suspender dizem que a cobrança devolve o plano em até 1 hora.
- **`components/UsageBar.tsx`** — uso maior que o limite (limite reduzido depois) diz "Acima do limite" em vez de "No limite".
- **`components/OverviewTab.tsx`** — o aviso do motor quebra linha no celular (o nome da variável do servidor fazia o aviso rolar de lado em 375 px).

### Changed — app 0.134.0 — Saver: vitrine de planos com garantia e destaque de nuvem

#### app ([`docs/saver.md`](docs/saver.md), [`docs/planos.md`](docs/planos.md))

- **`SaverPlansHero.tsx`** (novo), **`saverPlansStyle.ts`** (novo) — herói no padrão das vitrines, com identidade própria (verde-azulado de agenda indo ao azul do arquivo, 4,5:1 nos dois temas): selo "Garantia 7 dias", o que o Saver entrega (lê os membros dos grupos e entrega a lista em CSV ou vCard), desenho de 3 etapas (grupos → contatos salvos → arquivo) e o destaque "Roda na nuvem, com o computador desligado". O texto diz que o celular precisa seguir com a conta ativa.
- **`SaverPlanCard.tsx`** — cartão sobre o kit: grupos e contatos em destaque ("Ilimitado" no MAX), preço grande, "cobrado anualmente", as duas formas de pagar o ano, selo "economize R$ X/mês", "Mais escolhido" no PRO e "Seu plano" no atual. Demais limites (leituras por dia, números, atualização diária, formatos, nuvem) na lista. Sem preço "de" riscado. Checkout e permissões iguais.
- **`plans/catalog.ts`** — `saverAnnualSavings` e `saverMaxAnnualDiscountPercent`: a economia do anual e o "até −20%" do seletor saem do catálogo, com o percentual arredondado para baixo e nunca negativo.
- **`SaverPlanGuide.tsx`** (novo), **`SaverPlansPage.tsx`**, **`plans/strings.ts`** — cartão da garantia ao lado de "Antes de assinar" (número oculto, o cliente recebe arquivo e contagens, uso da lista é responsabilidade dele e segue a LGPD), diferenciais, "Como funciona" em 3 passos, 5 perguntas frequentes (aberta sobrevive a reload) e faixa de confiança. Rodapé deixou de dizer que o plano é ativado pelo suporte.
- **`components/planShowcase/`** — peças que estavam só no Aquecedor foram para o kit: `GuaranteeCard`, `ShowcaseNotice`, `ShowcaseFeature`, `ShowcaseHighlights`, `ShowcaseSteps`, `ShowcaseFaq` (cor por propriedade). **`WarmerPlanAssurance.tsx`**, **`WarmerPlanGuide.tsx`**, **`WarmerPlanCard.tsx`** passaram a usá-las: prints antes/depois do Aquecedor e de Afiliados idênticos pixel a pixel (claro/escuro, 1280 e 375, mensal/anual).

### Changed — app 0.133.0 — Aquecedor: vitrine de planos com garantia e destaque de nuvem

#### app ([`docs/aquecedor-de-chip.md`](docs/aquecedor-de-chip.md), [`docs/planos.md`](docs/planos.md))

- **`components/planShowcase/`** (novo) — kit das vitrines de planos, extraído de `features/plans/components/`: `ShowcaseHero`, `GuaranteeSeal`, `BillingPeriodToggle`, `ShowcasePlanFrame`, `ShowcasePrice`, `TrustStrip`, `motion.ts` e `strings.ts` (período, preço, confiança e a garantia de 7 dias, texto único para todos os produtos). Cor entra por propriedade.
- **`PlansHero.tsx`**, **`PlanCard.tsx`**, **`PlansTrustStrip.tsx`**, **`features/plans/strings.ts`** — a vitrine de Afiliados passou a usar o kit. Mesma aparência e mesmo comportamento (prints antes/depois iguais em claro/escuro, 1280 e 375).
- **`GuaranteeSeal.tsx`** — ids do SVG por instância: com dois selos na página e um deles oculto no celular, o gradiente do outro sumia.
- **`WarmerPlansHero.tsx`** (novo) — herói com a identidade de calor, selo "Garantia 7 dias" e a mensagem principal: o número fica conectado nos servidores e aquece com o computador desligado, sem aba nem WhatsApp Web abertos. O texto diz que o celular precisa seguir com a conta ativa.
- **`WarmerPlanCard.tsx`** — cartão no padrão da vitrine: quantidade de números em destaque, preço grande, "cobrado anualmente", as duas formas de pagar o ano, selo "economize R$ X/mês", "Mais escolhido" no PRO e "Seu plano" no atual. Sem preço "de" riscado.
- **`plans/catalog.ts`** — `warmerAnnualSavings` e `warmerMaxAnnualDiscountPercent`: a economia do anual e o "até −33%" do seletor saem do catálogo, com o percentual arredondado para baixo.
- **`WarmerPlanAssurance.tsx`**, **`WarmerPlanGuide.tsx`** (novos) — cartão da garantia ao lado de "Antes de assinar" (não impede bloqueios; número visível aos outros assinantes), diferenciais, "Como funciona" em 3 passos, perguntas frequentes e faixa de confiança.
- **`warmerStyle.ts`** — `heatCta` e `heatText` (contraste 4,5:1 nos dois temas) e a animação `travel`.

### Changed — app 0.132.0 / api 0.108.2 — Aquecedor: tela de Números com a evolução do aquecimento

#### app / api ([`docs/aquecedor-de-chip.md`](docs/aquecedor-de-chip.md))

- **`GetWarmerOverviewUseCase.ts`**, **`rampPolicy.ts`**, **`warmer.schema.ts`** (api) — `GET /warmer/overview` devolve `plan.phases` (`phase`, `fromDay`, `untilDay`; manutenção com `untilDay` nulo). Só a faixa de dias: volume, parceiros e mídia das fases seguem fora da resposta (WARM-16).
- **`features/warmer/journey.ts`** (novo) — funções puras: dia → fase, trechos da trilha, percentual, textos ("Dia 5 de 14 até a manutenção", "A fase 3 começa em 3 dias."), resumo da conta e marcas das vagas. Plano ausente ou inválido = a linha volta a mostrar só "Dia · Fase".
- **`components/PhaseJourney.tsx`** (novo), **`NumberRow.tsx`** — cada número ganhou a trilha das fases, com a chama no dia atual e a manutenção como marco final. Só quem está aquecendo fica quente e animado; pausado, aguardando, desconectado e possível restrição ficam frios e parados, com os mesmos textos e ações.
- **`components/SlotsSummary.tsx`** — uma marca por vaga (aquecendo, ocupada sem aquecer, livre) com legenda em texto, e uma frase sobre o andamento da conta. Plano acima de 20 vagas mostra só o texto.
- **`components/WarmerEmptyState.tsx`** (novo) — lista vazia com os três passos e as fases planejadas.
- **`warmerStyle.ts`** (novo) — escala de calor por tema (contraste ≥ 3:1), animações só de `transform`/`opacity`, desligadas com `prefers-reduced-motion`. **`NumberStatusChip.tsx`** — "Aquecendo" usa o tom da escala.

### Changed — app 0.131.1 / api 0.108.1 — Aquecedor aparece para conta com o plano

#### app / api ([`docs/aquecedor-de-chip.md`](docs/aquecedor-de-chip.md))

- **`warmerAudienceHook.ts`** (api) — com "Só super admin" ligado, a conta com o plano do Aquecedor ativo não via o módulo, mesmo liberada pelo super admin. Agora vê e usa; conta sem o plano e quem não é membro seguem com 404.
- **`planEntitlementsAdmin/strings.ts`** — descrição da opção explica a regra.

### Added — app 0.131.0 / api 0.108.0 — Aquecedor de Chip (só super admin)

#### app / api ([`docs/aquecedor-de-chip.md`](docs/aquecedor-de-chip.md))

- **`modules/warmer/`** (api) — produto `WARMER` com planos próprios: os números dos assinantes conversam só entre si, em ritmo humano e com volume que cresce por dia; descanso automático, detector de possível restrição e avisos por e-mail. Motor desligado por padrão (`WARMER_ENGINE_JOB_ENABLED` e `enabled`). Seis migrations aditivas. Detalhes em `api/CHANGELOG.md` [0.108.0].
- **`/warmer`** (`features/warmer/*`) — liga/desliga por sessão, vagas, estado, dia e fase; termo com aceite versionado; assistente "Conectar número só para aquecer"; "Retomar" após possível restrição. Sem contador, parceiro ou nota.
- **`/warmer/plans`** (`plans/catalog.ts`, `WarmerPlanCard.tsx`) — LITE/PRO/MAX com 1/5/15 números, mensal e anual (12x e à vista, preços do checkout); compra por `/redirect/warmer-*`.
- **`/admin/warmer/*`** (`AdminWarmerPage.tsx`, `features/warmerAdmin/*`) — mapa de trocas (roda e matriz), visão geral, números e restrições, trocas, configurações do motor e conteúdo; "Liberar conta" dá, troca ou suspende o plano e os números extras (`ReleaseTenantDialog.tsx`).
- **`features/navigation/model.ts`**, **`productAccess.ts`**, **`subscription/*`** — Aquecedor sai de "em breve": aparece só com audiência, com cadeado para quem não tem o produto; cartão próprio na Assinatura.
- **`features/sessions/productSessions.ts`**, **`SessionCard.tsx`** — chip "Só aquecimento" e essas sessões fora de ofertas, monitoramento, caçador, chat e Saver.
- **`privacyFlags.ts`** — `warmer.sessionName`, `warmer.phone`, `warmerAdmin.tenantName`, `warmerAdmin.phone`, `warmerAdmin.messageText`, `warmerAdmin.platformEmails`.

### Fixed — app 0.127.1 / api 0.104.1 — Monitoramento desligado descarta a fila

#### app / api ([`docs/fila-de-envio.md`](docs/fila-de-envio.md) §2.2.3)

- **`PrismaOfferDispatchRepository.ts`**, **`ProcessDueOfferDispatchesUseCase.ts`** — envios do monitoramento continuavam saindo depois de desligar (claim não olhava `enabled`). Claim barra configuração desligada e o lote `skipForDisabledMonitors` fecha a fila como `SKIPPED/MONITOR_DISABLED`; religar não reenvia.
- **`MonitoringSettingsForm.tsx`**, **`strings.ts`** — aviso ao desligar e rótulo do motivo na fila.

### Added — app 0.127.0 / api 0.104.0 — Uso dos recursos (P3, super admin)

#### app / api ([`docs/uso-dos-recursos.md`](docs/uso-dos-recursos.md))

- **`metrics`** (`featureEligibility.ts`, `featureUsageRetention.ts`, `screenViewCatalog.ts`, `RecordPageViewUseCase.ts`, `GetFeatureUsageScreensUseCase.ts`) — adoção (contas com direito pelo produto fonte + entitlement), recorrência (`recurringDays` 2/3/5) e retenção no resumo; `POST /usage/page-views` (15 telas, 60/min por conta, idempotente por dia × conta × tela, super admin não grava) e `GET /admin/usage/screens`. Sem migration. Detalhes em `api/CHANGELOG.md` [0.104.0].
- **`/admin/usage`** (`ScreensTab.tsx`, `usePageViewReporter.ts`, `PlanMatrixTable.tsx`) — aba Telas (abriu × usou), adoção e recorrência no ranking e na matriz; envio da visita no layout.

#### Correções da revisão

- Direito com audiência "Só super admin", teto do Caçador > 0 e `chat_send` só de conta interna (`internalOnlyFeatures` no contrato, conferido pela api e pelo teste do menu); `population.byFamily` nas telas; aba Telas com teto próprio de 400 dias; "Usar 90 dias" na leitura lenta. Detalhes em `api/CHANGELOG.md` [0.104.0].

#### Correções do teste visual

- Adoção só com contas que têm direito (`adoptedTenants`, `usedWithoutEligibility` no resumo); `liveReason` explica a leitura direta; `liveSince` no estado do rollup limita `EXISTING_ONLY` no agregado; plural nas frases novas, eixo Y inteiro, aba ativa visível no resize e telas de mesmo nome com o produto. Detalhes em `api/CHANGELOG.md` [0.104.0].

### Added — app 0.126.0 / api 0.103.0 — Uso dos recursos (P2, super admin)

#### app / api ([`docs/uso-dos-recursos.md`](docs/uso-dos-recursos.md))

- **`metrics`** (`RollupFeatureUsageUseCase.ts`, `FeatureUsageRollupJob.ts`, `RecordFeatureUsageUseCase.ts`, repositórios `feature_usage_daily`) — agregado diário consolidado no `worker` sob `FEATURE_USAGE_ROLLUP_ENABLED` (default `false`), backfill e retenção de 400 dias, leitura pelo agregado quando fresco (< 45 min) com teto de 400 dias; contador fail-open para `chat_send` (só envio do painel aceito pela engine com id externo; mídia no despacho `PENDING → SENT`) e Story (corte em `platform_settings`). Migrations `20261117170000_create_feature_usage_daily` e `20261117173000_add_feature_usage_daily_tenant_index`. Detalhes em `api/CHANGELOG.md` [0.103.0].
- **`/admin/usage`** (`UsageSummaryGate.tsx`, `rules.ts`) — fonte e frescor do dado, aviso de dado antigo, presets 180/365 dias.

#### Correções da revisão

- Consolidação por grupo de fonte (frescor por grupo, sem item pendente no reprocesso), reprocesso ≤ 30 com piso `reprocessFrom` ao descartar, revisita 1 dia/tick, backfill por grupo com `backfillPendingKeys` (cursor legado só no estado sem grupos); `replaceDay` cria e trava a linha de cortes desde o 1º corte; descartes `DROPPED` gravados 1×/min; mídia do chat conta só no `SENT` com id externo. Detalhes em `api/CHANGELOG.md` [0.103.0].

### Added — app 0.125.0 / api 0.102.0 — Uso dos recursos (P1, super admin)

#### app / api ([`docs/uso-dos-recursos.md`](docs/uso-dos-recursos.md))

- **`/admin/usage`** (`AdminUsagePage.tsx`, `features/featureUsage/*`, `adminUsage.service.ts`) — ranking dos recursos por contas que usaram e por volume, tendência, quebra por plano, nunca usados e contas que mais usam (nome sob `usage.tenantName`); CSV do resumo; fila única de leituras por aba (timeout de 8 s, limpa no logout).
- **`metrics`** (`featureUsageCatalog.ts`, `aggregateFeatureUsage.ts`, `PrismaLiveFeatureUsageReader.ts`, `featureUsageReadTimeout.ts`, use cases e rotas `GET /admin/usage/*`) — leitura sob demanda das tabelas de domínio, orçamento de 2 s, uma leitura por processo com fila de até 4 (vaga devolvida no máximo 30 s após o orçamento), `inScope: false` no detalhe fora do recorte, auditoria `USAGE_METRICS_VIEWED` na lista de contas. Detalhes, migrations e medições dos índices em `api/CHANGELOG.md` [0.102.0].
- **`contracts/feature-usage/`** — fixtures do contrato lidas pelos testes da API e do painel.

### Added — app 0.122.0 / api 0.98.0 — Caçador: ranking marca o que outra busca já enviou

#### app

- **`RankingTable.tsx`** / **`ReusableRanking.tsx`** — produto do ranking já enviado por **outra** execução da caçada no prazo de repetição mostra o selo "Já enviada (outra busca)" (Tooltip) no lugar do "Enviar"; antes o botão aparecia e o envio só era recusado ao clicar. "Enviar todas as não escolhidas (N)" mostra quantas faltam (sem enviadas desta ou de outra busca) e fica desabilitado com 0; pulado como `REPEATED` vira selo na hora.
- **`useRunRankings.ts`**, **`types.ts`**, **`strings.ts`**, **`HuntRunsTab.tsx`**, **`OfferHunterDetailPage.tsx`** — campo `repeatedProductIds` e textos.

### Added — app 0.121.0 / api 0.97.0 — Caçador: reaproveitar o ranking e flag "Só super admin"

#### app

- **`ReusableRanking.tsx`** / **`RankingTable.tsx`** — botão "Enviar" em cada oferta fora do corte (confirmação com o grupo, "Enviada" depois, desabilitado após 48 h) e "Enviar todas as não escolhidas" só para super admin.
- **`AdminPlanEntitlementsPage.tsx`** — coluna "Só super admin" com `Switch` por recurso que tem audiência (hoje o Caçador de Ofertas); desligar libera o recurso a todos os clientes dos planos marcados.

### Added — app 0.119.0 / api 0.96.0 — Excluir Página de Ofertas

#### app

- **`StorefrontDangerZone.tsx`** / **`DeleteStorefrontDialog.tsx`** — zona de perigo (admin e super admin) e diálogo com endereço, número de ofertas, aviso de que outra conta poderá usar o endereço e confirmação pela senha (só em memória); bloqueio por tentativas com espera; rascunhos limpos após excluir; conta com a página pausada pelo plano consegue excluir.
- **`apiClient.ts`** — 401 `INVALID_CREDENTIALS` não renova token, não repete o pedido nem desloga.

### Fixed — app 0.118.1 / api 0.95.1 — IA do caçador, salvar config do gerador e percentual do Story

#### app

- **`OfferConfigWizard.tsx`** — o assistente do gerador enviava grupos de sessão excluída/desconectada que não apareciam na revisão e a API recusava tudo ("Não foi possível concluir a ação"). Agora só vão os grupos das sessões conectadas escolhidas; 404 ganha texto próprio.
- **`offerHunter/strings.ts`** / **`useHuntInfo.ts`** / **`offerHunter.service.ts`** — "Gerar com IA" com mensagem por causa (IA indisponível, limite da IA, recusada, tempo esgotado) e timeout de 95 s nessa rota; só sugestão entregue conta no limite do dia.
- **`offerStory/strings.ts`** + miniaturas dos templates — arte com um percentual só (desconto total).

### Added — app 0.118.0 / api 0.95.0 — Caçador multimarca (Mercado Livre) e IA de configuração

#### app

- **`WizardProviderStep.tsx`** / **`providers.ts`** — passo 0 do assistente com as logos das lojas (SHEIN, Mercado Livre) e o estado de cada uma (pronta, sem conta, aviso pendente, fora do plano) com o caminho para resolver; loja fixa na edição.
- **`WizardAiSuggestPanel.tsx`** — "Deixar a IA decidir os filtros": intenção ou "IA escolhe o produto", motivo por campo, descartes e "X de 5 sugestões hoje".
- **Assistente, chips, recusas, cartões, detalhe** — filtros e ordenações por loja; comissão ML com selo "estimada"; logo da loja em toda a tela; aviso de risco por loja.

### Added / Changed — app 0.117.0 / api 0.94.0 — Caçador: filtros visíveis, "por que 0 no filtro", comissão de 1ª compra, ranking guardado, envio real e reenvio

#### app ([`docs/cacador-de-ofertas.md`](docs/cacador-de-ofertas.md))

- **`home/huntSummary.ts`** / **`home/HuntSummaryChips.tsx`** / **`HuntCard.tsx`** / **`HuntDetailHeader.tsx`** — cartão e cabeçalho mostram todo filtro ligado (preço, desconto, comissão 1ª compra % e R$, nota, vendas, avaliações, só com extra, prazo, palavra) em chips com Tooltip; antes nota/vendas/avaliações ficavam escondidas e a caçada parecia "quebrada" com 0 no filtro.
- **`runRejections.ts`** / **`RejectionNote.tsx`** / **`HuntRunsTab.tsx`** / **`RunResultPanel.tsx`** — "0 no filtro: 21 por vendas, 14 por avaliações, 3 por nota" + dica de afrouxar o refino; execução antiga não mostra nada novo.
- **`wizard/CommissionFilterField.tsx`** / **`WizardRefineStep.tsx`** / **`WizardWhatStep.tsx`** / **`wizardDraft.ts`** — filtro único de comissão de 1ª compra (condição por extenso + barra 0–50 com atalhos); sai o seletor de faixa da Shein (ela filtra recompra). Rascunho persistido sobe para a versão 2.
- **`HuntRunsTab.tsx`** — "Ver ranking" em cada execução (ranking guardado); antiga avisa que não foi guardado.
- **`findDelivery.ts`** / **`HuntFindsTab.tsx`** — achado mostra o envio real ("Na fila de envio", "Enviado" com hora, "Falhou ao enviar", "Não enviado"), grupo e sessão sob `Blurred`, e botão "Reenviar" (travado com envio na fila; confirmação cita o grupo atual).

#### api

- Ver `api/CHANGELOG.md` [0.94.0]: `rejectedBy` e `ranking` na execução, `commissionOperator`, faixa da fonte nunca usada, envio real no achado e `POST /finds/:findId/resend`.

- **`HuntRunsTab.tsx`** — execução em andamento mostra "Em andamento"; ranking buscado só ao abrir (`GET /:id/runs/:runId`).
- **`CommissionFilterField.tsx`** — valor salvo acima de 50% aparece com aviso para ajustar.

### Changed — app 0.116.2 — "sem limite" no lugar de "sem teto"

#### app

- **`workersAdmin/strings.ts`** — sessões conectadas sem adoção mostram "12 · sem limite" e a dica fala em "limite por processo": "sem teto" lembra pessoa em situação de rua. O termo técnico "teto" (teto por worker) continua no resto da tela.

### Changed — app 0.116.1 / api 0.93.1 — Caçador: selo MAX no menu e aceite pelo super admin

#### app

- **`navigation/model.ts`** / **`navigation/strings.ts`** — item volta com selo MAX, nome "Caçador de Ofertas". **`ProductNavItem.tsx`** — item com selo quebra em 2 linhas quando não cabe, em vez de cortar o nome.
- **`HunterRiskNoticeDialog.tsx`** / **`OfferHunterPage.tsx`** — super admin marca e aceita o aviso do caçador, com alerta de que o aceite vale para a conta inteira.

### Added — app 0.116.0 / api 0.93.0 — Caçador de Ofertas (Shein, MAX, prévia super admin)

#### app ([`docs/cacador-de-ofertas.md`](docs/cacador-de-ofertas.md))

- **`features/offerHunter/`** / **`OfferHunterPage.tsx`** / **`OfferHunterDetailPage.tsx`** — tela inicial (uso do dia, portões com ação, grupo de destino, caçadas com liga/desliga), assistente de 3 passos com predefinições e "Testar agora", detalhe com achados (aprovar/dispensar/reenviar) e execuções, aviso de risco próprio com aceite só de administrador.
- **`navigation/model.ts`** — item "Caçador de Ofertas" em Afiliados só quando `GET /offer-hunts/access` devolve `visible`.
- **`AdminPlanEntitlementsPage.tsx`** — edição numérica do teto por plano com confirmação.
- **`plans/catalog.ts`** / **`subscription/strings.ts`** — benefício exclusivo MAX e limite "Ofertas garimpadas".

### Fixed

- **`usePersistedState.ts`** — após `clear()` sem mudança de estado, a alteração seguinte voltava a não gravar.

### Changed — app 0.115.0 — cards de planos com movimento e Shein em destaque

#### app

- **`PlanCard.tsx`** — "/mês" e "cobrado anualmente" centralizados ao lado do preço (antes ficavam presos à linha de base e desciam abaixo do número). Entrada escalonada, troca de preço animada, moldura do recomendado fluindo e hover com elevação.
- **`PlanCard.tsx`** / **`catalog.ts`** — `PlanBenefit.spotlight` + `SpotlightRow`: Afiliado Shein no MAX vira bloco premium (moldura animada, faixa de luz, anel no logo, chip "Novidade").
- **`planMotion.ts`** — keyframes da vitrine; todas desligadas em `prefers-reduced-motion`.
- **`PlanCard.tsx`** — contraste AA: chip "Exclusivo" no escuro em `secondary.light`, chip de economia mais escuro no claro, preço riscado e ícones de info em `text.secondary`; selos com 11 px.

### Changed

#### app — vitrine de planos (app 0.114.1)

- **`PlansHero.tsx`** / **`strings.ts`** — remove o selo "PRO+" do Mercado Livre no banner: o ML está em todos os planos e o selo sugeria o contrário. Só a Shein (exclusiva do MAX) mantém selo.
- **`catalog.ts`** / **`PlanCard.tsx`** — novo campo `PlanBenefit.marketplaces`: benefício de marketplace mostra os logos sobrepostos no lugar do check (LITE: Shopee, Mercado Livre e Amazon; MAX: Shein).

### Fixed — api 0.92.1 — link Shein compartilhado pelo app dava "Link não suportado"

#### api

- **`HttpShortLinkExpander.ts`** — `onelink` do app da Shein traz o salto do app no `input#url`; o produto passa a vir do `goods_id` do `input#deeplink`. Ver `docs/afiliado-shein.md`.

### Fixed — app 0.114.0 — rascunho do gerador de ofertas some no celular ao sair do navegador

#### app

- **`usePersistedState.ts`** — novo escopo `device` (localStorage com dono usuário + tenant, validade de 7 dias, leitura do valor antigo da aba) e `clearDevicePersisted()`. Causa: o escopo `tab` usa sessionStorage, que o navegador do celular descarta ao sair do app; no PC a restauração de abas o preservava.
- **`OfferGeneratorForm.tsx`**, **`useOfferGenerator.ts`**, **`OfferConfigWizard.tsx`**, **`ConfigGroupsStep.tsx`**, **`OfferGeneratorPage.tsx`** — formulário, oferta aberta, assistente e filtros do gerador passam a `device`.
- **`AuthContext.tsx`** — logout apaga os rascunhos `device` (não ficam para o próximo usuário do aparelho).

**Migration Prisma**: não. **Breaking**: não.

### Added — api 0.92.0 · app 0.113.0 — ordem de envio dos grupos e intervalo zerado no gerador

#### api

- **`offer_destinations.position`** / **`PrismaOfferGeneratorConfigRepository.ts`** — ordem dos grupos persistida e lida por posição (antes `createdAt`, indefinida). Intervalo 0–3600 s (`OfferGeneratorConfigUseCases.ts`, `offer.schema.ts`).

#### app

- **`OfferGroupOrderList.tsx`** (novo) / **`ConfigConfirmStep.tsx`** — passo Confirmar lista os grupos numerados (uma lista por sessão) com "Enviar antes"/"Enviar depois" e remover, como os grupos de disparo do monitoramento; grupo sem permissão de postar fica na lista com o selo.
- **`OfferConfigWizard.tsx`** — `moveGroup` troca com o vizinho da mesma sessão no rascunho persistido.
- **`offerConfig.ts`** / **`strings.ts`** — intervalo a partir de 0 ("Sem pausa"); termômetro de risco mantém a escala a partir de 1 min (`INTERVAL_RISK_FLOOR_SECONDS`).

**Migration Prisma**: sim. **Breaking**: não.

### Added — app 0.112.0 — preço mensal fixo por modelo de IA

#### app

- **`PricesTab.tsx` / `rules.ts` / `strings.ts`** — seletor "Por token" × "Mensal fixo" por modelo de IA em Custos › Preços; no mensal só "US$/mês", com o modo no diff da confirmação.

### Added — app 0.111.0 — rótulo "Worker N" e instâncias encerradas recolhidas

Tabela "Instâncias do worker" (`/admin/workers/usage`): vivas como "Worker 1", "Worker 2"… pela ordem de início; processos do deploy anterior numa seção recolhida no fim. Só painel, sem banco e sem mudança na API. Doc: `docs/ops-metricas.md`.
**Migration Prisma**: não. **Breaking**: não.

#### Frontend (app/) — `opsMetrics`

- **`rules.ts`** (`instanceFirstSeen`, `isEndedWorkerInstance`, `groupWorkerInstances`, `workerInstancesSection`) — o batimento não traz horário de início, então a ordem vem da 1ª vez vista na série de Servidores (desempate pelo sufixo; sem série no fim). Encerrada = sem batimento, com amostra, e fora da amostra mais recente (> 1 min) ou com adoção ligada (outra instância com batimento) sem ter acabado de aparecer (a do último balde é tratada como "subindo"). Antes elas apareciam como "Sem batimento" com "visto há 4 minutos" entre as vivas.
- **`WorkerInstancesTable.tsx`**, **`strings.ts`** — 1ª coluna "Worker N"; sufixo + id completo só no tooltip (hover e foco, `describeChild`). Seção "Encerradas recentemente (N)" (botão com `aria-expanded`, aberto/fechado em `usePersistedState('workers.usage.endedInstancesOpen')`, escopo `tab`), chip "Encerrada" no lugar de "Sem batimento", linhas pelo sufixo, sem numeração.
- **`UsageTab.tsx`** — passa as séries de Servidores para `workerInstancesSection`.

### Added — api 0.90.0 · app 0.110.0 — custos por cliente e histórico (P3)

Custo por cliente (compartilhado + IA da plataforma), fechamento mensal congelado pelo job e histórico de 12 meses. Rotas novas `GET /api/admin/costs/tenants?month=&plan=&cursor=` (cursor keyset assinado, 400 `INFRA_COST_CURSOR_INVALID`) e `GET /api/admin/costs/history`, só super admin e só tabelas locais. Doc: `docs/custos-infraestrutura.md`.
**Migration Prisma**: sim (`create_infra_cost_months`: `infra_cost_months`, `infra_cost_month_tenants`). **Breaking**: não.

#### Backend (api/) — `metrics`

- **`PrismaInfraCostUsageReader.ts`**, **`infraCostCalculator.ts`** — IA da plataforma (`ai_usage_logs`, `source = PLATFORM`, `success`) × `aiModelPrices`; avisos `model_without_price` e `ai_tokens_missing` (token nulo nunca vira 0).
- **`CloseInfraCostMonthUseCase.ts`**, **`InfraCostSnapshotJob.ts`**, **`PrismaInfraCostSnapshotRepository.ts`**, **`fxRate.ts`** — fechamento no dia 1 depois da banda e do build (força às 23:00 UTC com `usage_incomplete`), recuperação até 12 meses, cotação por `closingMethod` com `fx_fallback`; Σ tenants + não rateado + fora do rateio = total.
- **`ListInfraCostTenantsUseCase.ts`**, **`infraCostTenantCursor.ts`**, **`GetInfraCostHistoryUseCase.ts`**, **`PrismaInfraCostReportReader.ts`**, **`infraCosts.routes.ts`** — lista por cliente (aberto por nome, fechado por total) e histórico; `statement_timeout` 2 s → 503.
- **`GetInfraCostSummaryUseCase.ts`**, **`infraCostsContainer.ts`**, **`infraCostsPresenter.ts`**, **`infraCosts.schema.ts`** — resumo de mês fechado lê a conta e a cotação congeladas (`infra_cost_months.totals.calculation`) com `closed: true`; antes recalculava com os preços atuais e divergia do histórico e da lista por cliente. Nos outros casos `closed: false`.

#### Frontend (app/) — `infraCosts`

- **`TenantsTab`**, **`HistoryTab`**, **`AdminCostsPage.tsx`**, **`rules.ts`** (`tenantMarginCost`) — abas Por cliente (margem por cliente, filtro de plano persistido) e Histórico.
- **`CostFiltersBar.tsx`**, **`HistoryChart.tsx`** — barra de filtros (mês, base, plano) compartilhada pelas abas e gráfico do histórico por plano.
- **`useCostTenants.ts`**, **`useCostHistory.ts`**, **`adminCosts.service.ts`** — leitura da lista por cliente (cursor opaco devolvido pela API) e do histórico pelo serviço HTTP centralizado.
- **`planSlug.ts`** (`toDomainPlanSlug`) — filtro de plano do painel convertido para o slug do domínio.
- **`paths.ts`**, **`AppRoutes.tsx`** — rotas das abas Por cliente e Histórico.
- **`types.ts`** — `closed?` no resumo (mês fechado com valores congelados).
- **`privacyFlags.ts`** — flag `costs.tenantName`: nome do cliente com `Blurred`.

### Added — api 0.89.0 · app 0.109.0 — custos proporcionais ao tempo (P2)

A P1 só tinha a foto do momento × mês cheio. Agora o job horário `InfraCostSnapshotJob` (só no `worker`, flag `INFRA_COST_SNAPSHOT_ENABLED` default `false`) grava plano, instâncias e disco de cada recurso da Render, sessão-hora e contratadas por tenant, banda e build medidos e a cotação PTAX do BCB (SGS e última gravada como fallback, uma nova tentativa 1 h depois). O resumo soma o mês hora a hora, projeta o mês cheio (margem do mês corrente projetada) e ganha seletor de mês e a leitura por sessão-hora. Nenhuma rota chama a Render nem o BCB. Doc: `docs/custos-infraestrutura.md`.
**Migration Prisma**: sim (`create_infra_cost_snapshots`). **Breaking**: não (campos novos na resposta).

#### Backend (api/) — `metrics`

- **`InfraCostSnapshotJob.ts`**, **`processJobs.ts`**, **`server.ts`** — tick de 5 min sob lease `infra-cost-snapshot`; hora gravada uma vez (tudo ou nada nos recursos), banda, build diário, cotação diária, retenção de 400 dias.
- **`RenderInfraResourcePlanReader.ts`**, **`infraCostRenderResources.ts`** — plano, instâncias, disco, banda e deploys pela API da Render; env `INFRA_COST_RENDER_RESOURCES` (`chave=id`, entrada inválida ignorada sem logar o id).
- **`BcbPtaxFxRateSource.ts`**, **`BcbSgsFxRateSource.ts`**, **`fxRate.ts`**, **`infraFxFetchState.ts`** — PTAX → SGS → última (`last_known`), estado em `platform_settings["infra_fx_fetch_state"]`.
- **`infraCostCalculator.ts`**, **`PrismaInfraCostUsageReader.ts`**, **`GetInfraCostSummaryUseCase.ts`** — `basis: 'hours'`, projeção, sessão-hora, capacidade ociosa, avisos `missing_hours`, `plan_without_price`, `config_drift`; `?month=` para meses com dado.

#### Frontend (app/) — `infraCosts`

- **`SummaryTab.tsx`**, **`useCostSummary.ts`**, **`rules.ts`**, **`strings.ts`** — seletor de mês e de base (persistidos), workspace medido, margem projetada no mês corrente, avisos com atalho para Preços.
- **`PricesTab.tsx`** — Switch "Buscar a cotação no Banco Central" (`fx.auto`) no lugar do chip "Em breve", com a dica PTAX 1×/dia após 13h30 de Brasília → SGS → última; a cotação manual continua valendo sobre a automática.
- **`SummaryTab.tsx`**, **`costParts.tsx`** — margem negativa legível no escuro (tom clareado, ≥ 4,5:1 testado), quantidade medida por hora com 2 casas, mês sem dado com "Voltar ao mês atual", "Por tenant" mostra o projetado usado na margem, ociosidade marcada "Fora do rateio", até 3 cartões por linha em telas de 1200–1535 px.

### Added — api 0.88.0 · app 0.108.0 — custos da infraestrutura (P1)

Ninguém sabia quanto custa uma sessão, um cliente ou um plano. Nova página do super admin `/admin/costs` (seção Plataforma): custo mensal por serviço da Render, workspace (banda e build), e-mail, R2, rateio por sessão e por plano e margem bruta de infraestrutura contra a vitrine. Preços em USD editáveis em `/admin/costs/prices`; valores em USD e BRL com cotação manual (automática na P2). Foto do momento: instâncias do worker pelas amostras do coletor, sessões pela capacidade por plano. Nenhuma rota chama a Render. Doc: `docs/custos-infraestrutura.md`.
**Migration Prisma**: sim (`add_audit_action_infra_costs`, valor novo no enum de auditoria). **Breaking**: não.

#### Backend (api/) — `metrics`

- **`infraCostSettings.ts`** — `InfraCostSettings` em `platform_settings["infra_costs"]`, parse com erro por `field`, valores iniciais (US$ 120,25 com 1 worker).
- **`infraCostCalculator.ts`**, **`fxRate.ts`** — conta pura: item, armazenamento, workspace, plano vizinho, marginal por sessão, rateio por contratadas e por conectadas, não alocadas só com amostra recente (`sessions_sample_stale`), total parcial, avisos.
- **`PrismaInfraCostSettingsRepository.ts`**, **`PrismaInfraCostLiveReader.ts`**, **`infraCostReadTimeout.ts`** — 409 por `expectedUpdatedAt`; instâncias atuais do worker em 15 min; `statement_timeout` → 503 `INFRA_COST_READ_UNAVAILABLE`.
- **`Get/UpdateInfraCostSettingsUseCase.ts`**, **`GetInfraCostSummaryUseCase.ts`**, **`infraCosts.routes.ts`** — `GET`/`PUT /admin/costs/settings` (auditoria `INFRA_COST_SETTINGS_CHANGED`) e `GET /admin/costs/summary` (só o mês corrente).

#### Frontend (app/) — `infraCosts`, `navigation`, `workersAdmin`

- **`AdminCostsPage.tsx`**, **`SummaryTab.tsx`**, **`useCostSummary.ts`** — cartões, serviços, workspace, por plano com margem mensal e anual (sempre pela base contratadas), avisos, USD e BRL; 503 `INFRA_COST_READ_UNAVAILABLE` com estado próprio "tente de novo" (sem auto-retry).
- **`PricesTab.tsx`**, **`PricesConfirmDialog.tsx`**, **`useCostSettings.ts`** — edição com diff, erro por campo, rascunho persistido, 409 recarrega; cotação automática sem Switch, linha de status com chip "Em breve" (na P2 vira Switch); `key` só de dígitos recusada (também na API).
- **`rules.ts`**, **`strings.ts`**, **`types.ts`**, **`adminCosts.service.ts`** — formatação USD/BRL, `planMargin` com `PLAN_CATALOG` (preço nunca vai à API).
- **`navigation/model.ts`**, **`CapacityTab.tsx`**, **`supportChat/routes.ts`** — item "Custos", link "Ver custos", `/admin/costs/prices` em `SUPPORT_CHAT_HIDDEN_PATHS` (ação fixa no canto).

### Added — api 0.87.0 · app 0.107.0 — instâncias do worker no consumo

Com o worker em réplicas, a aba Consumo só mostrava a pior instância. `GET /admin/ops/metrics/latest` passa a devolver `workerInstances` (CPU/RAM da Render casados com o batimento pelo sufixo da instância no `workerId`) e o painel ganha a tabela "Instâncias do worker" e a alternância "Pior instância" × "Por instância" nos gráficos de Servidores. Doc: `docs/ops-metricas.md`.
**Migration Prisma**: não. **Breaking**: não (campo novo na resposta).

#### Backend (api/) — `metrics`

- **`workerInstancesPolicy.ts`** — `matchWorkerInstances` (pura): corte de 2 min da instância atual, casamento por segmento inteiro do host, lados faltantes como `null`.
- **`GetOpsMetricsLatestUseCase.ts`**, **`opsMetricsPresenter.ts`**, **`opsMetrics.schema.ts`** — campo `workerInstances`; sem consulta nova nem chamada à Render.

#### Frontend (app/) — `opsMetrics`

- **`WorkerInstancesTable.tsx`** — tabela por instância (CPU, RAM, sessões/teto, logins, visto há) com tooltips e chips "Sem batimento"/"Sem amostra".
- **`UsageTab.tsx`**, **`rules.ts`** (`seriesByInstance`, `instanceShortName`, `parseWorkerChartView`), **`types.ts`**, **`strings.ts`** — alternância persistida (`workers.usage.workerView`); "Por instância" = uma linha por réplica, mais de 3 = só tabela.

### Added — app 0.106.0 — estado amigável enquanto o sistema atualiza

Durante deploy da API na Render, as abas de `/admin/workers` mostravam só um alerta vermelho ("Não foi possível carregar…" + "Tentar de novo"). Agora, quando a falha é de indisponibilidade (rede/proxy sem resposta, 502, 503, 504; timeout e cancelada não), a tela mostra "Estamos atualizando o sistema" com ilustração leve (rack + engrenagens em SVG próprio, parada com `prefers-reduced-motion`), contagem até a nova tentativa automática (5 s → 10 s → 20 s, teto 30 s; pausa com a aba oculta), "Tentar agora" (não avança a escada) e, após 3 min, aviso para chamar o suporte, sem desistir. Outros erros seguem no alerta de antes. Doc: `docs/padrao-ui-painel.md` ("Estado de atualização").

**Migration Prisma**: não. **Breaking**: não. **api**: não muda.

#### Frontend (app/) — `services`, `components`, `hooks`, `workersAdmin`, `opsMetrics`

- **`apiClient.ts`** — `classifyServiceUnavailable`/`isServiceUnavailable`: erro rejeitado leva `serviceUnavailable` (rede/proxy sem resposta, 502/503/504; cancelada, timeout, 4xx e 500 não).
- **`ServiceUpdatingState.tsx`**, **`serviceUpdatingStrings.ts`** — estado compartilhado (ilustração, textos, contagem, `aria-live="polite"` só no título/"ainda atualizando (tentativa N)", aviso de demora após 3 min por `setTimeout` único da montagem, Tooltip no "Tentar agora").
- **`useAutoRetry.ts`** — backoff com um `setTimeout` por vez (sem `setInterval`), pausa/retoma por `visibilitychange`, relógio local (sem `serverNow()`: a API está fora); "Tentar agora" reinicia o degrau atual.
- **`useWorkerSettings.ts`**, **`useWorkerCapacity.ts`**, **`useWorkerScale.ts`**, **`useAdminWorkers.ts`**, **`useOpsMetrics.ts`** — flag de indisponibilidade da 1ª carga, limpa só quando uma leitura conclui; o tick de 20 s da Ocupação pula enquanto indisponível.
- **`SettingsTab.tsx`**, **`CapacityTab.tsx`**, **`ScaleTab.tsx`**, **`AdminWorkersPage.tsx`** (Ocupação), **`UsageTab.tsx`** — usam o estado novo na indisponibilidade.

### Fixed — app 0.106.0 — deploy não desloga mais quem estava com o token vencido

Request com 401 → `/auth/refresh` respondia 502/sem resposta no deploy → o `catch` vazio engolia e o 401 caía em `clearSessionAndRedirect()`, deslogando com o refresh token ainda válido.

- **`apiClient.ts`** (`classifyRefreshFailure`) — refresh 400/401/404 (inválido, usuário removido) ou sem refresh token desloga. Rede/proxy sem resposta, 408, 429, 502–504 rejeitam com `serviceUnavailable` (`code: SERVICE_UNAVAILABLE`), sem logout. 403 (a API não o devolve no refresh: é proxy/WAF), 500 e outros 5xx, timeout, 200 sem `data.accessToken` e erro fora do HTTP rejeitam erro comum (`code: REFRESH_FAILED`, sem "atualizando" para não ficar em laço), sem logout. A próxima tentativa refaz 401 → refresh.
- **`AuthContext.test.tsx`** — "Sair" limpa a sessão local mesmo com `/auth/logout` falhando (401, refresh falho, rede).
- **`apiClient.ts`** — 401 tardio de pedido que saiu com token antigo, já renovado por outro, repete com o token atual sem novo `/auth/refresh`.

#### Revisão (mesma versão)

- **`workerInstancesPolicy.ts`** — batimento vivo (≤ 90 s) de instância sem amostra atual aparece como "Sem amostra" (instância nova ou saindo de deploy); nunca descartado por sufixo, para nenhuma sessão sumir da tela.
- **`WorkerInstancesTable.tsx`** — a11y: Tooltips com `describeChild` e foco por teclado, limiar por ícone + rótulo (número em `text.primary`), skeleton com `role="status"`, alvo de toque de 44 px no xs; coluna fixa com separação só ao rolar; ordem por nome e marcador com a cor da série; carregando/erro (com "Tentar de novo")/vazio dentro do card. Vazio distingue "Nenhuma instância online agora" de worker não configurado.
- **`chartColors.ts`** — paleta `instances` própria (sem o azul da API nem o laranja do Postgres) para "Por instância"; nota e unidade "% do limite da instância" nos cards de CPU e Memória.
- **`EmptyState.tsx`** (compartilhado) — descrição em `text.secondary` (contraste de `text.disabled` era ~2,2:1).

### Fixed — app 0.107.0 — KPI do consumo coerente quando a leitura atual falha

- **`rules.ts`** (`statusFor`), **`StatusChip.tsx`**, **`types.ts`**, **`strings.ts`**, **`UsageTab.tsx`** — com `/latest` em erro, o KPI que tem valor da série mostrava o valor junto de "Sem dados". Agora mostra o chip neutro "Dado da série" (`seriesOnly`); sem valor segue "—" + "Sem dados".

### Added — api 0.86.0 · app 0.105.0 — worker separado da API no consumo

Na aba Consumo de `/admin/workers`, CPU e RAM do serviço worker (Render) caíam junto com a API. A API passa a classificar como `worker_service` as amostras de `WORKER_SCALER_SERVICE_ID` e das instâncias dele (réplicas novas entram sozinhas); o painel ganha o recurso "Worker". Doc: `docs/ops-metricas.md`.
**Migration Prisma**: não. **Breaking**: não.

#### Backend (api/) — `metrics`

- **`opsMetricsSeriesPolicy.ts`** — `kind` `worker_service` (igual ao id ou prefixo `<id>-`); sem a env, todo `srv-` segue `api`.
- **`GetOpsMetricsSeriesUseCase.ts`**, **`GetOpsMetricsLatestUseCase.ts`**, **`opsMetrics.routes.ts`**, **`opsMetrics.schema.ts`** — id do serviço vindo da env na composição; enum do contrato.
- **`samplerResourceIds.ts`**, **`opsMetricsContainer.ts`** — sampler coleta o `WORKER_SCALER_SERVICE_ID` válido junto com `RENDER_RESOURCE_IDS`, sem duplicar.

#### Frontend (app/) — `opsMetrics`

- **`UsageTab.tsx`** — filtro Recurso com "Worker"; cartões `RAM · Worker`/`CPU · Worker` com a pior instância ("pior de N instâncias" com 2+), como os da API, só com instâncias atuais (amostra até 2 min antes da mais nova; a trocada por deploy fica de fora); gráficos de CPU e Memória com linha Worker separada da API. Cartões em 4 por linha no desktop.
- **`rules.ts`** (`currentValues`, `resourceCount`), **`types.ts`**, **`strings.ts`**, **`chartColors.ts`** — tipo, textos e 3ª cor categórica.

### Fixed — api 0.85.1 — jobs de sessão só no processo dono

O 1º worker subiu ao lado da api `all`, pegou envios de oferta de sessões da api e falhou com `SESSION_NOT_CONNECTED` (incidente de 2026-11-11; worker suspenso). Todo job que usa a engine agora só trabalha com sessões cujo lease vivo é do próprio processo (ou sem dono vivo); com um processo só, nada muda. Doc: `docs/arquitetura-escala.md` §3.3/§5.1, `docs/fila-de-envio.md` §2.2. Spec: `.specs/features/owner-scoped-jobs/`.
**Migration Prisma**: não. **Breaking**: não.

#### Backend (api/) — `campaigns`, `link-rotation`, `sessions`

- **`PrismaOfferDispatchRepository.ts`** — claim exclui envio de sessão com lease vivo de outro processo (anti-join, relógio UTC do lease).
- **`LinkRotationMemberSyncJob.ts`**, **`PrismaLinkRotationMemberSyncStore.ts`** — lease por processo `link-rotation-member-sync:<workerId>`; só grupos das próprias sessões; limpeza de leases vencidos há 1 dia.
- **`TenantSuspendedSessionListener.ts`**, **`InactiveTenantSessionDisconnector.ts`**, **`PrismaSessionRepository.ts`** — suspensão não toca sessão de outro dono (`markDisconnectedUnlessLeasedElsewhere`).
- **`InactiveTenantSessionSweepJob.ts`**, **`processJobs.ts`** — varredura `inactiveTenantSweep` (`worker`/`all`, 30 s) das sessões locais de tenant ≠ `ACTIVE`.
- **`sessionBootOrder.ts`**, **`server.ts`** — keeper do lease antes do bootstrap das sessões.

Pendência conhecida: `claimDue` compara `notBefore` (sem fuso) com `timestamptz`; latente com o banco em UTC.

### Added — api 0.85.0 · app 0.104.0 — subida automática dos workers

Subir réplica dependia de alguém ver o alerta e clicar. Com `scalerMode = auto`, o `WorkerAutoscalerJob` pede +1 réplica quando a ocupação fica alta por tempo sustentado ou há sessão aguardando vaga; nunca reduz. Doc: `docs/workers-escala.md` (Automático). Spec: `.specs/features/worker-scaling/` (WSCALE-14..16, 19; fase P4).
**Migration Prisma**: não. **Breaking**: não. **Kill switch**: `scalerMode` ≠ `auto` (padrão) e `WORKER_SCALER_ENABLED=false`.

#### Backend (api/) — `sessions`

- **`WorkerAutoscalerJob.ts`**, **`processJobs.ts`**, **`server.ts`** — tick 60 s sob lease `worker-autoscaler` (`worker`/`all`); +1 pelo `ScaleWorkersUseCase` (intervalo mínimo, teto `maxReplicas`, evento); sustentado pelas amostras do banco; recusa 1×/h por código; limpeza de 180 dias 1×/24 h.

#### Frontend (app/) — `workersAdmin`

- **`ScaleTab.tsx`**, **`rules.ts`**, **`strings.ts`** — cartão "Escala automática" com o modo e a última decisão automática (do histórico, motivo e recusa traduzidos).
- **`SettingsTab.tsx`**, **`useWorkerSettings.ts`** — ajuda sem "ainda sem efeito"; chip "sem efeito por enquanto" só com o escalador `not_configured`.

#### Fixed (revisão da P4)

- **`WorkerAutoscalerJob.ts`** — sustentado recomeça após cada subida; sem adoção não consulta a Render (`ADOPTION_DISABLED` 1×/h); intervalo e teto antes de ler a Render; recusas sempre 1×/h por código.
- **`workerAdmin.routes.ts`** — `GET /admin/workers/scale` com `lastAutoEvent`.
- **`rules.ts`**, **`useWorkerScale.ts`**, **`ScaleTab.tsx`**, **`strings.ts`** — cartão usa `lastAutoEvent` (fallback `lastEvent`) e relê o histórico quando o `lastEvent` muda; chip "Ligada" só com escalador pronto e adoção; textos do coletor e do intervalo corrigidos.
- **`WorkerAutoscalerJob.ts`**, **`PrismaSessionAdoptionRepository.ts`** — aguardando só conta pedido posterior à última subida (`requestedAfter`); no teto, lê as réplicas ao vivo antes de recusar (1×/h).
- **`WorkerAutoscalerJob.ts`** — no teto, a leitura ao vivo das réplicas usa lease próprio de 5 min (`worker-autoscaler:ceiling-check`, ≤ 12/h) separado da recusa (1×/h, sempre após a leitura): redução fora do painel é vista em ≤ 5 min, não em até 1 h.
- **`strings.ts`**, **`ScaleTab.tsx`** — motivo `auto: adoption_disabled` traduzido; recusa 0/0 sem seta ("—").

### Added — api 0.84.0 · app 0.103.0 — escala dos workers por decisão do super admin

Escalar réplicas do worker só pelo painel da Render, sem regra de capacidade nem rastro. `/admin/workers/scale` pede a escala com regras (modo, adoção, faixa, intervalo, capacidade na redução), evento antes da chamada e auditoria. Doc: `docs/workers-escala.md` (Escala). Spec: `.specs/features/worker-scaling/` (WSCALE-09, 11..14, 19; fase P3).
**Migration Prisma**: sim (`20261111150000_create_worker_scale_events`). **Erros novos**: sim (`SCALER_*`, `SCALE_*`, `ADOPTION_DISABLED`). **Breaking**: não. **Kill switch**: `WORKER_SCALER_ENABLED=false` por default; ligar (no `http` e no `worker`, com `WORKER_SCALER_SERVICE_ID` e `RENDER_API_KEY`) só após o T25.

#### Backend (api/) — `sessions`

- **`IWorkerScaler.ts`**, **`RenderWorkerScaler.ts`**, **`workerScaler.ts`** — adaptador Render (timeout 5 s, `Retry-After`, recusa com disco/autoescala nativa); sem as envs, `not_configured`.
- **`ScaleWorkersUseCase.ts`**, **`RequestWorkerScaleUseCase.ts`** — regras de WSCALE-12, idempotência por `requestId`, `requested` → `succeeded`/`failed`, recusa `rejected`, sem retry.
- **`PrismaWorkerScaleEventRepository.ts`**, **`workerAdmin.routes.ts`**, **`WorkerScalerStateCache.ts`** — `worker_scale_events`; `GET`/`POST /admin/workers/scale` (estado em cache de 30 s) e `GET /admin/workers/scale/events` sem ator.

#### Frontend (app/) — `workersAdmin`

- **`ScaleTab.tsx`**, **`ScaleConfirmDialog.tsx`**, **`useWorkerScale.ts`** — aba Escala: estado, subir/reduzir com motivo, contagem do intervalo, histórico.

#### Fixed (revisão da P3)

- **`ScaleWorkersUseCase.ts`**, **`PrismaWorkerScaleEventRepository.ts`** — intervalo rechecado e `requested` gravado sob advisory lock (`recordRequestedIfIdle`): dois pedidos com `requestId` diferentes não escalam juntos.
- **`ScaleWorkersUseCase.ts`** — mesmo `requestId` com outro alvo/motivo/ator → 409 `REQUEST_ID_REUSED`; erro desconhecido → 503 `SCALE_REQUEST_FAILED` sem a mensagem original; falha de escrita depois do `scaleTo` aceito responde sucesso com `warn`.
- **`WorkerScalingErrors.ts`**, **`RenderWorkerScaler.ts`**, **`app/corsPolicy.ts`** — 429 `SCALER_RATE_LIMITED` com `meta.retryAt` → header `Retry-After`, exposto no CORS para o painel.
- **`RequestWorkerScaleUseCase.ts`** — motivo 3–200 depois do `trim` (400 `INVALID_SCALE_REASON`); cache do estado invalidado também em erro.
- **`PrismaWorkerScaleEventRepository.ts`**, **`IWorkerScaleEventRepository.ts`**, **`ScaleWorkersUseCase.ts`** — replay concorrente: dois `POST` simultâneos com o mesmo `requestId` faziam o segundo cair no intervalo mínimo (409 + `rejected` espúrio). Sob o lock e antes do intervalo, `recordRequestedIfIdle` procura o `requestId` e devolve `{ existing }`; o use case aplica o replay estrito (replay ou `REQUEST_ID_REUSED`). Texto truncado por code point (`truncateText`; nunca parte emoji).
- **`workerAdmin.schema.ts`**, **`RequestWorkerScaleUseCase.ts`** — o schema media 3–200 antes do `trim` e recusava motivo válido com espaços nas pontas; agora só barra vazio e > 1000, e o use case mede 3–200 após o `trim`, por code point (`Array.from`).
- **`RenderWorkerScaler.ts`** — `getState`: erro fora de `AppError` vira `unavailable/upstream` (nunca relança cru).
- **`useWorkerScale.ts`**, **`ScaleTab.tsx`** — com rascunho existente, "Subir 1"/"Reduzir 1" reabriam o alvo antigo com "Reenviar": alvo clicado diferente substitui o rascunho (motivo vazio, `requestId` novo), igual reabre o mesmo pedido; "Revisar" e "Escolher alvo" reabrem o rascunho. A reabertura automática só é consumida pela 1ª leitura `ready`.
- **`useWorkerScale.ts`**, **`strings.ts`** — replay de evento ainda `requested` (resultado não confirmado) deixa de ser sucesso: aviso próprio ("em andamento ou interrompido; confira o histórico") e o rascunho fica.
- **`PrismaWorkerScaleEventRepository.ts`**, **`IWorkerScaleEventRepository.ts`**, **`useWorkerScale.ts`**, **`strings.ts`** — timeout/5xx/falha inesperada no `scaleTo` (`failed` incerto) passa a contar para o intervalo mínimo e o painel diz que não dá para confirmar se o provedor aplicou (antes: "Nada foi alterado" e `requestId` novo, podendo somar réplicas); não reabre o pedido e relê o estado.
- **`RenderWorkerScaler.ts`**, **`WorkerScalingErrors.ts`**, **`ScaleWorkersUseCase.ts`**, **`rules.ts`** — timeout/5xx no `GET` que o `scaleTo` faz antes do `POST` era tratado como incerto e segurava o intervalo sem pedido algum ter saído. `ScalerUnavailableError.phase` (`read`/`write`); a leitura grava `SCALER_UNAVAILABLE:read_<motivo>` (fora das incertas, sem `meta.uncertain`) e o painel diz "nada foi alterado". `lastSucceededAt` → `lastCooldownStartAt`. Paridade da lista de incertas painel × API coberta por teste.
- **`RenderWorkerScaler.ts`**, **`WorkerScalingErrors.ts`**, **`rules.ts`**, **`strings.ts`** — 400/409/422 do `POST /scale` viravam `upstream` (incerto, contavam no intervalo). Outro 4xx vira `rejected_by_provider` (fora das incertas) e o painel diz "O provedor recusou o pedido. Nada foi alterado."; só 5xx, timeout e rede no POST são incertos.

### Added — api 0.83.0 · app 0.102.0 — capacidade dos workers e métricas de sessões

Sem número para decidir teto e réplicas, e sem alerta de ocupação com a adoção desligada. O coletor grava a ocupação de sessões do cluster; `/admin/workers/capacity` mostra contratado por plano × instalado, MB por sessão e teto sugerido. Doc: `docs/workers-escala.md` (Capacidade). Spec: `.specs/features/worker-scaling/` (WSCALE-07..10, 17, 19; fase P2).
**Migration Prisma**: não. **Erros novos**: não. **Breaking**: não. **Depende de**: `OPS_METRICS_SAMPLER_ENABLED` (sem amostra a aba mostra "sem amostra").

#### Backend (api/) — `metrics`, `sessions`

- **`SessionsOccupancySource.ts`**, **`OpsMetric.ts`**, **`OpsMetricsSamplerJob.ts`** — `sessions_connected/pending_login/awaiting/capacity` coletadas a cada tick (60 s) e gravadas como média de 5 min, com ou sem adoção.
- **`opsAlertPolicy.ts`** — alerta `session_occupancy` só sem adoção (só log, dedupe de 30 min).
- **`capacityPlan.ts`**, **`PrismaWorkerCapacityReader.ts`**, **`GetWorkerCapacityUseCase.ts`**, **`workerAdmin.routes.ts`** — `GET /admin/workers/capacity`: por plano e do cluster, teto sugerido = 0,7 × limite ÷ MB por sessão.

#### Frontend (app/) — `workersAdmin`

- **`CapacityTab.tsx`**, **`useWorkerCapacity.ts`**, **`rules.ts`** — aba Capacidade: cartões, tabela por plano com "cabem mais N clientes", série de 7 dias.
- **`SettingsTab.tsx`**, **`useWorkerSettings.ts`** — confirmação reforçada do teto só acima do sugerido ou sem amostra.

#### Fixed (revisão da P2)

- **`GET /admin/workers/capacity`** — campo novo `cluster.stale` (última amostra há mais de 10 min).
- **`SessionsOccupancySource.ts`** — `countAwaitingCapacity(…, { statementTimeoutMs })` com teto de 2 s; falha dela omite só `sessions_awaiting` do tick, sem derrubar as outras métricas.
- **`PrismaWorkerCapacityReader.ts`** — entitlement string só é limite com `^\s*[0-9]{1,9}(\.[0-9]+)?\s*$`; outra string = ilimitado na aba (difere de `CreateSessionUseCase`).
- **`opsAlertPolicy.ts`** — alerta `session_occupancy` em percentual (0–100).
- **`useWorkerSettings.ts`** — medição com timeout de 8 s no painel (não trava "Revisar e salvar").
- **`SettingsConfirmDialog.tsx`**, **`useWorkerSettings.ts`**, **`CapacityTab.tsx`**, **`strings.ts`**, **`types.ts`** (revisão) — reduzir o teto acima do sugerido usa título neutro e texto de redução (antes "pode derrubar um worker"); `suggestedState` (`loading|ready|unavailable`) segura "Revisar e salvar" em "Carregando medição…" enquanto a medição chega; ajuda da Capacidade por modo (`enforced`); aviso de coletor parado com `cluster.stale`; "Cabem mais" explicado como projeção isolada por plano.
- **`aggregateOpsMetrics.ts`** — `sessions_capacity` gravada pelo último valor da janela (amostras anteriores são médias; a série de 7 dias mistura os dois na transição); todo gauge/counter agregado grava `meta.agg` (`'avg'` | `'last'`).
- **`opsAlertPolicy.ts`** — `metric` do alerta de ocupação agora `sessions_occupancy_pct`.
- **`useWorkerSettings.ts`** — aviso de teto abaixo da ocupação só com batimentos (sessões do worker mais ocupado); sem batimento não há aviso.
- **`rules.ts`**, **`CapacityTab.tsx`**, **`supportChat/routes.ts`** — planos na ordem do catálogo; botão de suporte oculto em `/admin/workers/capacity`.

### Added — api 0.82.0 · app 0.101.0 — configuração de escala dos workers em banco

Teto de sessões por worker e limiares de alerta eram env lida no boot (mudar = redeploy, derruba sessões). Agora o super admin ajusta em `/admin/workers/settings`; vale em todas as réplicas em até 30 s. Sem linha salva, nada muda. Doc: `docs/workers-escala.md`. Spec: `.specs/features/worker-scaling/` (WSCALE-01..07, 19; fase P1).
**Migration Prisma**: sim (1, aditiva: `20261111140000_add_audit_action_worker_scaling`, enum `AuditAction`, aplicada no boot pela Render). **Erros novos**: `INVALID_WORKER_SCALING_SETTINGS` (400, `meta.field`) e `WORKER_SCALING_SETTINGS_CONFLICT` (409). **Breaking**: não. **Limite**: teto só aplicado com `WORKER_ADOPTION_ENABLED=true` (`enforced`).

#### Backend (api/) — `sessions`

- **`workerScalingSettings.ts`** — faixas, defaults (env como valor inicial) e origem `default|saved` por campo.
- **`PrismaWorkerScalingSettingsRepository.ts`**, **`RefreshingWorkerScalingSettingsProvider.ts`** — `platform_settings.worker_scaling` com concorrência por `updatedAt`; provider síncrono com refresh 30 s que mantém o último valor bom.
- **`CapacityLimitedLeaseGate.ts`**, **`sessionLeaseContainer.ts`**, **`sessionAdoptionContainer.ts`**, **`roleComposition.ts`**, **`WorkerHeartbeatJob.ts`**, **`WorkerCapacityAlertJob.ts`**, **`server.ts`** — teto e limiares lidos do provider a cada uso.
- **`Get/UpdateWorkerScalingSettingsUseCase.ts`**, **`workerAdmin.routes.ts`** — `GET`/`PUT /admin/workers/settings` com auditoria `WORKER_SCALING_SETTINGS_CHANGED`.

#### Frontend (app/) — `workersAdmin`

- **`SettingsTab.tsx`**, **`SettingsConfirmDialog.tsx`**, **`useWorkerSettings.ts`**, **`rules.ts`**, **`AdminWorkersPage.tsx`** — aba Configuração: faixa e ajuda por campo, diff antes de salvar, valor digitado para mudar o teto, aviso abaixo da ocupação e "sem efeito" sem adoção, rascunho persistido.

### Added — api 0.81.0 · app 0.100.0 — link de afiliado sempre do tenant

Gerador, Página de Ofertas e Story recusavam link de outro afiliado e a Shopee passava o link colado sem conferência. Agora aceitam qualquer link do produto e o link sai sempre com a conta do tenant. Doc: `docs/gerador-de-ofertas.md` ("Link do tenant"). Spec: `.specs/features/tenant-affiliate-link/` (TLINK-01..24).
**Migration Prisma**: não. **Erros novos**: `AFFILIATE_CREDENTIAL_REQUIRED`, `OFFER_LINK_REBUILD_FAILED`, `OFFER_TEXT_FOREIGN_LINK` (422) e `STOREFRONT_OFFER_LINK_UNVERIFIED` (409). **Breaking**: `OFFER_LINK_NOT_OWNED`/`OFFER_LINK_NOT_AFFILIATE` removidos; link não verificado deixa de passar; loja sem credencial bloqueia; Shopee sem Open API aprovada deixa de gerar oferta; resposta da geração com `linkRebuilt`.

#### Backend (api/) — `campaigns`, `storefront`, `offer-story`

- **`TenantAffiliateLinkComposer.ts`**, **`BuildTenantAffiliateLinkUseCase.ts`** — núcleo do link do tenant extraído do builder do monitoramento (resultado do monitoramento idêntico); sem `markRejected` nem log de URL.
- **`ResolveAffiliateProductUseCase.ts`**, **`shouldKeepPastedLink.ts`**, **`isShortLink.ts`** — mantém só o link curto oficial já do tenant (Amazon sempre reescrita), senão recria nos 4 marketplaces; `resolveState` nos 4; allowlist do link devolvido; etiqueta vinculada do ML mantida; `linkRebuilt`.
- **`GenerateOfferUseCase.ts`**, **`offersContainer.ts`**, **`offer.schema.ts`**, **`rateLimitPresets.ts`**, **`offer.routes.ts`** — resolvedor do container, `linkRebuilt` no envelope, 60/h por tenant em `POST /campaigns/offers`.
- **`UpdateOfferUseCase.ts`**, **`findForeignMarketplaceLinks.ts`**, **`extractUrls.ts`** — texto editado com link de marketplace acrescentado → `OFFER_TEXT_FOREIGN_LINK`.
- **`pickPreviewUrl.ts`** — prévia só com o `affiliateUrl`.
- **`ExtractStorefrontOfferUseCase.ts`**, **`storefrontContainer.ts`**, **`storefront.routes.ts`**, **`SetStorefrontOfferStatusUseCase.ts`** — vitrine sem troca própria da Shopee, `linkRebuilt` na criação, item legado não verificado não publica.
- **`RenderOfferStoryUseCase.ts`**, **`offerStory.schema.ts`** — story devolve `linkRebuilt`; erros com o status original.

#### Frontend (app/) — `affiliateLinks`, `offers`, `storefront`, `offerStory`

- **`features/affiliateLinks/`** (`linkErrors.ts`, `strings.ts`, `ConnectStoreAction.tsx`, `LinkRebuiltNotice.tsx`) — textos por loja, botão "Conectar <loja>" com `returnTo` e aviso "Link recriado com a sua conta".
- **`OfferGeneratorForm.tsx`**, **`offerErrors.ts`**, **`OfferResultPanel.tsx`** — campo "Link do produto", sem aviso fixo da Shopee, aviso de recriado.
- **`AddOfferCard.tsx`**, **`useStorefrontPage.ts`**, **`storefrontForm.ts`** — erro com ação de conectar e aviso ao adicionar.
- **`ProductStep.tsx`**, **`ResultStep.tsx`**, **`productForm.ts`** — story aceita link de outro afiliado e avisa.

### Added — api 0.80.0 · app 0.99.0 — várias etiquetas do Mercado Livre por plano

Link do ML com etiqueta da própria conta (não `in_use`) era recusado como de terceiro. Doc: `docs/integracoes-credenciais-afiliado.md` ("Várias etiquetas do Mercado Livre"). Spec: `.specs/features/tenant-affiliate-link/` (TLINK-28..39).
**Migration Prisma**: sim (1, aditiva: `20261111130000_add_affiliate_account_identifiers_and_ml_tags_entitlement`, aplicada no boot pela Render). **Erros novos**: `AFFILIATE_IDENTIFIER_NOT_LINKED` (422) e `PLAN_LIMIT_REACHED` com `meta.key = mercado_livre_affiliate_tags` (403).

#### Backend (api/) — `tenants`, `integrations`, `extension`, `campaigns`

- **`entitlementKeys.ts`**, **`planPresets.ts`**, **`affiliateIdentifierLimit.ts`** — chave `mercado_livre_affiliate_tags` (LITE 1, PRO 2, MAX 10; ausente = 1).
- **`schema.prisma`** + migration — colunas `accountIdentifiers`/`linkedIdentifiers` em `affiliate_credentials`; presets e backfill filtrado pela chave nova.
- **`MercadoLivreAffiliateClient.ts`**, **`extension.routes.ts`**, **`UpsertAffiliateSessionUseCase.ts`**, **`PrismaAffiliateCredentialRepository.ts`** — sync grava a lista da conta e poda vinculadas que saíram; lista nula ou vazia não toca; desconectar zera.
- **`GetAffiliateIdentifiersUseCase.ts`**, **`SetLinkedAffiliateIdentifiersUseCase.ts`**, **`affiliateCredential.routes.ts`** — `GET|PUT /integrations/affiliate-credentials/:provider/identifiers`; listagem com `accountIdentifiers`/`linkedIdentifiers`/`identifierLimit`; Assinatura com uso × limite (`subscriptionLimits.ts`, `PrismaTenantUsageReader.ts`).
- **`ResolveAffiliateProductUseCase.ts`**, **`verifyAffiliateLink.ts`**, **`effectiveLinkedIdentifiers.ts`** — gerador, vitrine e story aceitam etiqueta vinculada efetiva; da conta não vinculada → `AFFILIATE_IDENTIFIER_NOT_LINKED` (com vaga) ou `PLAN_LIMIT_REACHED` (sem vaga). Monitoramento e links gerados usam a principal.

#### Frontend (app/) — `plans`, `linkRotation`, `offers`, `storefront`, `offerStory`, `settings`

- **`PlanCard.tsx`**, **`PlansHero.tsx`**, **`catalog.ts`** — linha de etiquetas do ML no card; selo "PRO+" no ML no banner; `?feature=mercadoLivreTags`.
- **`planUpsell.ts`**, **`PlanLimitBanner.tsx`** — aviso de upgrade lista PRO e MAX para esse limite.
- **`offerErrors.ts`**, **`storefrontForm.ts`**, **`productForm.ts`** — erros novos no gerador, vitrine e story.
- **`BrowserSessionCredentialDialog.tsx`**, **`AffiliateCredentialCard.tsx`**, **`privacyFlags.ts`** — escolha da principal e das vinculadas na tela de credenciais, contador "x de y", flag de privacidade.

### Fixed — api 0.79.1 — link próprio do ML com apelido do perfil ≠ etiqueta volta a ser aceito

#### Backend (api/) — `campaigns`

- **`campaigns/domain/services/verifyAffiliateLink.ts`** — link próprio do Mercado Livre era recusado (`OFFER_LINK_NOT_OWNED`) quando o apelido do perfil diferia da etiqueta (ex.: `/social/sevenclub?matt_word=sevenclub2025`). Causa raiz: `/social/<x>` (apelido do perfil) e `matt_word` (etiqueta) contavam juntos como identificadores de dono; dois valores distintos → `not_owned`, mesmo com `matt_word` = etiqueta do tenant. Em produção 84 de 86 URLs sociais têm apelido ≠ etiqueta. Nova função pura `ownershipIdentifiersOf`: no ML, havendo `matt_word` em qualquer URL (colada ou final), só ele conta; `/social/<x>` vale apenas sem nenhum `matt_word`. Dois `matt_word` distintos seguem `not_owned`; Amazon, Shein e Shopee inalterados; monitoramento não usa a função. Testes em `verifyAffiliateLink.test.ts` e `ResolveAffiliateProductUseCase.test.ts`. Doc: `docs/gerador-de-ofertas.md`.

### Added — api 0.79.0 · app 0.98.0 — recuperação de senha ("Esqueci minha senha")

Não havia caminho sem suporte para quem esquecia a senha ou ficava com o convite vencido. Doc: `docs/recuperacao-de-senha.md`.
**Migration Prisma**: sim (2, aditivas). **Depende da central**: template `RESET_PASSWORD` publicado e liberado para a aplicação antes de publicar o painel.

#### Backend (api/) — `auth`, `integrations`

- **`prisma/schema.prisma`**, migrations **`20261111120000_create_password_reset_requests`** e **`20261111120100_add_audit_action_password_reset_completed`** — tabela `password_reset_requests` (pedido por e-mail/IP, hash do token, validade, uso) e ação de auditoria `PASSWORD_RESET_COMPLETED`.
- **`auth/domain/services/passwordResetRules.ts`** — regras puras: teto 3/h por e-mail e 10/h por IP, link de 1 h, uso único.
- **`auth/application/use-cases/RequestPasswordResetUseCase.ts`** — `POST /auth/password/forgot`: sempre 202, exista ou não a conta; pedido gravado antes de avaliar o teto; busca da conta, token e e-mail sem `await` (tempo de resposta igual); só o hash do token no banco.
- **`auth/application/use-cases/ResetPasswordUseCase.ts`**, **`auth/infrastructure/repositories/PrismaPasswordResetRepository.ts`** — `POST /auth/password/reset/inspect` e `POST /auth/password/reset` (token no corpo, nunca na URL, que vai para o log): consumo atômico do token, grava a senha, invalida os outros links da conta e revoga todos os refresh tokens e sessões da extensão numa transação (linha do usuário travada primeiro); grava `PASSWORD_RESET_OK` e auditoria.
- **`auth/presentation/routes/passwordReset.routes.ts`**, **`auth.routes.ts`**, **`schemas/auth.schema.ts`** — rotas públicas sob `/api/auth/password/*`; erros `PASSWORD_RESET_TOO_MANY_REQUESTS` (429) e `PASSWORD_RESET_INVALID` (404) em `AuthErrors.ts`.
- **`ILoginProtectionRepository.ts`**, **`PrismaLoginProtectionRepository.ts`**, **`LoginGuard.ts`** — evento `PASSWORD_RESET_OK` zera a contagem de falhas e a suspeita do e-mail, como um login limpo.
- **`integrations/infrastructure/email/hubEmailMapping.ts`** — template `RESET_PASSWORD` (`name`, `resetPasswordUrl`, `expiresInHours`).
- Testes: `passwordResetRules.test.ts`, `passwordReset.routes.test.ts`, `PrismaPasswordResetRepository.int.test.ts` (Postgres descartável), `HubEmailSender.test.ts`.

#### Frontend (app/) — `passwordReset`, `login`, `invite`

- **`pages/ForgotPasswordPage.tsx`**, **`pages/ResetPasswordPage.tsx`**, **`features/passwordReset/`**, **`services/passwordReset.service.ts`** — telas `/forgot-password` (confirmação neutra, reenvio após 60 s com `CooldownBar`, 429 com horário, Turnstile quando exigido) e `/reset-password/:token` (link inválido → "pedir novo link"; nova senha; sucesso com "Fazer login").
- **`components/PasswordStrengthMeter.tsx`** — indicador de força extraído do `InvitePage`.
- **`pages/LoginPage.tsx`** — link "Esqueci minha senha" sob o campo de senha, levando o e-mail digitado. **`pages/InvitePage.tsx`** — mesmo link nos estados "senha já criada" e "faça login". **`routes/AppRoutes.tsx`** — rotas públicas.
- Testes: `features/passwordReset/passwordReset.test.tsx`, `pages/login/LoginPage.test.tsx`, `features/invite/InvitePage.test.tsx`.

### Fixed — api 0.78.3 · app 0.97.1 — convite já usado orienta o login

Caso real (2026-11-11): cliente criou a senha, clicou de novo no link do e-mail e viu "Convite inválido" (o link é de uso único); achou que o acesso estava quebrado.

#### Backend (api/) — `users`, `auth`

- **`users/domain/services/inviteAccess.ts`** — `inviteUsability` (função pura): `USABLE` | `ALREADY_ACCEPTED` | `INVALID`; aceito vence expirado. Teste em `inviteAccess.test.ts`.
- **`shared/errors/internal/TeamErrors.ts`** — `InviteAlreadyAcceptedError` (`409 INVITE_ALREADY_ACCEPTED`).
- **`auth/presentation/routes/invite.routes.ts`**, **`users/application/use-cases/AcceptInviteUseCase.ts`** — link já aceito devolve 409 `INVITE_ALREADY_ACCEPTED` em vez de 404 `INVITE_INVALID` (inexistente/expirado seguem 404). Painel antigo trata qualquer erro como inválido: compatível.

#### Frontend (app/) — `invite`

- **`pages/InvitePage.tsx`**, **`features/invite/strings.ts`** — estado "Sua senha já foi criada" com botão "Fazer login" quando a API responde `INVITE_ALREADY_ACCEPTED` (ao abrir e ao enviar). Teste em `features/invite/InvitePage.test.tsx`. Doc: `docs/arquitetura-central-billing.md`, "Primeiro acesso".

### Added — app 0.97.0 — login com compra, primeiro acesso, vídeo e botão de suporte

#### Frontend (app/)

- **`features/platformLinks/links.ts`** — caminhos públicos de compra (`/redirect/comprar-login`) e suporte (`/redirect/suporte`) e id do vídeo de apresentação; compra e suporte passam pelos links de redirecionamento para o super-admin acompanhar os cliques.
- **`pages/LoginPage.tsx`** — bloco "Ainda não é cliente?" com "Comprar agora" e link discreto "Meu primeiro acesso" (→ `/obrigado` com state); ícones migrados para Lucide/`AppIcon`, textos em `LOGIN_COPY`, alvo de 44 px no mostrar senha, folga inferior no mobile para o botão de suporte. Fluxo de login/Turnstile/código inalterado.
- **`pages/login/LoginIntroVideo.tsx`** — vídeo de apresentação em fachada (capa + play; iframe `youtube-nocookie` só após o clique, em Dialog 16:9). Card no painel desktop (`LoginShowcasePanel.tsx`) e linha compacta na faixa mobile (`LoginMobileBanner.tsx`).
- **`features/supportChat/`** — botão flutuante de suporte por WhatsApp montado em `app/App.tsx`, visível logado e deslogado; oculto em `/redirect/*` e `/chat`, elevado em `/monitoring`.
- **`pages/ThankYouPage.tsx`**, **`features/thankYou/strings.ts`** — variante "Primeiro acesso" por router state, três passos numerados, remetente em destaque, atalhos Gmail/Outlook, "Ir para o login" secundário; limpeza da query preserva o state.
- Testes: `pages/login/LoginPage.test.tsx`, `features/supportChat/SupportChatButton.test.tsx`, `features/thankYou/ThankYouPage.test.tsx`.

#### Infra

- **`render.yaml`** — CSP: `frame-src` passa a aceitar `https://www.youtube-nocookie.com` (player do vídeo do login).
- **`render.yaml`** — CSP: `connect-src` volta a listar `https://challenges.cloudflare.com`, como já está no header editado à mão na Render (o arquivo estava atrás; sincronizar o Blueprint derrubaria o Turnstile).

#### Docs

- **`docs/login-apresentacao.md`** (novo), **`docs/pagina-obrigado.md`**, **`AGENTS.md`**.

### Added — app 0.91.0 — aba Consumo em Workers (super admin)

#### Frontend (app/)

- **`pages/admin/AdminWorkersPage.tsx`** — abas Ocupação (`/admin/workers`, conteúdo anterior intacto) e Consumo (`/admin/workers/usage`), aba ativa pela URL; Consumo carregada com `React.lazy` (chunk próprio com `@mui/x-charts` 8.29.3 fixo). Rota nova em `routes/AppRoutes.tsx`; item `admin-workers` do menu casa as duas rotas (`matchPrefix`).
- **`features/opsMetrics/`** — `rules.ts` (status por limiar vindo da API, delta de counter com reinício, alinhamento com buraco, formatação pt-BR), `useOpsMetrics.ts` (valores atuais + 3 blocos de séries em paralelo, erro por bloco, atualização de 60 s por `setTimeout` encadeado que pausa com a aba oculta), `strings.ts`, `chartColors.ts` (paleta validada claro/escuro) e componentes: KPIs com sparkline e status, gráficos com banda mín–máx, limiar tracejado e "Ver tabela", consultas mais caras, coleta desligada com instruções, aviso sem batimento de worker.
- **`services/opsMetrics.service.ts`** — `GET /admin/ops/metrics/series` e `/latest` pelo Axios central.
- Filtros (período, recurso, atualização) em `usePersistedState('workers.usage.filters')`, escopo `tab`. Testes: `rules.test.ts`, `useOpsMetrics.test.tsx`, `UsageTab.test.tsx`, `navigation/model.test.ts`.
- **`docs/ops-metricas.md`** — seção "Tela".
- **Correções de revisão (aba Consumo)** — `useOpsMetrics.ts`: flag `cancelled` por execução de efeito; após cleanup (desmontar, desligar atualização, trocar período) a busca em voo não aplica resultado nem re-arma o timer (antes `.finally(schedule)` religava o ciclo com o período antigo e a resposta velha sobrescrevia a nova); chamadas embrulhadas para nunca lançar antes do `allSettled`. `rules.ts`: `counterRatePerMinute` divide o delta pelo intervalo real entre pontos (buraco não vira pico), reinício = 0 (substitui `perMinute`); `parseUsageFilters` valida filtros do sessionStorage com fallback ao padrão (range inválido travava o loading). `UsageTab.tsx`: tile Conexões sem ociosas em transação = "Sem dados" (antes "Ok"); KPIs, linhas, extras e tabelas derivados num `useMemo` (`buildUsageView`) para não reconstruir os gráficos a cada render. `TimeLineChart.tsx`: `extras` padrão estável.

### Added — api 0.74.0 — filas independentes, gate do chat e métricas de recursos

- **`api/`** — worker de ofertas com etapas independentes, 2 envios entre sessões e claim justo entre tenants; ingestão do chat por entitlement `chat_enabled` com `chat_contacts.lid`; sampler de CPU/RAM/Postgres no worker e `GET /admin/ops/metrics`. Tudo atrás de flags desligadas; detalhes em `api/CHANGELOG.md` [0.74.0].
- **`docs/`** — `chat-ingestao-por-entitlement.md` e `ops-metricas.md` novos; `arquitetura-escala.md` §3.6/§3.7, `monitoramento-grupos.md` §3.1, `gerador-de-ofertas.md`.

### Documentation — api 0.73.3 — plano de isolamento das filas

- **`.specs/features/monitoring-queue-isolation/{spec,design,tasks,review,validation}.md`** — plano TLC para independência de captura/envio no timer atual, com etapas condicionais de concorrência limitada e distribuição entre tenants; inclui regressões, gates de carga, rollback e monitoramento de RAM. Não implementa nem ativa a estratégia.
- **`.specs/codebase/TESTING.md`** — registra a integração local existente e exige testes seriais para alterações SQL/claims; **`.specs/project/STATE.md`** referencia o plano.

### Fixed — api 0.73.2 — plano DEV no fluxo de assinatura

- **`tenants/domain/planPresets.ts`** — aceita os slugs `afiliado-dev-anual` (evento já emitido) e `copysync-dev-anual` (plano atual do Hub) como `COPYSYNC_MAX`, conforme `Plan.permissions` e `maxSessions` cadastrados. Evita HTTP 422 na ativação e mantém os mesmos limites na renovação e reconciliação.
- **`planPresets.test.ts`**, **`ApplyBillingEventUseCase.test.ts`** e **`subscriptionReconcile.test.ts`** — cobrem os aliases, provisionamento com entitlements MAX, reentrega idempotente e reconciliação; slugs desconhecidos continuam rejeitados.

### Fixed — api 0.73.1 — IP do login era o servidor da borda Cloudflare

- **`shared/http/clientIp.ts`** — o limite por IP do login usava `request.ip` (`trustProxy: 1`), que na Render é o servidor da borda Cloudflare compartilhado por muitos clientes: 10 erros de pessoas diferentes bloqueavam todos atrás do mesmo servidor. Agora usa `cf-connecting-ip` (gravado pela borda com o IP real), com `request.ip` só como reserva. Doc `docs/seguranca-login.md` corrigida.
- **`CloudflareTurnstileVerifier.ts`** — secrets de teste da Cloudflare têm 31 zeros (eram exigidos 33).

### Fixed — api 0.73.0 · app 0.90.0 — proteção do login: corrida, tempo e salvaguardas (revisão de segurança)

- **`LoginGuard.ts`** + **`PrismaLoginProtectionRepository.ts`** — tentativa provisória `LOGIN_ATTEMPT` gravada antes do bcrypt e contada no teto: logins paralelos conferem no máximo 3 senhas por e-mail / 10 por IP (antes, N paralelos testavam N senhas).
- **`loginGuardRules.ts`** — a janela conta `createdAt` à frente do `now` da aplicação; antes a falha recém-gravada ficava fora e a 3ª falha não virava 429 no banco real. Teto diário: 2 códigos esgotados em 24 h travam novos envios.
- **`bcryptPasswordVerifier.ts`** (novo) — usuário inexistente compara com hash fixo de mesmo custo (sem enumeração por tempo).
- **`auth.routes.ts`** — `GET /auth/login/config` público; Turnstile só exigido com `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (env nova `TURNSTILE_SITE_KEY`).
- **`CloudflareTurnstileVerifier.ts`** — exige `action` = login e `hostname` do `PANEL_URL` (secret de teste dispensa).
- **`LoginCodeChallenge.ts`** — teto/reserva do código sob `pg_advisory_xact_lock` por usuário; `markSent` invalida só códigos já enviados.
- **`clientIp.ts`** — IP só por `request.ip`; `cf-connecting-ip` removido (borda Cloudflare é da Render).
- **`HmacLoginSecurity.ts`** — `emailRef` dos logs por HMAC com chave derivada.
- **app `useLoginConfig.ts`** (novo) + **`LoginPage.tsx`** — site key vinda da API (`VITE_TURNSTILE_SITE_KEY` só de reserva); 403 de verificação sem widget mostra aviso e relê a config.

### Added — api 0.73.0 · app 0.90.0 — proteção do login (bloqueio, Turnstile, código por e-mail)

Docs: `docs/seguranca-login.md` (regras, envs, tabela modo × comportamento, o que não fazer). Migration aditiva `20261108100000_add_login_events_and_codes`.

#### api/

- **`auth/domain/services/loginGuardRules.ts`** (novo) — regras puras: janela 1 h, 3 falhas/e-mail e 10/IP bloqueiam com `retryAt`, e-mail suspeito, teto de 3 códigos/h + 60 s entre envios, 5 tentativas por código, `resolveLoginGuardPolicy`.
- **`auth/application/services/LoginGuard.ts`** + **`LoginCodeChallenge.ts`** (novos) — bloqueio 429 `LOGIN_TOO_MANY_ATTEMPTS`, Turnstile, falha sem userId, código só após senha correta, envio pela central (`LOGIN_VERIFICATION`), envio falho não consome o teto (503 `LOGIN_CODE_DELIVERY_FAILED`).
- **`LoginUseCase.ts`** (refeito) + **`CreateLoginSessionUseCase.ts`**, **`VerifyLoginCodeUseCase.ts`**, **`ResendLoginCodeUseCase.ts`** (novos) — login suspeito responde 202 `OTP_REQUIRED` com ticket; `POST /auth/login/verify` e `/auth/login/resend`.
- **`PrismaLoginProtectionRepository.ts`**, **`CloudflareTurnstileVerifier.ts`**, **`HmacLoginSecurity.ts`** (novos) — `login_events`/`login_codes` (índices email+data, ip+data), tentativa/consumo atômicos, ticket HMAC e hash do código.
- **`shared/http/clientIp.ts`** (novo) — IP via `cf-connecting-ip`, senão `request.ip`; nunca o 1º `X-Forwarded-For`.
- **`shared/config/env.ts`** — `LOGIN_GUARD_MODE` (padrão `monitor`), `LOGIN_EMAIL_OTP` (padrão off), `TURNSTILE_SECRET_KEY`.
- **`hubEmailMapping.ts`** — template `LOGIN_VERIFICATION` (`code`, `expiresInMinutes`, `name`).
- **`errorHandler.ts`** — `Retry-After` em 429 com `meta.retryAt`.

#### app/

- **`features/login-protection/`** (novo) — `strings.ts`, `loginProtection.ts` (erro → mensagem, "Tente novamente às HH:MM" pelo relógio do servidor), `TurnstileWidget.tsx` (gerenciado, tema/idioma do painel), `LoginCodeStep.tsx` (campo `one-time-code`, reenvio com `CooldownBar`).
- **`LoginPage.tsx`**, **`AuthContext.tsx`**, **`auth.service.ts`** — passo do código e bloqueio; ticket só em memória. **`apiClient.ts`** — `/auth/login/verify|resend` sem refresh em 401.
- **`render.yaml`** — CSP do painel libera `https://challenges.cloudflare.com` (script/frame).

### Added — app 0.89.1 · extensão 3.3.0 — canal com a extensão por proxy no Orion (sem externally_connectable)

Docs: `docs/extensao-navegador.md` (§Proxy para navegador sem `externally_connectable`). Mesmo contrato e ops; sem permissão nova.

#### extension/

- **`src/contract/channel.ts`** (+ cópia em `app/`) — `ProxyMessage` (`ready`/`req`/`res`/`fail`), `PROXY_MARKER_ATTR`, `PROXY_MAX_BYTES` e `parseProxyMessage`/`parseProxyMarker`; envelope do canal inalterado.
- **`src/content/panelBridge.ts`** + **`src/content/index.ts`** (novos, `panel-bridge.js`) — content script na origem do painel: aceita só `source === window`, origem exata na allowlist, formato do contrato e `to` = próprio id; repassa por `chrome.runtime.sendMessage` e devolve só o envelope de resposta; rate limit 20/s, teto 64 KiB, `fail` com contexto invalidado. Testes em `panelBridge.test.ts`.
- **`src/core/panelOrigin.ts`** (novo) + **`config/env.ts`** — allowlist de origem (`PANEL_URL`; `DEV_ORIGINS` só no build dev, eliminado em produção).
- **`background/channel/proxy.ts`** (novo) + **`channel/index.ts`** — `onMessage` interno com `isTrustedProxySender` (id próprio, frame 0, origem do painel) entregando à mesma `handleMessage` do externo. Testes em `proxy.test.ts`.
- **`webpack.js`** + **`scripts/check-dist.mjs`** — `content_scripts` gerado com os mesmos `matches` do `externally_connectable` (origem já em `host_permissions`); `check-dist` barra qualquer outro content script, `all_frames` ou `MAIN`.

#### app/

- **`features/extension/channel/proxyTransport.ts`** (novo) — `readProxyIds` (marcador em `<html>`) e `sendViaProxy` (postMessage com origem exata; resposta só do próprio window/origem, da extensão e `requestId` certos).
- **`features/extension/channel/client.ts`** — ordem cache → externo → proxy; `handshake` externo desiste em 1,5 s quando há proxy (Orion mudo); envelope novo por tentativa (anti-replay); `isExtensionChannelBound`/`isExtensionApiAvailable` contam o proxy; `getCachedExtId` vale para os dois transportes. Testes em `client.test.ts` e `proxyTransport.test.ts`.
- **`features/extension/config.ts`** — `isExtensionCapableBrowser()` (Chromium desktop ou proxy presente) usado em `ExtensionInstallPanel` e `ExtensionInstallBanner`: o Orion com a extensão deixa de ser "navegador incompatível".

### Fixed — api 0.72.1 — fila de eventos para a central falhava no Postgres

- **`PrismaHubOutboxRepository.ts`** — `claimHeads` usava `DISTINCT ON` com `FOR UPDATE SKIP LOCKED`, que o Postgres recusa (`0A000`): com `HUB_EVENTS_ENABLED` ligado o worker falhava a cada 5 s. Cabeça agora = menor `seq` PENDING do cliente (`NOT EXISTS`), com `FOR UPDATE OF o SKIP LOCKED`; evento posterior nunca passa à frente de uma cabeça em retry. Teste de integração novo (`PrismaHubOutboxRepository.int.test.ts`).

### Added — api 0.72.0 · app 0.89.0 · extensão 3.3.0 — fluxo de instalação da extensão com rastreio de clique e ciclo de vida para a central

Docs: `docs/extensao-navegador.md` (§Fluxo de instalação e ciclo de vida; §Eventos para a central: envelope, tipos e campos).

#### api/

- **`prisma/migrations/20261108090000_add_extension_store_click_and_uninstall_feedback`** — aditiva: `extension_lifecycle_events.installationId` nulo + `tenantId`/`source` + índice `(userId, type, occurredAt)`; `hub_outbox_events.installationId` nulo; tabela `extension_uninstall_feedbacks`. Migration necessária (roda no boot).
- **`extension/domain/lifecycleEvents.ts`**, **`domain/services/lifecycleOutboxPayload.ts`** (novos) — tipos de evento, motivos de desinstalação, janelas (dedupe 60 s, atribuição 7 d) e payload puro do outbox `extension.lifecycle`.
- **`extension/infrastructure/repositories/PrismaExtensionLifecycleRepository.ts`** (novo) + teste de integração — evento + outbox na mesma transação, `seq` por `clientKey` em `hub_outbox_sequences`, dedupe de clique com advisory lock, atribuição condicional do clique, feedback por upsert.
- **`RecordStoreClickUseCase.ts`** (novo) + rota `POST /extension/store-click` (Bearer + tenant) — clique na Chrome Web Store vira `STORE_CLICK`.
- **`IssueExtensionSessionUseCase.ts`** — no primeiro vínculo do usuário grava `LINKED` e atribui o clique mais recente (clique → instalação → usuário); falha da telemetria não derruba o vínculo.
- **`RecordLifecycleSignalUseCase.ts`** — sai o Prisma direto da camada de aplicação; valida tipo/UUID/versão; INSTALL de instalação desconhecida com `extensionId` válido cria linha sem dono (antes todo INSTALL era descartado por FK); linha com dono só muda status/lastSeenAt.
- **`RecordUninstallUseCase.ts`** (novo) + rota pública `POST /extension/lifecycle/feedback` — desinstalação e pesquisa (motivos fixos, comentário ≤ 500 sem e-mail/telefone, só local).
- **`IHubOutboxRepository.ts`** — `installationId` da cabeça pode ser nulo (STORE_CLICK). Envelope do `HubOutboxWorker` inalterado; `HUB_EVENTS_*` segue desligado em produção.

#### app/

- **`features/extension/config.ts`** (novo) — `EXTENSION_STORE_URL` (`VITE_EXTENSION_STORE_URL`, default a listagem publicada).
- **`ExtensionInstallPanel.tsx`**, **`hooks/useExtensionInstallWatch.ts`** (novos) + testes — botão da loja com registro do clique, espera com polling do handshake (3 s, teto 3 min), "Já instalei, verificar de novo".
- **`ExtensionSetupWizard.tsx`** — passo Instalar antes de Detectar; usado em Configurações → Extensão (sai o Alert de texto) e no modal "Configurar Mercado Livre" (`BrowserSessionCredentialDialog.tsx`).
- **`ExtensionInstallBanner.tsx`** (novo) no `DashboardPage.tsx` — aviso de primeiro acesso, dispensa por usuário no localStorage.
- **`pages/ExtensionRemovedPage.tsx`** (novo, rota pública `/extension-removed`) — registra a remoção e coleta motivos.

#### extension/ (3.3.0 — exige nova publicação na Chrome Web Store)

- **`store.ts`**, **`lifecycle.ts`**, **`index.ts`**, **`uninstallUrl.ts`**, **`panelTab.ts`** — `installationId` nasce no `onInstalled` (INSTALL deixa de ser descartado), body com `extensionId`, INSTALL pendente reenviado, `setUninstallURL` no boot do service worker, foco na aba do painel após instalar. Detalhes em `extension/CHANGELOG.md`.

### Fixed — app 0.88.1 / api 0.71.1 — "Marcar todos" do gerador travado pelo plano antes do envio

Docs: `docs/gerador-de-ofertas.md` (Marcar todos travado pelo plano).

#### api/

- **`campaigns/application/use-cases/OfferGeneratorConfigUseCases.ts`** + teste, **`presentation/schemas/offer.schema.ts`** — `GET/PUT /campaigns/offers/config` devolve `mentionAllEnabled` (entitlement `mention_all_enabled`, só `false` trava), para o painel saber antes do envio.

#### app/

- **`features/offers/components/OfferSendPanel.tsx`** + `OfferSendPanel.mention.test.tsx` — no LITE a chave "Marcar todos" ficava ligável e só avisava após o 403 `PLAN_FEATURE_UNAVAILABLE`. Agora (prop `mentionLocked`) sai desligada e desabilitada, com cadeado, tooltip, texto de plano e link "Ver planos" (`/affiliates/plans`), como no monitoramento.
- **`pages/offers/OfferGeneratorPage.tsx`** — trava = `cfg.mentionAllEnabled` falso ou erro de plano no envio (rede de segurança mantida); oferta antiga com `mentionAll` ligado (downgrade) envia `mentionAll: false` no PATCH antes do `send` em vez de falhar; confirmação não anuncia a marcação.
- **`services/offer.service.ts`**, **`types/api.types.ts`**, **`features/offers/hooks/useOfferConfig.ts`**, **`features/offers/strings.ts`** — campo `mentionAllEnabled` (API antiga sem o campo = liberado) e textos `mentionAllLocked`/`mentionAllPlansLink`.

### Added — api 0.71.0 — reconciliação de assinaturas com a central e corte pela união das assinaturas

Docs: `docs/arquitetura-central-billing.md` (§Reconciliação: regras, envs, concorrência, o que não faz, pendências; tabela evento → status: corte por "decisão pela união").

#### api/

- **`integrations/domain/services/subscriptionReconcile.ts`** (novo) + teste — regras puras: assinatura dá acesso (decisões do dono: ACTIVE/TRIAL/PAYMENT_FAILED/EXPIRED até `expiresAt` + `BILLING_GRACE_HOURS`; `deletedAt`/`canceledAt`/`refundedAt`/`chargedbackAt` ou CANCELED/REFUNDED cortam na hora), escolha do plano esperado e `decideReconcile` (aplica, suspende, stale, cliente desconhecido, plano desconhecido, suspenso por admin, no-op).
- **`integrations/application/ports/IHubSubscriptionsClient.ts`**, **`IBillingReconcileRepository.ts`** (novos) — portas do cliente M2M e da persistência sob trava.
- **`integrations/infrastructure/billing/HubSubscriptionsClient.ts`** (novo) + teste — `GET /integrations/subscriptions?externalUserId=` assinado (vetor oficial), timeout curto, sem retry, valida o corpo (aceita `canceledAt`/`refundedAt`/`chargedbackAt`/`status` da central 1.89.2); nunca lança nem devolve corpo.
- **`integrations/infrastructure/billing/PrismaBillingReconcileRepository.ts`** (novo) + teste de integração — lease, lote por `billingReconciledAt` (ACTIVE/SUSPENDED/CANCELLED), `FOR UPDATE` (mesma trava do webhook), aplica/suspende com AuditLog `BILLING_RECONCILE`, watermark só sobe; reativa SUSPENDED/CANCELLED por cobrança (sem auditoria SUPER_ADMIN desde o `suspendedAt`), nunca bloqueio de super-admin.
- **`integrations/billing/ReconcileSubscriptionsUseCase.ts`** + teste — `reconcileTenant` implementado (antes vazio); resumo por passada; `TENANT_SUSPENDED` após o commit da suspensão.
- **`integrations/billing/syncPlanEntitlements.ts`** (novo) — entitlements do preset + `applyPlanSideEffects`, extraído do `ApplyBillingEventUseCase` e usado pelos dois caminhos.
- **`shared/config/env.ts`** — `BILLING_RECONCILE_BATCH_SIZE` (100), `BILLING_RECONCILE_HTTP_TIMEOUT_MS` (5000) e `BILLING_GRACE_HOURS` (24; tolerância após o vencimento).
- **`prisma/migrations/20261107150000_add_tenant_billing_reconciled_at`** — `Tenant.billingReconciledAt` (nulo; rodízio do lote). Migration necessária (roda no boot).

### Fixed — api 0.71.0 — evento de corte cancelava cliente que renovou

#### api/

- **`integrations/billing/ApplyBillingEventUseCase.ts`** + testes — `subscription.payment_failed` também decidido pela união (PAYMENT_FAILED dá acesso até `expiresAt` + tolerância; antes suspendia na hora); bloqueio do super-admin vence ativação/`KEPT_ACTIVE`/corte (só plano/vencimento/watermark); `suspendedAt` só é gravado na saída de ACTIVE; falha persistente da consulta (401/403/404/400/corpo inválido) loga `error` com motivo e contador por motivo (`classifyHubLookupFailure`).
- **`tenants/application/use-cases/UpdateTenantStatusUseCase.ts`** + teste (novo) — origem SUPER_ADMIN grava/limpa `Tenant.adminBlockedAt` e audita sempre, inclusive sem mudança de status (antes retornava sem auditar).
- **`prisma/migrations/20261107170000_add_tenant_admin_blocked_at`** — `Tenant.adminBlockedAt` (aditiva) + backfill idempotente pela última auditoria SUPER_ADMIN; substitui a heurística por auditoria na reconciliação.
- **`integrations/domain/services/subscriptionReconcile.ts`** — PENDING_CANCELLATION dá acesso (pedido aguardando aprovação); reconciliação nunca muda status de tenant com `adminBlockedAt`; motivo `expiry_changed`.
- **`PrismaBillingReconcileRepository.ts`** — lote prioriza ACTIVE vencidos além da tolerância (até metade) antes do rodízio.
- **`integrations/billing/ApplyBillingEventUseCase.ts`** + testes — canceled/expired/refunded/chargedback deixavam o tenant CANCELLED na hora; na Cakto a renovação cria linha nova e o `expired` da linha antiga (seq maior) cortava quem pagou o ciclo novo. Agora o receiver consulta a central antes da transação e decide pela união (`pickGrantingSubscription`): alguma assinatura com acesso → mantém ACTIVE com vencimento/plano dela, receipt `KEPT_ACTIVE`; nenhuma → CANCELLED como antes. Central fora → `HUB_UNAVAILABLE` sem receipt.
- **`integrations/billing/billing.routes.ts`** + teste — `HUB_UNAVAILABLE` responde 503 (a central retenta 5xx).
- **`prisma/migrations/20261107160000_add_billing_outcome_kept_active`** — valor `KEPT_ACTIVE` em `BillingEventOutcome`.

### Added — api 0.70.0 · app 0.88.0 — página de obrigado, primeiro acesso no convite e processos sem adoção na tela de Workers

Docs: `docs/pagina-obrigado.md` (novo), `docs/arquitetura-central-billing.md` (§Primeiro acesso), `docs/arquitetura-escala.md`.

#### app/

- **`pages/ThankYouPage.tsx`** (novo), **`features/thankYou/strings.ts`** (novo) + teste — página pública `/obrigado` (fora do login e do layout) para a página de obrigado / "Acessar meu produto" da Cakto: compra confirmada, e-mail "Definir senha" (remetente, 7 dias, 1–2 min, Spam/Promoções), conta existente, "Ir para o login" e suporte em nova aba. Estática: sem API; query/hash do checkout nunca exibidos e retirados da URL; `noindex`; título da aba.
- **`routes/AppRoutes.tsx`** — rota `THANK_YOU_PATH`.
- **`pages/InvitePage.tsx`**, **`features/invite/strings.ts`** + teste (novo) — acentuação corrigida em todos os textos ("Você foi convidado", "Função", "faça", "não"…). Com `firstAccess`: "Bem-vindo ao CopySync" / "Crie sua senha para acessar seu painel." e botão "Criar senha e entrar"; convite de equipe mantém o texto de equipe. `invite.service.ts`: `firstAccess?` (ausente = equipe).
- **`pages/admin/AdminWorkersPage.tsx`**, **`features/workersAdmin/{types,strings}.ts`** + testes — adoção desligada: aviso info (com tooltip para a doc), "Processos ativos", "Sessões conectadas · sem teto" e lista dos processos pelos leases; em vez de "0 de 0 (0%)". Adoção ligada: tela como antes.

#### api/

- **`users/domain/services/inviteAccess.ts`** — `isFirstAccessInvite` (convite do sistema + conta sem senha) + teste.
- **`auth/presentation/presenters/InvitePresenter.ts`** (novo), **`invite.routes.ts`** + teste — `GET /auth/invites/:token` devolve `firstAccess` (aditivo; schema atualizado).
- **`ISessionLeaseHolderRepository.ts`**, **`PrismaSessionLeaseHolderRepository.ts`**, **`ListLeaseHoldersUseCase.ts`** (novos) + teste — leases vivos agrupados por processo (só leitura, plataforma, sem `tenantId`).
- **`workerAdmin.routes.ts`**, **`workerAdmin.schema.ts`** + teste — `GET /admin/workers` ganha `adoptionEnabled`, `processes` e `leasedSessions`; desligada consulta só os leases, ligada só os heartbeats.

### Fixed — api 0.69.1 — primeiro acesso: cliente provisionado pela cobrança caía no login sem ter senha

Doc: `docs/arquitetura-central-billing.md` (§Primeiro acesso).

#### api/

- **`users/domain/services/inviteAccess.ts`** (novo) + teste — função pura `decideInviteAccess`: sem senha + convite do sistema (`invitedById` null: provisionamento/super admin) define a primeira senha mesmo já vinculado; convite de pessoa só define senha se a conta não alcança outro tenant (nem é super admin); com senha, login.
- **`invite.routes.ts`** — `GET /auth/invites/:token` usava `requiresLogin = tenants.length > 0`; o provisionamento cria o `UserTenant` antes do convite, então todo cliente novo recebia `requiresLogin: true` e caía no login ("Invalid email or password"). Agora usa `decideInviteAccess`.
- **`AcceptInviteUseCase.ts`** — mesma regra; sem senha e já membro do tenant do convite grava a senha (hash, `passwordSetAt`) e marca o convite aceito, sem duplicar `UserTenant` nem mudar o papel (antes lançava `AlreadyMemberError`). Bypass por login agora exige que o usuário autenticado seja o dono do e-mail.
- **`invite.routes.test.ts`** (novo) — contrato HTTP com repositórios em memória: provisionado (info/aceite/idempotência), com senha, proteção entre tenants, token expirado/aceito.

### Added — api 0.69.0 · app 0.87.0 — vitrine: botão sem prévia de URL, UTM interna e autopreenchimento do checkout

Doc: `docs/planos.md` (Links de pagamento).

#### api/

- **`users/domain/services/checkoutPrefill.ts`** (novo) + teste — função pura: e-mail (`email`/`confirmEmail`) e nome só quando aceitos pelo formulário da Cakto; inválido é omitido. Sem documento (não guardado) nem telefone (a Cakto ignora na URL).
- **`GetCheckoutPrefillUseCase.ts`** (novo) + teste, **`CheckoutPrefillPresenter.ts`** (novo) — usuário logado → prefill; inexistente → `{}`.
- **`me.routes.ts`** — `GET /me/checkout-prefill` (Bearer), `Cache-Control: no-store`, sem log dos valores; teste de rota (401 sem login, 200 filtrado).

#### app/

- **`PlanCard.tsx`** — "Assinar" vira `<button>` sem `href` (sem URL do gateway na barra de status); abre no clique via **`openCheckout.ts`** (novo): `window.open` síncrono, `opener = null`, fallback `location.assign` se bloqueado.
- **`checkout.ts`** — UTM interna `utm_source=app`/`utm_medium=in_app`/`utm_campaign=plans`/`utm_content=<slug>-<período>`; `utm_*` da URL do painel deixam de ser repassados (gclid/fbclid seguem); query do destino não é mais re-serializada (**`queryAppend.ts`**, novo).
- **`checkoutPrefill.ts`** (novo) + **`useCheckoutPrefill.ts`** (novo) — busca o prefill ao montar a vitrine (timeout 2,5 s), só em memória; anexa só em `https://pay.cakto.com.br`, sem sobrescrever chave preenchida nem misturar com link que já traz e-mail.
- **`account.service.ts`** — `getCheckoutPrefill`. **`PlansPage.tsx`** — monta a URL no clique.

### Added — api 0.68.0 · app 0.86.0 — primeira venda: e-mail pela central, links da Cakto e slugs lite/pro/max

Doc: `docs/arquitetura-central-billing.md` (§E-mail pela central), `docs/planos.md`, `docs/assinatura.md`.

#### api/

- **`shared/http/m2m/m2mSignature.ts`** (novo) + teste com o vetor oficial da central (`__fixtures__/m2m-vector.json`) — canônica M2M (método, path, query ordenada, timestamp em segundos, nonce, sha256 do corpo) e `X-Signature: sha256=<hex>`.
- **`HubEmailSender.ts`** (novo) + **`hubEmailMapping.ts`** — `EMAIL_SENDER=hub` passa a enviar por `POST {HUB_API_URL}/integrations/email/send`; mapeia `SET_PASSWORD`/`TEAM_INVITE`/`SESSION_DISCONNECTED` para a allowlist de vars da central; retry só em 5xx/rede com nonce novo; sem log de dado pessoal.
- **`EmailSenderFactory.ts`** — `hub` monta o `HubEmailSender` (noop só sem credenciais); `createEmailSenderFromEnv()` usado no webhook e no provisionamento.
- **`env.ts`** — `HUB_API_URL`, `HUB_APPLICATION_KEY`, `HUB_M2M_SECRET`, derivado `HUB_EMAIL_CONFIGURED`.
- **`billingWebhookGuard.ts`** — produção aceita `hub` configurado; `noop` e `hub` sem credenciais seguem bloqueados.
- **`planPresets.ts`** — `resolvePlanSlug`: `copysync-{lite|pro|max}-{mensal|anual}` (slug da oferta enviado pela central) → preset do tier; `COPYSYNC_*` continua aceito. Usado em `ApplyBillingEventUseCase.ts`. Antes o webhook com o slug da central caía em `invalid_plan_slug` (422).
- **`SubscriptionPresenter.ts`** / **`subscription.routes.ts`** — `GET /subscription` devolve `planSlug` `lite|pro|max`.

#### app/

- **`features/plans/catalog.ts`** — slugs `lite|pro|max`; `checkoutUrls` (mensal/anual) com as ofertas da Cakto.
- **`features/plans/checkout.ts`** — link vem do catálogo (repassa `utm_*`/`gclid`/`fbclid`); removida a `VITE_BILLING_CHECKOUT_URL` (`vite-env.d.ts`, `.env.example`).
- **`PlanCard.tsx`** / **`PlansPage.tsx`** — "Assinar" abre a oferta do período em nova aba (`noopener noreferrer`), com nome acessível próprio (`plansStrings.card.ctaNewTab`).
- **`SubscriptionPlanCard.tsx`** — CTA leva à vitrine `/plans` (plano e período escolhidos lá; nunca o pagamento direto do plano atual).
- **`env.ts`** — com `EMAIL_SENDER=hub` em produção, `HUB_API_URL` também exige https.
- **`subscription/strings.ts`**, **`api.types.ts`** — slugs novos.

### Fixed — api 0.68.0 — assinatura de tenant criado pelo super-admin gerava um 2º tenant

Doc: `docs/arquitetura-central-billing.md` (§Mapeamento, vínculo pelo e-mail). Causa raiz: o receiver só achava o tenant por `billingCustomerId`; tenant criado à mão (sem ele) cujo dono assinava pela Cakto recebia `subscription.activated` de cliente desconhecido, `provisionIfUnknown` criava outro tenant e o original ficava sem plano.

#### api/

- **`ApplyBillingEventUseCase.ts`** — antes de provisionar, `findLinkCandidate` busca o usuário pelo e-mail normalizado; se ele é ADMIN de exatamente um tenant e esse tenant não tem `billingCustomerId`, a transação do receipt trava o tenant (`FOR UPDATE … AND "billingCustomerId" IS NULL`), grava `billingCustomerId`, audita `TENANT_UPDATED` e aplica o evento nele. Caso ambíguo (0/2+ tenants, tenant já ligado a outro cliente, só `OPERATOR`) provisiona como antes, com `warn` só com ids.
- **`ApplyBillingEventUseCase.test.ts`** / **`ApplyBillingEventUseCase.int.test.ts`** — vínculo do tenant único, reentrega `DUPLICATE`, eventos seguintes pelo cliente, 2 elegíveis, tenant de outro cliente, só OPERATOR, corrida perdida sem receipt; integração contra Postgres descartável.

### Fixed — api 0.68.0 — e-mail pela central: idioma, convite e links absolutos

- **`hubEmailMapping.ts`** — `locale` sempre enviado (`pt-BR` por padrão; `pt_BR` → `pt-BR`): sem ele a central mandava em inglês. O CopySync não guarda idioma por usuário/tenant.
- **`InviteUserUseCase.ts`**, **`provisioning.routes.ts`** — `TEAM_INVITE` leva `tenantName` (→ `workspaceName`) e `inviterName` quando conhecidos (antes só link e validade).
- **`HubEmailSender.ts`** — link (`setPasswordUrl`/`inviteUrl`/`reconnectUrl`) que não seja https absoluto não chama a central (seria 400); log com a var.
- **`env.ts`** (`hubEmailPanelUrlIssue`), **`EmailSenderFactory.ts`** — produção com `EMAIL_SENDER=hub` sem `PANEL_URL` https não sobe; fora de produção só log.
- Testes: `HubEmailSender.test.ts`, `InviteUserUseCase.test.ts`, `env.hubEmail.test.ts`.

### Fixed — api 0.68.0 — assinatura da saída para a central

- **`hmacSigner.ts`** — `X-Timestamp` saía em ISO e a assinatura sem `sha256=`; agora delega ao assinador M2M (segundos, query ordenada, prefixo). O receiver do webhook (`verifyBillingHmac.ts`) não muda.

### Added — api 0.67.0 · app 0.85.0 — links de redirecionamento da plataforma

Doc: `docs/redirect-links.md`. Links curtos de marketing/suporte da plataforma (`https://app.copysync.app/redirect/<slug>`), geridos só pelo super-admin, com divisão A/B opcional e cliques por lado.

#### api/

- **`prisma/migrations/20261107120000_create_platform_redirect_links`** (nova, aditiva) — tabela `redirect_links` sem `tenantId` (recurso da plataforma), `slug` único, `percentA` inteiro com CHECK 0–100, contadores `hitsA`/`hitsB`.
- **`modules/redirect-links/domain/services/redirectLinkRules.ts`** — regras puras: slug `[a-z0-9.-]` 1–100; destino só `https://`, sem `user:pass@`, até 2048, sem loop para `/redirect` ou `/public/redirects` em host da plataforma.
- **`pickRedirectSide.ts`** — sorteio A/B com RNG injetável (sem B = sempre A).
- **`Create/Update/List/Delete/ResolveRedirectLinkUseCase.ts`** + **`redirectLinkInput.ts`** — validação e mescla; slug editável (o antigo para de responder); contador incrementado sem bloquear a resposta.
- **`PrismaRedirectLinkRepository.ts`** + **`PrismaRedirectLinkMapper.ts`** — `UPDATE … SET "hitsX" = "hitsX" + 1` atômico sem tocar `updatedAt`; P2002/P2025 traduzidos.
- **`redirectLinkAdmin.routes.ts`** — CRUD em `/api/admin/redirect-links` com `authHook` + `superAdminHook` (401 para quem não é super-admin, como as demais rotas `/admin`).
- **`publicRedirect.routes.ts`** — `GET /api/public/redirects/:slug` (`{ success, data: { url } }`) e `/:slug/go` (302); 404 `REDIRECT_LINK_NOT_FOUND` sem detalhe; `no-store`, `noindex`; rate limit `publicRedirect` (60/min por IP).
- **`RedirectLinkErrors.ts`** — `REDIRECT_LINK_INVALID` (400, `meta.field`/`meta.reason`), `REDIRECT_LINK_SLUG_TAKEN` (409), `REDIRECT_LINK_NOT_FOUND` (404).

#### app/

- **`pages/RedirectPage.tsx`** — rota pública `/redirect/:slug` fora do login e do layout: "Redirecionando…" com a marca, `location.replace` só para `https://`, "Link indisponível" no 404, tentar de novo em falha de rede; uma resolução por slug (StrictMode não conta 2 cliques).
- **`pages/admin/AdminRedirectLinksPage.tsx`** + **`features/redirectLinks/`** — tela de super-admin: endereço completo copiável, destinos A/B, divisão, ativo (`Switch`), cliques A/B e total, criar/editar (aviso ao trocar o slug) e apagar com confirmação; rascunho e diálogo em `usePersistedState`.
- **`features/navigation/model.ts`** — item "Links de redirecionamento" na seção Plataforma (só super-admin).

### Fixed — api 0.66.3 — recuperação de canal do Telegram não resolvia o canal

#### api/

- **`TelegramChannelCatchUp.ts`** — `getInputEntity` recebia o id `-100…` como string, que a GramJS trata como username: o canal nunca resolvia e saía da rodada com log só em `debug`. Agora vai como `bigInt` (igual ao resto do adapter). Logs em `info`: canais acompanhados, início por canal e mensagens recuperadas; falha ao iniciar canal em `warn`.
- **`TelegramChannelCatchUp.test.ts`** — cobre o id como bigInt.

### Fixed — api 0.66.2 — canal do Telegram monitorado sem nenhuma captura

Doc: `docs/sessoes-telegram.md` §5.1. Causa raiz: o Telegram não garante empurrar post de canal para conta de usuário ("may stop sending updates (or send fewer updates) for some channels") e a GramJS não recupera lacuna (`catchUp()` é TODO). Canal grande monitorado ficava com 0 mensagens no chat e 0 capturas.

#### api/

- **`TelegramChannelCatchUp.ts`** (novo) — consulta `updates.getChannelDifference` só dos canais monitorados da sessão (até 10), em série, a cada ≥60 s ou o `timeout` do Telegram; canal com push nos últimos 90 s é pulado; `FLOOD_WAIT` pausa a sessão; pts inicial por `GetFullChannel`, sem backfill.
- **`TelegramMessagingEngineAdapter.ts`** — push e recuperação passam por `handleIncoming`, com dedupe por id (`markSeen`, últimos 2.000); recuperação sobe no `finishLogin` e para no `teardown`.
- **`TelegramSessionRegistry.ts`** — `seenIds`, `catchUp`, `markSeen`.
- **`IWatchedChannelSource.ts`** (novo) + **`PrismaWatchedChannelSource.ts`** (novo) — grupos monitorados `-100…` de config ligada, filtrados por `tenantId`.
- **`MessagingEngineFactory.ts`** + **`localEngineContainer.ts`** — injetam a fonte de canais.
- **`env.ts`** — `TELEGRAM_CHANNEL_CATCHUP_ENABLED` (padrão `true`; `false` desliga sem deploy).

### Fixed — api 0.66.1 — sessões ficavam desconectadas após deploy

#### api/

- **`PrismaSessionRepository.ts`** — `findActiveSessionsForBootstrap` inclui `DISCONNECTED` com `connectRequestedAt` vivo. Causa raiz: o shutdown gracioso (`releaseAllOwned`, `PrismaSessionLeaseRepository.ts`) grava `DISCONNECTED` mantendo o pedido de conexão, mas o bootstrap sem adoção (`role: all`) só buscava status ativos; todo deploy com shutdown completo deixava todas as sessões desconectadas até reconexão manual (incidente 2026-11-06). Desconectar/sair/excluir/suspender limpam o pedido e não religam; `FAILED`/`LOGGED_OUT` seguem fora. Teste de integração em `PrismaSessionRepository.int.test.ts`.
- **`ISessionRepository.ts`** — contrato atualizado.

### Added — api 0.66.0 + app 0.84.0 — "Gerar novamente" vale uma vez por oferta

Doc: `docs/gerador-de-ofertas.md` (seção "Texto"). **Migration**: `20261106140000_add_offer_text_regenerated_at` (coluna nula, sem backfill: ofertas existentes ficam com o uso disponível).

#### api/

- **`RegenerateOfferTextUseCase.ts`** — recusa a 2ª chamada com 409 `OFFER_REGENERATE_USED` antes da IA e grava `textRegeneratedAt` junto com o texto, condicional ao `updatedAt` lido (cliques simultâneos não gastam duas vezes). Antes o recurso era ilimitado. Testes novos.
- **`schema.prisma`** + **`Offer.ts`** + **`PrismaOfferMapper.ts`** + **`IOfferRepository.ts`** — campo `textRegeneratedAt`.
- **`OfferDTO.ts`** + **`offer.schema.ts`** — `canRegenerate` na resposta. **`OfferErrors.ts`** — `OfferRegenerateUsedError`.

#### app/

- **`OfferResultPanel.tsx`** — botão e seletor de público desabilitados quando `canRegenerate === false`, com tooltip explicando; teste novo `OfferResultPanel.test.tsx`.
- **`useOfferGenerator.ts`** — 409 `OFFER_REGENERATE_USED` desabilita o botão sem recarregar. **`strings.ts`** — tooltip e mensagem de erro.

### Changed — app 0.83.0 + api 0.65.0 — "Rodízio de links" passa a se chamar "Gestor de Links"

Só texto exibido. Rotas, chaves de limite, códigos de erro, banco, flag e nomes de código não mudam (ver `docs/rodizio-de-links.md`, "Nome exibido × nomes técnicos").

#### app/

- **`features/linkRotation/strings.ts`** — menu, título, avisos de limite e erro com "Gestor de Links"; "link de rodízio" vira "link do Gestor de Links"; grupo "entra/sai da distribuição" (a estratégia segue "Rodízio").
- **`features/plans/strings.ts`**, **`features/subscription/strings.ts`**, **`features/privacy/privacyFlags.ts`**, **`pages/login/loginContent.ts`**, **`features/linkDomainsAdmin/strings.ts`** — rótulos e textos com o nome novo.

#### api/

- **`linkRotation.routes.ts`**, **`linkDomainAdmin.routes.ts`**, **`storefront.routes.ts`** — tag `Link manager` e resumos do OpenAPI com o nome novo.

### Fixed — app 0.82.2 — "Conectar nova sessão" no monitoramento pula a escolha de canal

#### app/

- **`pages/SessionsPage.tsx`** — `?create=1` (monitoramento e rodízio) abre o seletor WhatsApp/Telegram em vez de ir direto ao assistente do WhatsApp; `?create=whatsapp|telegram` segue direto. Fechar o seletor com `returnTo` volta para a tela de origem. Causa raiz: `channelFromParam` mapeava `1` para `whatsapp`, de quando só havia esse canal. Testes em `SessionsPage.test.tsx`; doc em `docs/sessoes-conexao.md`.

### Fixed — api 0.64.1 — Sessão WhatsApp em "Falha" com o celular conectado

#### api/

- **`BaileysErrorTranslator.ts`** — 500 (`badSession`) deixa de apagar credenciais e passa a reconectar. Causa raiz: o Baileys usa 500 como padrão para todo `stream:error` sem código ou com motivo desconhecido (`getErrorCodeFromStreamError`), falha passageira do servidor; o tradutor tratava como revogação, apagava as chaves (o aparelho seguia vinculado no celular), o socket reabria em QR, o QR expirava e a sessão caía em `FAILED`. Só 401/403/411 limpam credenciais. Teste em `BaileysErrorTranslator.test.ts`.
- **`BaileysMessagingEngineAdapter.ts`** — reconexões esgotadas sem login concluído (QR/código não lido) estacionam em `LOGGED_OUT` ("Desvinculado") em vez de `FAILED`; `FAILED` fica para sessão vinculada que não volta.

### Fixed — app 0.77.0 — Assinatura: verificação visual (T18)

#### app/

- **`features/subscription/usageTone.ts`** — `0 de 1` saía em laranja (restante 1 ≤ 20% arredondado para cima): nada usado agora é sempre `default`; esgotado e ≥ 80% seguem iguais (chip do gerador incluso). Teste novo em `usageTone.test.ts`.
- **`features/subscription/components/SubscriptionLimitsTable.tsx`** — colunas desalinhadas entre a tabela do canal e a geral (e entre abas): `table-layout: fixed` com larguras no desktop. No celular (390 px) a coluna "Limite" ficava fora da tela com rolagem lateral: padding menor e barra de uso com largura mínima de 88 px.

### Fixed — api 0.57.1 + app 0.76.1 — Mercado Livre "Recusada" com navegador logado

Doc: `docs/integracoes-credenciais-afiliado.md` (seção "Checagem da sessão no sync").

#### api/

- **`extension.routes.ts`** — `PUT /extension/marketplaces/ml/session` usa o bootstrap de `getActiveTag` como checagem da sessão no ML (`sessionCheck` VALID/REJECTED; loja fora do ar = ausente) e devolve `sessionRejected`. Causa raiz: a rejeição só limpava com token novo; o navegador seguia logado com o mesmo `ssid` que o ML recusou pelo servidor e o card ficava "Recusada" até apagar a credencial.
- **`UpsertAffiliateSessionUseCase.ts`** — VALID limpa a rejeição mesmo com o mesmo token; REJECTED grava `AFFILIATE_CREDENTIAL_REJECTED` e audita (mantém a data se já recusada); sem checagem, regra antiga.
- **`AffiliateCredentialRecords.ts`** + **`PrismaAffiliateCredentialRepository.ts`** + **`AffiliateCredentialDTO.ts`** — `rejectWith` no upsert de sessão e `sessionCheck` no input.

#### app/

- **`useExtension.ts`** — mensagem por código de erro da extensão; antes todo erro virava "Verifique se está logado no Mercado Livre", mesmo com a extensão mostrando "Logado". Sync que a extensão deu por falha (timeout) mas o servidor gravou após o clique (`serverNow()`) conta como sucesso; sessão gravada e recusada pela loja vira `ml_session_rejected`. Falha ao consultar a credencial mantém o último valor em vez de mostrar "Ainda não sincronizada".
- **`extensionApi.ts`** — `getMlCredentialStatus` traz `rejectedAt` e propaga erro (não devolve `null` em falha).
- **`strings.ts`** (extension) — textos `mlNotLogged`, `mlSessionRejected`, `apiUnreachable`, `rateLimited`, `consentRequired`, `mlAccountMismatch`; `syncFailed` passa a falar do servidor.
- **`BrowserSessionCredentialDialog.tsx`** + **`AffiliateCredentialsPage.tsx`** — `onSynced` recarrega o card logo após a sync, sem esperar o diálogo fechar.

### Added — app 0.63.0 — produto "Lotar Grupos" no menu

- **`features/navigation/model.ts`** + **`strings.ts`** — produto Lotar Grupos (`group-filler`, ícone `UserRoundPlus`) como sexto item de Produtos, "em breve"; roadmap e doc de navegação atualizados.

### Added — app 0.62.0 — cards por deslize no mobile

Doc: `docs/padrao-ui-painel.md` (seção "SwipeCards").

- **`components/SwipeCards.tsx`** — em `xs`, lista de cards vira carrossel por deslize com CSS `scroll-snap` nativo (um empurrão = um card, `scroll-snap-stop: always`, peek de ~8 % dos vizinhos, ativo em escala 1 e vizinhos 0.96/opacidade 0.7, `prefers-reduced-motion` desliga); indicadores em pílula (rótulo + `done`/`pending`, toque rola até o card); a11y (`aria-roledescription` carousel/slide, "Card n de total", `tablist`/`tab`, setas ←/→). Em `sm+` devolve `renderGrid(items)` sem wrapper. Sem lib.
- **`pages/plans/PlansPage.tsx`** — 3 cards de plano no carrossel no celular, abrindo no plano `recommended` (PRO); diálogos ficam fora do carrossel.
- **`pages/settings/AffiliateCredentialsPage.tsx`** — cards de marketplace no carrossel no celular; indicador mostra configurado/pendente por marketplace.
- **`docs/padrao-ui-painel.md`** + **`docs/planos.md`** + **`docs/integracoes-credenciais-afiliado.md`** — linha na tabela de casos, seção `SwipeCards` (quando usar, quando não, regras) e menção nas telas que usam.

### Changed — app 0.61.0 — menu por produtos

Doc: `docs/navegacao-produtos.md`.

- **`features/navigation/model.ts`** — `buildNavigation({ isSuperAdmin })` e `findActiveEntry`: o menu deixa de ser lista plana e passa a ser Dashboard, produtos (Afiliados disponível; CRM & Automação, Gestor de Grupos, Saver e Aquecedor de Chip "em breve"), Plataforma (super admin) e bloco inferior (Planos, Privacidade, Configurações). `NavProduct.status` prepara visibilidade por entitlement.
- **`features/navigation/strings.ts`** — rótulos, selos e textos de acessibilidade do menu num só lugar (padrão i18n do painel).
- **`features/navigation/useNavigationState.ts`** — produtos expandidos persistidos em `navigation.expandedProducts` (escopo `browser`); produto do filho ativo abre sozinho.
- **`app/nav/ProductNavItem.tsx`** + **`app/nav/CollapsedProductNavItem.tsx`** + **`app/nav/NavLinkItem.tsx`** + **`app/nav/navStyles.ts`** — acordeão na sidebar aberta e popover `MenuList` (setas, Esc) na recolhida; `aria-expanded`, `aria-current`, ids por drawer, alvo de 44 px, `prefers-reduced-motion`, selos sempre inline, contraste em `text.secondary`.
- **`features/navigation/icons.ts`** — `MODULE_ICONS` sai de `pages/modules` (que só reexporta): a feature não depende de `pages/`.
- **`app/AppLayout.tsx`** — passa a consumir o modelo; `NAV_ITEMS`/`NAV_ADMIN_ITEMS` saem do layout. Drawer 272 px, logo e botão de recolher na mesma linha, rodapé compacto (avatar + e-mail + Sair), `<nav aria-label>`, `document.title` por seção, textos restantes via `navigationStrings`. Chat continua só para super admin, agora dentro de CRM & Automação.
- **`routes/AppRoutes.tsx`** + **`features/settings/components/SettingsLayout.tsx`** — Credenciais de afiliado saem de Configurações e viram item do produto Afiliados em `/affiliates/credentials` (`AFFILIATE_CREDENTIALS_PATH` em `features/navigation`); caminho antigo redireciona mantendo `?returnTo`. Gerador, monitoramento e vitrine apontam para o novo caminho. Planos passam a ser por produto: a vitrine atual vira `/affiliates/plans` (`AFFILIATE_PLANS_PATH`) no submenu de Afiliados, `/plans` redireciona mantendo `?feature=`, e o item global "Planos" sai do bloco inferior.
- **`docs/produto-roadmap.md`** — seção "Produtos (menu)" com os 5 produtos e as funcionalidades de cada um; decisão: sessão é do tenant, compartilhável entre produtos.

### Added — api 0.50.0 · app 0.60.0 — prévia de link em ofertas e no chat

Doc: `docs/mensagens-previa-de-link.md`. Spec: `.specs/features/link-preview/`.

#### Backend

- **`prisma/migrations/20261103000000_add_offer_image_mode`** — enum `OfferImageMode` (`MEDIA`, `LINK_PREVIEW`) em `offers.imageMode` e `group_monitor_configs.imageMode`, padrão `MEDIA`. Gerador grava pelo PATCH da oferta; monitoramento copia da configuração para cada oferta.
- **`prisma/migrations/20261103000001_add_chat_message_link_preview`** — `chat_messages.linkPreviewUrl/Title/Description/ThumbUrl`; `ChatMessageDto.linkPreview` na listagem, nos envios, no presenter e no WS.
- **`MediaOfferStore.ts`** + **`SharpImageTranscoder.resizeJpeg`** — foto de oferta nova gravada uma vez em JPEG 600 px q75 (antes: arquivo como veio, até 5 MiB).
- **`IMessagingEngine.ts`** — `SendTextMessageInput.linkPreview` (tipo neutro). **`buildBaileysLinkPreview.ts`** + `sendTextMessage`: prévia montada com a foto armazenada (miniatura 192 px embutida + 600 px como `thumbnail-link`, timeout `LINK_PREVIEW_UPLOAD_TIMEOUT_MS` 15 s; falha = só a pequena). Id gerado no adapter, eco registrado antes do envio, mensagem no `sentMediaCache`. Texto sem prévia vai com `linkPreview: null` (a busca automática do Baileys nunca funcionou: `link-preview-js` não instalado).
- **`ChatOfferMessageSender.ts`**, **`OfferPreviewImage.ts`**, **`pickPreviewUrl.ts`**, **`SendMessageUseCase.ts`** — oferta `LINK_PREVIEW` sai como texto com prévia, sem cópia de mídia no chat; sem foto/título/link sai texto puro. Miniatura gravada como `<sessionId>_<externalId>_lp.jpg` depois do envio. Rota de texto do painel inalterada.
- **`pickInboundLinkPreview.ts`**, **`storeInboundLinkPreview.ts`**, **`downloadLinkPreviewThumb.ts`** — mensagem recebida com link ganha prévia no chat (tempo real e histórico/`append`). Miniatura pequena sempre (já vem na mensagem); grande sob `autoDownloadMedia` (contato sempre), teto 1 MiB no stream, timeout 10 s; histórico só dentro de 30 min. A URL nunca é acessada. Evento `MESSAGE_RECEIVED.linkPreview`.

#### Frontend

- **`ImageModePicker.tsx`** — "Formato da imagem" (Imagem com legenda × Prévia do link) no card Envio do gerador e na configuração do monitoramento; prévia da oferta mostra o cartão; aviso quando a oferta não tem foto.
- **`LinkPreviewCard.tsx`** + **`MessageBubble.tsx`** — cartão de prévia em mensagem de texto (miniatura grande/pequena/sem), link só http(s) com `noopener`. Privacidade: nova tela `chat` com `chat.linkPreviewImages` e `chat.linkPreviewText`.
- **`OverflowTooltipText.tsx`** + **`useIsTruncated.ts`** — nome completo do grupo no hover/foco quando cortado, em 11 pontos do gerador, monitoramento e fila; desligado com borrar nomes. `OfferDispatchProgress` passa a borrar o nome do grupo.


### Changed — app 0.59.0 — menu: chat só para super admin; espelhamento e gestor de membros fora

- **`app/AppLayout.tsx`** — "Espelhamento" e "Gestor de membros" (telas "em breve") saem do menu. "Chat" ganha `superAdminOnly` e só aparece para super admin. Gerador, monitoramento, página de ofertas e story não dependem da tela do chat: o envio usa o módulo `chat` só no backend.
- **`routes/AppRoutes.tsx`** — `/chat` passa para dentro de `SuperAdminRoute`: os demais voltam ao dashboard mesmo digitando a URL. Rotas `/mirroring` e `/members` continuam existindo, só sem item no menu.

### Changed — app 0.58.1 — credenciais de afiliado: diálogo da Amazon e da Shopee com guia

- **`features/settings/components/AffiliateCredentialDialog.tsx`** — o diálogo era só título e campo. Agora tem cabeçalho com logo e faixa da marca (mesma linguagem do card), guia "Onde encontrar" com passos numerados e botão para o painel oficial (nova aba), link de liberação da Open API da Shopee, sinal de formato válido no campo, prévia do link da Amazon com o ID digitado, nota de segurança, botão fechar e ícones Lucide via `AppIcon`. Claro e escuro conferidos.
- **`features/settings/affiliateProviders.ts`** — specs ganham `setup` (programa, painel oficial, ajuda) e `linkPreview`.
- **`features/settings/strings.ts`** — textos do guia, subtítulo, prévia e nota por marketplace.
- **`docs/integracoes-credenciais-afiliado.md`** — seção do diálogo e o que preencher para marketplace novo.
- Testes: `AffiliateCredentialDialog` (guia, link oficial, prévia e sinal de válido).

### Fixed — api 0.49.5 — gerador: preço da Amazon vinha vazio

- **`campaigns/domain/services/parseProductPage.ts`** — o preço era o primeiro `a-offscreen` da página; em livros e ofertas com desconto a Amazon deixa esse span vazio no bloco `priceToPay` e põe o valor em `a-price-whole` + `a-price-fraction`, então o preço saía null (ex.: `amzn.to/48wxa2U`). Agora lê o bloco `priceToPay` (offscreen ou inteiro + centavos) e, sem ele, o primeiro `a-offscreen` com valor.
- **`campaigns/infrastructure/http/HttpProductPageReader.ts`** — página de captcha da Amazon (`/errors/validateCaptcha`, comum em IP de datacenter) passa a ser registrada como `reason: challenge` no log, em vez de virar página vazia sem rastro.
- Testes: `parseProductPage` (priceToPay com offscreen vazio, fallback para o primeiro `a-offscreen` com valor).

### Fixed — api 0.49.4 — billing: webhook alinhado ao contrato do hub central e limites do plano

- **`integrations/billing/billing.routes.ts`** — a rota esperava tipos antigos (`subscription.created`/`cancelled`, `payment.*`) e lia `eventType`/`data.customerId`, que o hub não envia: todo evento real cairia em IGNORED. Agora lê `type` e `externalUserId` do corpo, valida `X-Application-Key` contra `BILLING_APPLICATION_KEY` (tempo constante, 401) antes do HMAC, e repassa tipo desconhecido ao use case (200 + recibo IGNORED).
- **`integrations/billing/ApplyBillingEventUseCase.ts`** — reescrito para os 9 tipos do contrato. Checagem de duplicado, leitura do tenant e checagem de `seq` saíram de fora da transação para dentro de um único `$transaction` com `SELECT … FOR UPDATE` na linha do tenant (eventos concorrentes do mesmo cliente serializam); recibo gravado em todo desfecho; P2002 no recibo (duplicado concorrente) vira DUPLICATE em vez de 500. `activated` de cliente desconhecido provisiona via `ProvisionTenantUseCase` (slug gerado, até 3 tentativas em `SlugTakenError`; P2002 de `billingCustomerId` = já provisionado). `updated` não reativa conta cancelada/suspensa; `payment_failed` suspende; `canceled`/`expired`/`refunded`/`chargedback` cancelam (TENANT_SUSPENDED só depois do commit); `trial_ended` é IGNORED. `planSlug` fora de `PLAN_SLUGS` não grava plano nem entitlements.
- **`integrations/billing/buildTenantSlug.ts`** (novo) — slug do tenant provisionado (`a-z0-9-` + sufixo aleatório) e nome a partir do e-mail quando o hub não manda `name`.
- **`integrations/billing/billingWebhookGuard.ts`** (novo), **`app/routes.ts`**, **`app/server.ts`** — produção com billing ligado e `EMAIL_SENDER=noop` (ou `hub`, que ainda cai no noop) não registra o webhook e loga erro: fail-closed, o hub reenvia quando o e-mail estiver configurado. Fora de produção segue só o aviso.
- **`integrations/infrastructure/email/EmailSenderFactory.ts`** — `EMAIL_SENDER=hub` lançava erro e derrubava todo provisionamento com 500; agora loga erro e usa o noop.
- **`campaigns/infrastructure/repositories/PrismaOfferDispatchRepository.ts`** — `claimDue` só reivindica envios de tenant `ACTIVE`: conta suspensa/cancelada pelo billing continuava disparando ofertas. Os envios ficam QUEUED e saem se a conta for reativada.
- **`sessions/application/use-cases/CreateSessionUseCase.ts`**, **`presentation/routes/session.routes.ts`** — entitlement `whatsapp_sessions` não era aplicado: criar sessão além do plano agora responde PLAN_LIMIT_REACHED. Entitlement ausente = ilimitado (tenant sem plano sincronizado não regride).
- **`prisma/seed.ts`** — o upsert de usuários redefinia `passwordHash` para a senha do repositório a cada execução; agora a senha só entra na criação. O seed aborta se `DATABASE_URL` não for local (`localhost`, `127.0.0.1`, `::1`, `postgres`, `db`) sem `SEED_ALLOW_REMOTE=1`.
- **`ApplyBillingEventUseCase.ts`**, **`billing.routes.ts`** (revisão) — `subscription.activated` de cliente novo sem e-mail ou com `planSlug` inválido gravava IGNORED e respondia 200: o cliente pagante ficava sem conta e o hub dava o evento por entregue. Agora não grava recibo, loga erro (`eventId`, `externalUserId`, motivo) e a rota responde 422 `{ error: 'unprovisionable', reason }` (`missing_email` | `invalid_plan_slug`): o hub retém e o evento vai para a fila DEAD com replay. Tenant já existente com slug inválido segue como antes (status aplicado, plano não, 200).
- **`ApplyBillingEventUseCase.ts`** — `$transaction` com `{ timeout: 15000, maxWait: 5000 }` explícito; tipo desconhecido e `trial_ended` de tenant conhecido avançam a marca d'água (mesma `updateMany` condicional) além do recibo IGNORED, e a checagem de `seq` vale também para eles. Cliente desconhecido continua sem marca d'água.
- **`billing.routes.ts`** — `X-Event-Id` presente e diferente do `eventId` do corpo → 400 `event_id_mismatch`; ausente é aceito.
- **`app/server.ts`** — a reconciliação periódica ligava com `BILLING_ENABLED` mesmo com o webhook bloqueado pelo guard (produção com noop/hub); agora só liga quando `billingWebhookBlockReason(env)` é null.
- **`sessions/domain/contracts/ISessionRepository.ts`**, **`infrastructure/repositories/PrismaSessionRepository.ts`**, **`CreateSessionUseCase.ts`** — contagem + criação de sessão não eram atômicas (criações simultâneas passavam do limite). Novo `createWithinLimit`: `pg_advisory_xact_lock(hashtext('session-limit:' || tenantId))`, contagem e criação na mesma transação (mesmo padrão de `createWithinDailyLimit` das ofertas); o use case usa esse caminho quando o plano tem limite.
- Testes: `ApplyBillingEventUseCase` (provisiona, slug ocupado, plano inválido, duplicado e duplicado concorrente, OUT_OF_ORDER, updated × cancelado, suspensão/cancelamento + evento, trial, tipo desconhecido), `billing.routes` (`inject`: chave, HMAC, mapeamento do contrato, 400, 422, `X-Event-Id`), `billingWebhookGuard`, `buildTenantSlug`, `CreateSessionUseCase` (limite), `PrismaSessionRepository.createWithinLimit` (lock → contagem → criação), SQL do `claimDue` e caso de integração de tenant suspenso; `applyPlanSideEffects.test` passou a usar slug válido.

### Fixed — api 0.49.3 — foto WebP não aparecia no WhatsApp Android

- **`media/domain/services/inlineImageFormat.ts`**, **`media/domain/contracts/IImageTranscoder.ts`**, **`media/infrastructure/sharp/SharpImageTranscoder.ts`** (novos) — fotos de oferta do ML (896 em 7 dias) saíam como imagem `image/webp`: o iPhone exibe, o WhatsApp Android descarta a mensagem inteira e o envio fica SENT. O app oficial sempre manda JPEG. Regra de domínio decide quem converte (só WebP); sharp gera JPEG com orientação EXIF, fundo branco e sem metadados.
- **`chat/application/use-cases/SendStoredMediaMessageUseCase.ts`** — ofertas (gerador e monitoramento): a cópia por mensagem sai em JPEG e a mensagem grava `image/jpeg`; a foto no store não muda, então ofertas já enfileiradas também saem corrigidas.
- **`chat/application/use-cases/SendMediaMessageUseCase.ts`** — foto WebP enviada pelo Chat do painel vira JPEG antes da promoção (mesmo caminho da nota de voz; original apagado após `CONSUMED`).
- **`media/infrastructure/mediaContainer.ts`**, **`chat/infrastructure/chatMediaContainer.ts`**, **`chat/presentation/routes/chat.routes.ts`** — injeção do `imageTranscoder`. Nada muda no adapter do Baileys.
- Testes: `inlineImageFormat`, `SharpImageTranscoder` (sharp real), `SendStoredMediaMessageUseCase` e `SendMediaMessageUseCase` (WebP, PNG/JPEG intactos, falha na conversão). Docs: `chat-midias-anexos.md` ("Foto WebP"), `gerador-de-ofertas.md`.

### Fixed — api 0.49.1 — monitoramento: links `meli.la` e `br.shp.ee` caíam em "Loja não suportada"

- **`campaigns/domain/services/parseProductPage.ts`** — vitrine social do ML (`meli.la` → `/social/<etq>?ref=…`): card de anúncio fora de catálogo vem com `product_id` vazio e o id em `metadata.id`; o parser só lia `product_id` e devolvia `productRef: null` (226 capturas ignoradas em 14 dias em produção). Agora cai para `metadata.id` e expõe `productRefCatalog` (`true` = `/p/MLB…`, `false` = `produto…/MLB-…`).
- **`campaigns/application/use-cases/BuildTenantAffiliateLinkUseCase.ts`** — `mlRefFromPage` monta a URL do `createAffiliateLinks` conforme `productRefCatalog`, em vez de assumir catálogo sempre.
- **`campaigns/domain/services/detectMarketplace.ts`**, **`infrastructure/http/HttpShortLinkExpander.ts`** — `shp.ee`/`br.shp.ee` (encurtador atual da Shopee BR) e `a.co` (Compartilhar da Amazon) na allowlist e na lista de curtos; `click1.mercadolivre.com.br` (rastreio) na lista de curtos. Antes o link era recusado antes de qualquer rede.
- **`BuildTenantAffiliateLinkUseCase.ts`**, **`automation/.../ProcessPendingCapturedOffersUseCase.ts`**, **`IMonitorPorts.ts`** — ofertas do ML saíam sem foto em modo original mesmo com a busca da foto do produto ligada: a página `/p/MLB…` cai no captcha do ML para o servidor (5 fotos em 57 em 14 dias). Título, preços e foto que a vitrine social já entregou agora seguem com o link (`product`) e o processador os usa antes de reler a página, para a foto em modo original e para o texto em modelo/IA.
- Testes: `parseProductPage`, `detectMarketplace`, `HttpShortLinkExpander.isShortLink`, `BuildTenantAffiliateLinkUseCase` (item fora de catálogo, dados da vitrine), `ProcessPendingCapturedOffersUseCase` (produto vindo do link). Docs: `monitoramento-grupos.md`, `gerador-de-ofertas.md`.

### Added — app 0.58.0 — página pública de Suporte

- **`features/support/strings.ts`**, **`pages/SupportPage.tsx`** (novos) — rota pública `/suporte` (sem login): canais de atendimento, FAQ da extensão (não encontrada, ML "Não logado", desconectar, dados lidos), conta/plano/sessões, LGPD. É a "URL do suporte" declarada na Chrome Web Store.
- **`components/PublicDocumentPage.tsx`** (novo) — layout compartilhado das páginas públicas (cabeçalho com marca, alternância de tema, seções com `**prefixo:**`, links automáticos para e-mail/URL/rota). `PrivacyPolicyPage` passou a usá-lo; `PolicySection` virou alias de `DocumentSection`.
- **`pages/LoginPage.tsx`** — link "Suporte" no rodapé, ao lado da Política de Privacidade.

### Added — extension 3.2.1 — recursos gráficos da loja

- **`scripts/store-assets.mjs`** (`pnpm store:assets`) — gera em `store-assets/` o ícone 128 (arte 96 px + margem), o bloco promocional 440×280 e o letreiro 1400×560 a partir de `app/public/assets/brand/logo-512.png`, via `sharp` da API. Pasta ignorada pelo git.
- **`docs/extensao-publicacao-chrome-web-store.md`** — textos da aba Privacidade prontos para colar (≤1.000 caracteres por campo), categoria correta, URLs de política e suporte, pendências atualizadas, nota sobre suporte × hub central.

### Added — app 0.57.0 — Política de Privacidade pública

- **`features/privacy-policy/strings.ts`**, **`pages/PrivacyPolicyPage.tsx`** (app 0.57.0, novos) — Política de Privacidade como rota pública `/politicas-de-privacidade` (sem login, light/dark, marca só via `APP_NAME`): coleta (cookies de sessão do Mercado Livre, cookie de login, logs), permissões `cookies`/`storage`/`alarms`, uso, compartilhamento (infra, marketplaces, mensageria, IA, billing), tratamento/segurança, direitos LGPD e contato. É a URL declarada na Chrome Web Store.
- **`pages/LoginPage.tsx`** — link discreto "Política de Privacidade" no rodapé, abre em nova aba (`rel=noopener noreferrer`).
### Added — extension 3.2.1 — empacotamento de produção (CRX + Chrome Web Store)

- **`scripts/extension-id.mjs`** (novo) — calcula o ID da extensão a partir da `.pem` (ou do `key` do manifest) e falha se os dois divergem. `pnpm keys:id`.
- **`scripts/keys-generate.mjs`** (novo) — gera par RSA 2048 PKCS#8 em `.keys/` sem sobrescrever; imprime `key` e ID. `pnpm keys:generate`.
- **`scripts/pack-crx.mjs`** (novo) — `chrome --pack-extension` assinado com a `.pem` → `release/<name>-<versão>.crx` (CRX3). Recusa `dist/` de loja e `key` divergente. `pnpm pack:crx`.
- **`scripts/pack-store.mjs`** (novo) — zip do conteúdo de `dist/` sem `key` → `release/*-store.zip`; `--with-key` só no primeiro upload. `pnpm pack:store` / `pack:store:first`; `pnpm release` encadeia tudo.
- **`docs/extensao-publicacao-chrome-web-store.md`** (novo) — chaves, ID, build, CRX, zip, passo a passo do painel do desenvolvedor, textos da listagem (pt-BR/en), práticas de privacidade, política de privacidade (URL oficial `https://app.copysync.app/politicas-de-privacidade`), pendências.

### Fixed — extension 3.2.1

- **`package.json`** — `build:store` não exportava `STORE_BUILD=true`, então o `check-dist` nunca validava a remoção do `key` no build de loja.
- **`webpack.js`**, **`scripts/check-dist.mjs`**, **`scripts/pack-store.mjs`** — build de loja em `dist-store/`; `dist/` nunca fica sem `key`. Extensão carregada sem compactação de `dist/` durante um build de loja ganhava ID derivado do caminho (`hhbecpm…`) e o painel não a detectava. `check-dist` falha se `dist/manifest.json` estiver sem `key`.
- **`README.md`** (extensão) — descrevia popup, login por senha e content script removidos na 3.0.0; alinhado à arquitetura atual e aos comandos de empacotamento.

### Changed — monitoring (app 0.56.1) — foto da sessão no chip "Envia por"

- **`features/monitoring/components/SessionAvatar.tsx`** — foto da sessão (ícone sem foto, blur `monitoring.sessionAvatar`) extraída do seletor para uso comum.
- **`BroadcastGroupsCard.tsx`** — chip "Envia por <sessão>" ganha a foto da sessão em 16 px, na altura do texto; **`MonitoringPage.tsx`** repassa `sessionAvatarOf`.

### Fixed — monitoring (api 0.49.0 · app 0.56.0) — salvar grupos de disparo com "Valor fora do permitido"

Causa: grupo (sessão + JID) que já é destino do monitoramento de outra sessão voltava 422
`GROUP_MONITOR_INVALID_INPUT` (campo `groups`), e o painel não tinha como saber qual grupo nem por quê.

#### Backend

- **`shared/errors/internal/GroupMonitorErrors.ts`** — `GroupMonitorBroadcastTakenError` (409 `GROUP_MONITOR_BROADCAST_TAKEN`, meta com a sessão do outro monitoramento) e `GroupMonitorDuplicateGroupError` (422 `GROUP_MONITOR_DUPLICATE_GROUP`: mesmo JID por duas sessões na lista, a oferta sairia duas vezes no grupo).
- **`GroupMonitorConfigUseCases.ts`**, **`GroupMonitorDTO.ts`**, **`groupMonitoring.schema.ts`** — config devolve `takenBroadcastGroups`; validação usa os erros novos.

#### Frontend

- **`GroupPickerDialog.tsx`** — setas ↑↓ nos selecionados (ordem de envio); grupos tomados por outro monitoramento ou já escolhidos por outra sessão ficam bloqueados com o motivo; selecionado com problema mostra aviso e desliga o Salvar.
- **`utils/apiErrors.ts`**, **`strings.ts`**, **`api.types.ts`**, **`MonitoringPage.tsx`** — mensagens dos códigos novos e `takenBroadcastGroups` repassado ao seletor.

### Breaking Changes

- `PUT /config/broadcast-groups`: destino de outro monitoramento passa de 422 `GROUP_MONITOR_INVALID_INPUT` para 409 `GROUP_MONITOR_BROADCAST_TAKEN`; mesmo JID por duas sessões, antes aceito, agora é 422 `GROUP_MONITOR_DUPLICATE_GROUP`.

### Added — monitoring (app 0.55.0) — sessão de cada grupo no seletor de disparo

- **`features/monitoring/components/GroupPickerDialog.tsx`** — com sessão cruzada, a linha da sessão dona de cada grupo ganha a foto da sessão em 16 px (`SessionAvatar`, blur `monitoring.sessionAvatar`), e a lista de disponíveis ganha chips de filtro "Todas" + uma por sessão conectada (tooltip com o nome, `aria-pressed`), persistidos em `monitoring.picker.sessionFilter.<mode>.<sessionId>`.
- **`features/monitoring/strings.ts`** — `sessionFilterLabel`, `sessionFilterAll`, `sessionFilterAria`.

### Fixed — monitoring (api 0.48.1) — oferta Shopee saindo só com texto

- **`automation/application/use-cases/ProcessPendingCapturedOffersUseCase.ts`** — no modo `ORIGINAL` com texto além do link, o produto nunca era lido, então captura sem foto na mensagem (link com prévia, vídeo) saía só com texto. Era a maioria das ofertas Shopee (94 de 121 em 3 dias eram `TEXT`). Agora, sem foto na mensagem, a foto do produto (`IMonitorProductReader` + `IMonitorImageStore`) entra como fallback, melhor esforço (`productImageOnly`: falha vira só texto, log `captured offer product image unavailable`). "Sem dados do produto" também aproveita a foto se vier.
- **`ProcessPendingCapturedOffersUseCase.test.ts`** — casos de texto sem foto, leitura do produto falhando e só link com `enrichLinkOnly` desligado.

### Changed — planos LITE / PRO / MAX (api 0.48.0 · app 0.54.1)

#### Backend — slugs de plano

- **`tenants/domain/planPresets.ts`** — `PLAN_SLUGS` passa a `COPYSYNC_LITE`, `COPYSYNC_PRO`, `COPYSYNC_MAX` (eram `STARTER`, `PROFISSIONAL`, `BUSINESS`), alinhados aos nomes da vitrine.
- **`20261031000000_rename_plan_slugs`** — data migration renomeia `plan_entitlement_presets.planSlug` e `tenants.planSlug`. Produção sem tenant com plano nem evento de billing na data; o hub deve emitir os slugs novos.

#### Frontend — nomes exibidos

- **`features/plans/catalog.ts`**, **`plans/strings.ts`**, **`offers/strings.ts`**, **`monitoring/strings.ts`** — Starter → LITE, Profissional → PRO, Business → MAX no banner de planos, selos do menu e avisos de upgrade.

### Breaking Changes

- Contrato com o hub: `planSlug` dos eventos da CopySync agora é `COPYSYNC_LITE | COPYSYNC_PRO | COPYSYNC_MAX`. Slug antigo cai em preset inexistente (sem entitlements).

### Changed — monitoring (app 0.54.0) — telas do Monitoramento redesenhadas

Página sem hierarquia (cards iguais, liga/desliga no meio, alertas dominando o topo) virou hero com status + fluxo
origem → destino. Doc: `docs/monitoramento-grupos.md` §5.

#### Frontend — monitoring

- **`MonitoringHero.tsx`** (novo), **`MonitoringPage.tsx`** — hero com anel de radar, status "Ativo · capturando" e
  etapas (sessão, monitorados, disparo, lojas) com ação direta; estado vazio explica o recurso (copy "nenhuma sessão"
  correta). Trocar de sessão fecha o seletor e limpa o rascunho dele da sessão anterior (`clearPickerDraft`).
- **`MonitorCard.tsx`**, **`monitoringStyle.ts`** (novos) — cards sem borda, sombra do tema, pílulas de vidro, tons
  semânticos; `focusRingSx` (anel de foco) e `REDUCED_MOTION` (pulso e transições param com
  `prefers-reduced-motion`).
- **`CredentialAlerts.tsx`** — alertas em linhas compactas (ícone + 1 frase + ação); `aria-label` da região dizia
  "Ofertas capturadas", corrigido.
- **`BroadcastGroupsCard.tsx`**, **`MonitoredGroupsCard.tsx`**, **`GroupUsageChip.tsx`** — desfazer remoção
  reinsere na lista atual (`reinsertGroup`), não restaura cópia velha; nomes resolvidos por jid após reload; avatar
  sem iniciais e com blur; contador "n/max no plano".
- **`GroupPickerDialog.tsx`** — duas colunas (md+) / abas (xs) para disponíveis × selecionados; motivo de item
  bloqueado visível (não só no tooltip); busca, aba e keywords abertas persistidas por sessão.
- **`MonitoringSettingsForm.tsx`**, **`OperatingWindowField.tsx`**, **`FieldLabel.tsx`**, **`settingsDraft.ts`** —
  card mestre "Monitoramento ativo"; modo de texto em `radiogroup` com setas/Home/End (`textModeForKey`) no lugar do
  `ToggleButtonGroup`; barra de salvar com `aria-live`; "marcar todos" travado pelo plano conta como desligado
  (`effectiveDraft`), sem rascunho "sujo" fantasma.
- **`CapturedOffersList.tsx`**, **`useCapturedOffers.ts`** — filtros persistidos (Todas · Precisa de ação · Na fila ·
  Em andamento · Ignoradas) com contagem parcial sinalizada; horário relativo pt-BR pelo relógio do servidor
  (`serverNow`), com data quando não é hoje; corrida entre polling e "Carregar mais" corrigida; menos chips por
  linha; "foto indisponível" (`ImageOff`) só quando `imageUnavailable`.
- **`privacyFlags.ts`** — flags `monitoring.sessionAvatar` e `monitoring.keywords`.
- **`OperatingWindowField.tsx`** — janela noturna sem o ícone `MoonStar` (estrela); nenhum ícone/efeito de brilho
  (`Sparkles`) na tela.
- **`SendQueuePanel.tsx`**, **`OfferControls.tsx`** — Fila de envio no xs: título em cima e ações em linha embaixo
  (descrição não vira 1 palavra por linha); spinners param com `prefers-reduced-motion`.
- **`strings.ts`** — textos novos; testes novos para hero, cards, seletor, formulário, lista e `settingsDraft`.

### Changed — offer-story (app 0.53.1) — telas do Story de Oferta mais atraentes

- **`templates/layouts/*.ts`**, **`storyParts.ts`**, **`storyLayoutModel.ts`** (api 0.47.1) — 8 templates redesenhados com identidade própria: foto em sticker grande, preço dominante, selo `-X% OFF`, cupom em ticket e chamada "Toque no link" com área do sticker; zonas seguras do Instagram; fontes Poppins, Archivo Black, Caveat Brush e DM Serif Display. `boxShadow` limitado a blur 50 px (panic do resvg acima disso).

#### Frontend — offerStory

- **`OfferStoryHero.tsx`** (novo) — cabeçalho com anel de story, indicador de etapas acessível (`<ol>`,
  `aria-current`) no lugar do `Stepper` e leque de miniaturas (md+).
- **`TemplateCard.tsx`**, **`TemplateStep.tsx`** — miniaturas sem a moldura escura grossa: cantos 16px, sombra,
  elevação/zoom no hover, seleção por anel em gradiente + check, estrela em vidro; abas em pílula com contagem;
  barra de ação com o template escolhido.
- **`ProductStep.tsx`** — duas colunas no md+ com prévia do template (sem metade vazia), cupom em cartão.
- **`GeneratingOverlay.tsx`** — etapas animadas ("Lendo o produto", "Escrevendo o título", "Montando a arte").
- **`ResultStep.tsx`**, **`DeviceFrame.tsx`** (substitui `PhoneFrame.tsx`) — celebração, celular de bezel fino sem
  entalhe sobre a arte, botão "Compartilhar no Stories" em gradiente, passo a passo "Como postar"; ações acima da
  dobra em 390px.
- **`storyStyle.ts`** (novo), **`strings.ts`** — gradientes/sombras só com tokens do tema; textos novos.
- **`useOfferStoryWizard.ts`** — arte do passo 3 + metadados persistidos na aba (`offerStory.result`, v1, separado do
  rascunho): reload no passo 3 mantém a arte. `restoreResult` valida a forma; `dropStaleResult` descarta arte de
  template fora do catálogo; cota estourada não quebra (salvo apagado antes de gravar → reload volta ao passo 2).
- **`ResultStep.tsx`**, **`ProductStep.tsx`**, **`storyStyle.ts`** — sem ícones/efeitos sparkles: sucesso com
  `CircleCheckBig`, "Gerar arte" com `ImagePlus`, removidos os brilhos CSS (`twinkle`) em volta do celular.

### Added — offer-story (api 0.47.0 · app 0.53.0) — Story de Oferta

Cola o link do produto → arte 1080×1920 JPEG para o story do Instagram (foto, título curto por IA, preço, cupom). Só
Business (`offer_story_enabled`). Arte não é salva nem leva link. Doc: `docs/story-de-oferta.md`.

#### Backend — offer-story

- **Migration `20261030000000_add_offer_story_entitlement`** (só dados) — presets Starter/Profissional `false`
  explícito e Business `true` + backfill em `tenant_entitlements` por `planSlug` (`ON CONFLICT DO NOTHING`).
- **`entitlementKeys.ts`**, **`planPresets.ts`** — `offer_story_enabled` false/false/true, travado no teste. Ausente = bloqueado.
- **`offer-story/domain/`** — `offerStoryTemplates.ts` (8 templates originais), `offerStoryRules.ts` (cupom ≤ 20,
  desconto 1–90, título ≤ 60), `computeStoryPrice.ts` (tabela de preço pura), `storyHeadline.ts`, `IOfferStoryRenderer.ts`.
- **`ListOfferStoryTemplatesUseCase.ts`**, **`RenderOfferStoryUseCase.ts`** — gate, extração por
  `ResolveAffiliateProductUseCase`, foto via `IOfferImageFetcher` e título via `IAiTextGenerator`
  (`offer_story_headline`) em paralelo com fallback; avisos `NO_IMAGE`/`NO_PRICE`/`AI_FALLBACK`.
- **`SatoriOfferStoryRenderer.ts`**, **`offerStoryFonts.ts`**, **`adapters/templates/`** — satori → resvg → sharp
  (JPEG q85 mozjpeg); `RenderSlots` (2 simultâneos + até 8 na fila por processo, fila cheia → `503
  MEDIA_PROCESSOR_UNAVAILABLE`); fontes por `__dirname` (`OFFER_STORY_FONTS_DIR`); desconto que zera o preço → sem preço (`NO_PRICE`). Dependências `satori` e `@resvg/resvg-js`.
- **`api/assets/offer-story/fonts/`**, **`api/Dockerfile`** — fontes OFL (Inter, Anton, Pacifico) e `COPY assets ./assets` no runner.
- **`offerStory.routes.ts`**, **`offerStoryContainer.ts`**, **`rateLimitPresets.ts`** — `GET /api/offer-story/templates`,
  `POST /api/offer-story/render` (JSON com data URL base64, para o painel manter o `code` do erro); `offerStoryRender` 60/h por tenant.
- **`OfferStoryErrors.ts`** — `OFFER_STORY_TEMPLATE_NOT_FOUND` (400), `OFFER_STORY_PRODUCT_INCOMPLETE` (422).
- **`renderOfferStoryThumbnails.ts`** — `pnpm story:thumbs` gera os thumbnails do painel com o mesmo renderer.

#### Frontend — offerStory

- **`features/offerStory/`** — `OfferStoryPage.tsx` (Stepper em 3 passos), `TemplateStep`/`TemplateCard` (favoritos),
  `ProductStep`, `GeneratingOverlay`, `ResultStep`/`PhoneFrame` (compartilhar, baixar, copiar link), `shareImage.ts`,
  `productForm.ts`, `useOfferStoryWizard.ts` (`usePersistedState` escopo `tab`), `useOfferStoryFavorites.ts` (escopo `browser`).
- **`app/public/assets/offer-story/<id>.webp`** — thumbnails 360×640.
- **`features/plans/planGate.ts`** — `isPlanFeatureUnavailable` movido da vitrine (compartilhado).
- **`features/offerStory/planGate.ts`** — `offerStoryUpgradePath`.
- **`offerStory/productForm.ts`**, **`strings.ts`** — mensagens para `AFFILIATE_API_ACCESS_DENIED`/`AFFILIATE_CREDENTIAL_REJECTED`
  (no campo do link), `AFFILIATE_API_RATE_LIMITED`, `AFFILIATE_API_UNAVAILABLE` e `MEDIA_PROCESSOR_UNAVAILABLE` (aviso geral).
- **`AppLayout.tsx`**, **`AppRoutes.tsx`**, **`plans/strings.ts`** — rota `/offer-story`, menu com selo "Business",
  aviso `featureNotice.offerStory` em `/plans`.
- **`privacyFlags.ts`** — tela `offerStory` (`offerStory.art`, `offerStory.link`).

### Fixed — storefront/campaigns (api 0.46.1 · app 0.52.1) — oferta ML "Segurança", copiar endereço

#### Backend — campaigns

- **`mercadoLivreProductUrl.ts`** (novo, domain/services) — `canonicalMercadoLivreProductUrl`: catálogo `[/slug]/p/MLB…` com query de carrinho/filtro (`pdp_filters`, `sid=cart`…) é lido como `https://www.mercadolivre.com.br/p/MLB…`; item `MLB-…` perde só query/fragment. Só a leitura muda: `sourceUrl` e link de afiliado seguem como colados. `isMercadoLivreChallengeUrl`: `/gz/account-verification`, `/gz/webdevice`, captcha.
- **`HttpProductPageReader.ts`** — lê a URL canônica do ML; redirect para a verificação do ML (ou página servida nela) → página ausente (`reason: challenge`), sem buscar o corpo. Causa raiz: a ML responde 302 para `/gz/account-verification?go=…` a fetch de servidor (confirmado inclusive com a URL limpa); o leitor seguia o salto (mesmo host, allowlist) e gravava o título da página de verificação.
- **`parseProductPage.ts`** — `isGenericSiteTitle` também reconhece título de verificação (`Segurança — Mercado Livre`, `Verificação de segurança`, `captcha`…): nunca vira título de oferta. Vale para o gerador e a vitrine.
- API pública `api.mercadolibre.com` (`/products/{id}`, `/items/{id}`) exige token (401/403 sem `Authorization`): **não** usada como fallback.

#### Frontend — storefront

- **`useCopyToClipboard.ts`** (novo) — cópia com feedback de 2 s e aviso de falha; usado por `StorefrontHeader.tsx` e `StorefrontConfigCard.tsx`.
- **`StorefrontConfigCard.tsx`** — ícone de copiar ao lado do endereço no resumo (Tooltip "Copiar endereço"/"Copiado", `aria-label`); prop `onCopyFailed`.
- **`OfferRow.tsx`**, **`strings.ts`** — oferta sem título mostra "Sem título — edite antes de publicar" em vez de linha vazia (também na confirmação de apagar).

### Added — storefront (api 0.46.0 · app 0.52.0) — Página de Ofertas por subdomínio

Vitrine pública do tenant em `https://<nome>.<domínio de links>` (mesmo domínio do rodízio) com capa, foto, categorias e ofertas com link de afiliado. Só Profissional e Business (`storefront_enabled`). Doc: `docs/pagina-de-ofertas.md`.

#### Backend — storefront

- **Migration `20261029030000_add_storefront_and_public_slug_claims`** — `storefronts`, `storefront_offers`, `public_slug_claims` (dono único de `<slug>.<domínio>`, CHECK por `kind`), `premium_slug_grants`, `link_domains.premiumNames`; backfill de 1 claim por rodízio (`ON CONFLICT DO NOTHING`); preset `storefront_enabled` (Starter `false` explícito) + backfill em `tenant_entitlements`. **`20261029040000_add_premium_slug_audit_actions`** — ações de auditoria de concessão.
- **`entitlementKeys.ts`**, **`planPresets.ts`** — `storefront_enabled` false/true/true, travado no teste contra a vitrine. Ausente = bloqueado.
- **`storefront/domain/`** — entidades, `storefrontRules.ts` (nome 2–60, subtítulo ≤ 80, título ≤ 140, `#RRGGBB`, limites 200/60, presets de imagem) e `storefrontCategories.ts` (17 categorias com rótulo pt-BR).
- **`SharpStorefrontImageProcessor.ts`**, **`StorefrontMediaStore.ts`** — foto 320×320, capa 1500×500, oferta ≤ 600 px, WebP q80 sem EXIF; formato pelo conteúdo, 40 MP no máximo; arquivos `storefront-<uuid>.webp` (só esse padrão é apagado). `sharp` 0.34.5 vira dependência direta.
- **Use cases** (`Get`/`Save`/`CheckStorefrontSlug`/`Set`/`RemoveStorefrontImage`/`ExtractStorefrontOffer`/`Update`/`SetStatus`/`Reorder`/`DeleteStorefrontOffer`/`Preview`/`RenderPublicStorefront`/`ApplyPlanToStorefront`) — gate do plano, limites, ordem pelo conjunto exato da aba, Shopee com link gerado pela credencial ou colado com `attributionVerified = false`.
- **`ResolveAffiliateProductUseCase.ts`** (campaigns) — passos de allowlist, expansão e dono do link extraídos de `GenerateOfferUseCase.ts`, usados pelo gerador e pela vitrine.
- **`storefront.routes.ts`**, **`StorefrontPresenter.ts`**, **`storefront.schema.ts`** — `/api/storefront/*`; rate limit por tenant (`perTenantRateLimit`, presets `storefrontSlug`/`storefrontPreview`/`storefrontExtract` em `rateLimitPresets.ts`).
- **`renderStorefrontPage.ts`**, **`storefrontPageTemplate.ts`** — página sem JS, tudo escapado, filtro por CSS, OG, imagens só de `S3_PUBLIC_URL`; mesmo template no preview.
- **`StorefrontErrors.ts`** — `STOREFRONT_SLUG_PREMIUM`, `STOREFRONT_OFFER_LIMIT`, `STOREFRONT_PUBLISHED_LIMIT`, `STOREFRONT_NOT_FOUND`, `STOREFRONT_ORDER_INVALID`.
- **`applyPlanSideEffects.ts`** — efeitos de plano numa função só (rodízio + página `PAUSED_BY_PLAN`/`ACTIVE`), chamada por `SyncTenantEntitlementsUseCase.ts` e `ApplyBillingEventUseCase.ts` na mesma tx.

#### Backend — link-rotation

- **`IPublicSlugRegistry.ts`**, **`PrismaPublicSlugRegistry.ts`**, **`decideSlugAvailability.ts`** — registro único de subdomínio (`check`/`claim`/`move`/`release`) com 6 estados; create/rename/delete do rodízio passam por ele na mesma transação.
- **`GrantPremiumSlugUseCase.ts`**, **`RevokePremiumSlugUseCase.ts`**, **`ListPremiumSlugGrantsUseCase.ts`**, **`linkDomainAdmin.routes.ts`** — `premiumNames` no domínio (máx. 1000) e concessão pelo super-admin com `AuditLog`.
- **`publicLink.routes.ts`**, **`publicLinkComposition.ts`**, **`app.ts`** — hook por Host tenta o rodízio e, no `not_found`, renderiza a página (`pageRenderers`); CSP com hash do `<style>` renderizado e `public, max-age=60` só na vitrine com ofertas.

#### Frontend

- **`AppLayout.tsx`**, **`NavItemBadge.tsx`** — selo "Profissional" no item Página de Ofertas (Tooltip no menu recolhido).
- **`features/storefront/planGate.ts`** — redireciona para `/plans?feature=storefront` só em `PLAN_FEATURE_UNAVAILABLE`.
- **`PlansFeatureNotice.tsx`**, **`PlansPage.tsx`**, **`plans/strings.ts`** — aviso de upgrade da Página de Ofertas.
- **`catalog.ts`** — benefício "Página de Ofertas" em Profissional/Business e `PREMIUM_SLUG_OFFER` (placeholder, fora de `PLAN_CATALOG`).
- **`PremiumGrantsDialog.tsx`**, **`NamesField.tsx`**, **`LinkDomainDialog.tsx`**, **`usePremiumGrants.ts`** — nomes especiais e concessões na tela admin de domínios.
- **`privacyFlags.ts`** — tela `storefront` (nome, foto, capa, endereço, título e imagem de oferta).

### Fixed — link-rotation

- **`slugRules.ts`** — o grupo opcional da regex aceitava slug de 1 caractere; agora `^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$` (mín. 3).

### Changed — docs

- **`docs/pagina-de-ofertas.md`** (novo), **`docs/rodizio-de-links.md`** (registro único, nomes especiais, regex), **`docs/produto-roadmap.md`** (item 12 ✅), **`docs/planos.md`**, **`AGENTS.md`**.

#### Operação (após o deploy)

- Rodar de novo o backfill idempotente de `public_slug_claims` (janela de deploy, design §3).
- `S3_PUBLIC_URL` precisa estar configurado para as imagens aparecerem na página pública.

### Changed — link-rotation (api 0.45.1 · app 0.51.1) — identidade na página pública do link

- **`publicLinkLayout.ts`**, **`publicLinkPages.ts`** — grupo numa linha com a foto à esquerda (ou a inicial do nome), como na lista do WhatsApp; favicon, logo no rodapé e imagem de prévia (`og:image`: foto do grupo ou ícone da marca). Arquivos vêm do painel (`PANEL_URL`) e a foto do armazenamento de mídia (`S3_PUBLIC_URL`): o navegador baixa direto deles, a API não serve imagem. CSP libera imagem só dessas duas origens; foto de outra origem é ignorada.
- **`ResolvePublicLinkUseCase.ts`**, **`PrismaLinkRotationPublicStore.ts`** — resolução devolve `groupAvatarUrl` do grupo escolhido.
- **`linkDomainRules.ts`**, **`linkDomainAdmin.schema.ts`**, **`rules.ts`** (painel) — nomes reservados extras por domínio: limite de 100 para 1000 (conferidos só ao criar/renomear link). Aviso do painel lê a constante.

### Added — link-rotation (api 0.45.0 · app 0.51.0) — rodízio de links por subdomínio

O tenant ganha um link fixo (`https://<nome>.copysync.com.br`) para divulgar nas redes. Quem clica cai num grupo de WhatsApp dele com vaga, pela estratégia escolhida; grupo cheio sai do rodízio. Limites por plano: 1/1/2 links e 3/5/10 grupos (Starter/Profissional/Business). Doc: `docs/rodizio-de-links.md`.

#### Backend

- **Migration `20261029020000_create_link_rotation`** — `link_domains` (plataforma, sem `tenantId`), `link_rotations` (slug único por domínio), `link_rotation_groups`, `link_slug_reservations` (30 dias), `link_clicks` (90 dias). Data migration dos presets `link_rotations` e `link_rotation_groups`. FK da sessão em `NO ACTION` para o cascade do tenant passar.
- **`entitlementKeys.ts`**, **`planPresets.ts`** — chaves e presets novos, travados no teste contra a vitrine. Chave ausente = ilimitado (convenção do projeto).
- **`slugRules.ts`**, **`pickGroup.ts`**, **`classifyUserAgent.ts`**, **`publicHost.ts`**, **`hashClickIp.ts`** — regras puras: nome do link e sugestões, estratégias `BALANCED`/`SEQUENTIAL`/`WEIGHTED`/`RANDOM`, bot × webview × navegador, Host → domínio + nome, hash diário salgado do IP.
- **`IMessagingEngine.ts`**, **`BaileysMessagingEngineAdapter.ts`**, **`BaileysErrorTranslator.ts`** — `getGroupInviteLink` e `getGroupSummary` (membros e se a sessão é admin, cache de 15 min); 401/403 do WhatsApp vira `GROUP_INVITE_NOT_ALLOWED`.
- **Use cases do tenant** (`Create`/`Rename`/`Update`/`Delete`/`SaveLinkRotationGroups`/`Refresh`/`Stats`/`Overview`) — limite do plano, sugestões de nome livre, reserva de 30 dias, convite automático com `NEEDS_LINK` e link manual. Toda volta para `ACTIVE` respeita o plano.
- **Use cases do admin** — CRUD de domínio (hosts da plataforma recusados, `landingUrl` opcional só https) e teste de DNS com token HMAC, hostname do registro, anti-SSRF e sem seguir redirect.
- **`ResolvePublicLinkUseCase.ts`**, **`publicLink.routes.ts`**, **`templates/`** — página pública por Host: só subdomínio de domínio ativo (cache de 60 s), nunca host da API ou do painel. Só `/` e o probe; páginas HTML com CSP por hash, `no-store`, `noindex`. Bot recebe só a prévia; falha ao contar não bloqueia o redirecionamento.
- **`LinkRotationMemberSyncJob.ts`** — contagem de membros por sessão sob lease no banco, retenção de cliques 1×/h. Flag `LINK_ROTATION_MEMBER_SYNC_ENABLED` (padrão `false`).
- **`ApplyPlanLimitsToLinkRotationsUseCase.ts`** — rebaixo de plano pausa por plano o excedente; subida reativa. Ligado em `SyncTenantEntitlementsUseCase` e `ApplyBillingEventUseCase` (na transação). Sessão excluída pausa as rotações dela.
- **`linkRotation.routes.ts`**, **`linkDomainAdmin.routes.ts`** — `/api/link-rotation` e `/api/admin/link-domains`. Contrato em `.specs/features/link-rotation/api-contract.md`.
- **`env.ts`** — `LINK_CLICK_SALT`, `LINK_PROBE_SECRET` (≥ 32). Ausentes em produção desligam o recurso sem derrubar o boot.

#### Frontend

- **`LinkRotationPage.tsx`**, **`RotationCard.tsx`** — página no menu após Monitoramento: link com copiar, status, sessão, estratégia e estatísticas; excluir pelo menu "Mais ações" com confirmação. Estado vazio guiado.
- **`RotationConfigDialog.tsx`**, **`ConfirmRenameDialog.tsx`** — nome com prévia ao vivo, sugestões clicáveis, estratégia com descrição, confirmação de troca de nome.
- **`RotationGroupsDialog.tsx`**, **`RotationGroupItem.tsx`** — seleção com limite do plano, ordem, teto de pessoas (50–1024), peso, link manual e atualizar.
- **`PlanLimitBanner.tsx`**, **`planUpsell.ts`** — aviso animado de upgrade com o próximo plano do catálogo; sem movimento com `prefers-reduced-motion`.
- **`RotationStatsCard.tsx`** — cliques totais e de 7 dias, ocupação por grupo.
- **`AdminLinkDomainsPage.tsx`** — domínios da plataforma (super-admin), teste de DNS com motivo traduzido e passo a passo de DNS.
- **`privacyFlags.ts`** — tela `linkRotation` (link e apelido, sessão, nome e foto de grupo, link de convite).
- **`catalog.ts`** — limites do rodízio na vitrine e hint corrigido (falava de credenciais).

#### Operação (antes de liberar aos tenants)

- Render: criar `LINK_CLICK_SALT` e `LINK_PROBE_SECRET` (32+ caracteres aleatórios) e `LINK_ROTATION_MEMBER_SYNC_ENABLED=true`.
- Super-admin: cadastrar `copysync.com.br` em Domínios de links e rodar o teste.
- Depois do deploy, `https://<qualquer>.copysync.com.br/health` passa a dar 404: o host público só serve o link.

### Added — campaigns/automation (api 0.44.0 · app 0.50.0) — janela em todo envio, pausa global e captura fora do horário

Monitoramento com janela 06:00–20:00 enviou das 17:00 às 23:00: a janela só ancorava o início de cada oferta e 36 capturas × 11 grupos formaram 6 h de fila. Docs: `docs/fila-de-envio.md` §2.5–2.6, `docs/monitoramento-grupos.md` §2.2.

#### Backend

- **`PrismaOfferDispatchRepository.ts`** (`claimDue`) — oferta do monitoramento só sai dentro da janela da configuração de ORIGEM (`Offer.monitorConfigId`, novo; sessão cruzada envia por outra sessão), minuto do dia em São Paulo em SQL, janela noturna inclusive, seja quando for agendada; tenant com pausa global não sai. `laneState` ignora oferta vencida. `openNotBefore` (só horários dos abertos `QUEUED`/`SENDING`) substitui `laneTails` no fim da faixa. `skipExpired` fecha em lote QUEUED de oferta SENDING vencida antes do claim (vencidos acumulados na pausa não atrasam os válidos um por tick; PAUSED fica intacta). `laneState.lastClaimedAt` conta `SEND_TIMEOUT` como último envio em `claimedAt + 120 s` (prévia nunca antes da liberação real). Filtro no candidato: captura fora da janela não prende o gerador. `openSessionIds`. Testado em Postgres real (`*.int.test.ts`).
- **`EnqueueOfferUseCase.ts`**, **`SendOfferUseCase.ts`**, **`OfferSendControlUseCases.ts`** (retomar), **`appendToLanes.ts`** (`laneBusyUntil`) — `fitSlot` encaixa cada horário em cadeia, preservando o espaçamento; o monitoramento passa a janela (fila mostra horários reais). Fim da faixa = fim do bloco contíguo: captura jogada para a abertura da janela de amanhã não prende o gerador de agora.
- **`ProcessPendingCapturedOffersUseCase.ts`** — validade da captura conta do início previsto a partir da captura (fora da janela acumula e sai quando ela abrir; antes vencia antes de abrir); processamento atrasado não renova a validade.
- **`SendQueueControlUseCases.ts`**, **`ISendingPauseStore.ts`**, **`PrismaSendingPauseStore.ts`**, migration `20261029010000_send_window_and_global_pause` — `tenants.sendingPausedAt`; pausar é atômico (`pauseIfActive`: `UPDATE … COALESCE … RETURNING`, duas abas ficam com o mesmo instante; tenant inexistente → 404); `POST /campaigns/send-queue/pause|resume`; retomar reespalha a fila de cada sessão a partir de agora (`respreadLane`, sem rajada). `GET` devolve `sendingPausedAt`.
- **`GroupMonitorConfig.captureOutsideWindow`** (padrão `true`) — desligado, mensagem fora da janela não é capturada (`RegisterCapturedMessageUseCase` → `outside_window`, logado sem texto). Opcional no `PUT /config` (cliente antigo segue salvando e o valor salvo é mantido). `findActiveMonitoredGroup` devolve a janela.

#### Frontend

- **`SendQueuePanel.tsx`**, **`sendQueue.service.ts`** — botão "Pausar todos os envios / Retomar envios" no cabeçalho da fila (gerador e monitoramento), faixa de aviso enquanto pausado, itens como "Pausado (conta)". **`useSendQueue.ts`** — `refresh` espera o poll em voo e busca de novo (não vira no-op); troca de sessão durante a espera descarta o pedido; a promessa em voo só é limpa pelo próprio `load`. Pedido durante poll em voo marca nova busca ao terminar (não fica com dado anterior à mutação). **`sendQueue.service.ts`** — GET e POSTs da fila com timeout de 15 s: requisição que nunca responde não mata o polling nem deixa o botão de pausa travado. Pausar/retomar aplica `sendingPausedAt` da resposta no estado (`patch`) antes do GET: se o GET falhar, a tela não volta ao estado anterior. Poll iniciado antes da mutação não sobrescreve o `patch`.
- **`MonitoringSettingsForm.tsx`**, **`settingsDraft.ts`** — toggle "Capturar fora do horário" no card do horário; ajuda do horário diz que a janela vale para todos os envios.

### Added — automation/integrations (api 0.43.0) — aviso de credencial de afiliado recusada

Spec: `.specs/features/affiliate-credential-alerts/`. Sessão ML expirada (ou chave Shopee recusada) virava "Não foi
possível gerar o seu link" em toda captura, com chamada à loja a cada uma, e a credencial seguia "Configurado".

- **Prisma** — `affiliate_credentials.rejectedAt/rejectedCode`, índice `captured_offers(tenantId, status, capturedAt)`, `AuditAction.AFFILIATE_CREDENTIAL_REJECTED` (migrations `20261029000000` e `20261029000100`, a do enum separada: `ADD VALUE` não roda na transação que o usa).
- **`PrismaAffiliateCredentialRepository.ts`** — `markRejected` (`updateMany`, no-op sem linha); `upsert`/`upsertSession` zeram só com `clearRejection`; `clearSession` zera; `setStatus` mantém.
- **`ResolveAffiliateCredentialUseCase.ts`** — `resolveState` (`ok | missing | rejected`, por `findByTenantAndProvider`); `execute` intocado (gerador igual). **`MarkAffiliateCredentialRejectedUseCase.ts`** (novo) grava e audita só `provider`/`code`. **`IAffiliateCredentialGateway.ts`** (novo, campaigns).
- **`UpsertAffiliateCredentialUseCase.ts`** — limpa a rejeição só com secret novo ou ID diferente (ML pelo painel nunca); **`UpsertAffiliateSessionUseCase.ts`** — só com token novo.
- **`BuildTenantAffiliateLinkUseCase.ts`** — loja recusada: `credential_rejected` sem chamar a loja; 401/403 agora: marca e devolve `credential_rejected`; rate limit/API fora seguem `failed`. **`ProcessPendingCapturedOffersUseCase.ts`** — reason `CREDENTIAL_REJECTED` (retryable), sem texto pela metade.
- **`GroupMonitorConfigUseCases.ts`** — `credentialAlerts` só no `GET /config` (porta `ICredentialStateSource` + `listRecentMissingProviders`, janela 7 dias; recusada prevalece). **`AffiliateCredentialPresenter.ts`** — `rejectedAt`, `rejectedCode`.
- **`scripts/postgres-descartavel.sh`**, **`vitest.int.config.mts`**, **`src/test/setup.int.ts`**, `test:int` — testes de integração em Postgres local (`*.int.test.ts`); recusa host fora de localhost. `PrismaAffiliateCredentialRepository.int.test.ts`, `PrismaCapturedOfferRepository.int.test.ts`.

### Added — app (0.49.0) — aviso de credencial no monitoramento

- **`CredentialAlerts.tsx`** (novo) — um `Alert` por loja no topo do Monitoramento (sem credencial = aviso; recusada = erro com data) com "Configurar credencial" → `/settings/affiliate-credentials?returnTo=/monitoring`.
- **`AffiliateCredentialCard.tsx`** — chip "Recusada" com data e dica por loja; **`AffiliateCredentialsPage.tsx`** — "Voltar ao monitoramento" via `returnTo` (guardado antes de limpar a URL).
- **`useMonitoringConfig.ts`** — Save* sem `credentialAlerts` mantém o anterior (teste novo). Reason `CREDENTIAL_REJECTED` em tipos, `RETRYABLE_REASONS` e strings.


### Added — api (0.42.0) · app (0.48.0) — sessão cruzada (monitorar em um WhatsApp, disparar em outro)

Spec: `.specs/features/cross-session/spec.md`. A vitrine já vendia o recurso no Business; agora existe. Sem migration.

#### Backend

- **`tenants/domain/entitlementKeys.ts`** (novo) — todas as chaves de entitlement num lugar; literais soltos em `campaigns`, `automation`, `assistants`, `extension` e `OfferErrors` trocados. Nova chave `cross_session_dispatch` (ausente = bloqueado).
- **`tenants/domain/planPresets.ts`** (novo) + **`seed.ts`** — presets numéricos e booleanos dos 3 planos (sessões, grupos, marcar todos, extensão, IA, sessão cruzada só no Business); **`planPresets.test.ts`** trava contra os `limits` da vitrine.
- **`OfferGeneratorConfigUseCases.ts`** / **`SendOfferUseCase.ts`** — 2+ sessões no gerador exigem a feature (403 `PLAN_FEATURE_UNAVAILABLE`); rebaixado depois de salvar, só a 1ª sessão dispara. `crossSessionDispatch` no `GET /config`.
- **`GroupMonitorConfigUseCases.ts`**, **`IGroupMonitorRepository.ts`**, **`PrismaGroupMonitorRepository.ts`** — grupo de disparo carrega `sessionId` próprio; `PUT /config/broadcast-groups` recebe `groups: { groupJid, sessionId? }[]`; gate da feature, sessão de destino do tenant, limite por monitoramento, grupo único entre monitoramentos; `listBroadcast`/`replaceBroadcast` escopados pela config.
- **`EnqueueOfferUseCase.ts`** / **`IMonitorPorts.ts`** — fila recebe `destinations: { conversationId, sessionId }[]`: cada destino na faixa da própria sessão. **`ProcessPendingCapturedOffersUseCase.ts`** — sem a feature, só destinos da própria sessão.

#### Frontend

- **`GroupPickerDialog.tsx`** — modo disparo com `crossSession`: grupos de todas as sessões conectadas, nome da sessão em cada grupo; sem a feature, aviso "exclusivo do plano Business" com link `/plans`. Seleção por (sessão, grupo); rascunho versão 3.
- **`BroadcastGroupsCard.tsx`** — chip "Envia por <sessão>" no grupo de outra sessão; reordenar/remover preservam a sessão. **`MonitoringPage.tsx`** — passa sessões e entitlement.
- **`OfferConfigWizard.tsx`** — 2+ sessões sem a feature: aviso com link e passo bloqueado; **`offerErrors.ts`** traduz o 403 pela chave. Strings novas em `monitoring/strings.ts` e `offers/strings.ts`.


### Added — api (0.41.0) · app (0.47.0) — monitoramento: oferta montada e reescrita com IA

Spec: `.specs/features/monitoring-ai-rewrite/spec.md`. Captura só com link saía só com o link; texto do concorrente
saía palavra por palavra. Agora o monitoramento monta a oferta com dados do produto e, se o tenant quiser, reescreve
pela IA, no mesmo caminho do gerador.

#### Backend

- **`ResolveProductDataUseCase.ts`** (novo) — `resolveProduct`/`storeImage` extraídos do `GenerateOfferUseCase` (gerador delega, comportamento igual).
- **`parseProductPage.ts`** — `parseMercadoLivreSocialPage`: 1º `polycard` da vitrine social (título, preços, foto por `picture_template`, `product_id`); **`HttpProductPageReader.ts`** usa para `/social/`. Validado na vitrine real.
- **Prisma** — migration `20261028060000_monitoring_text_mode`: enum `MonitorTextMode`; `group_monitor_configs.textMode|audience|enrichLinkOnly`; `captured_offers.textSource|aiErrorCode`. Padrões mantêm o comportamento atual (ORIGINAL) com `enrichLinkOnly=true`.
- **`GroupMonitor.ts`**, **`monitorSettings.ts`**, **`groupMonitoring.schema.ts`** — campos, defaults e validação (422 `GROUP_MONITOR_INVALID_INPUT`).
- **`IMonitorPorts.ts`** / **`CampaignsMonitorAdapters.ts`** — `IMonitorProductReader`, `IMonitorTextComposer`, `IMonitorImageStore` sobre `ResolveProductDataUseCase`, `OfferTextComposer` e o media store. **`offersContainer`** expõe `resolveProductData`, `offerTexts`, `credentials`.
- **`ProcessPendingCapturedOffersUseCase.ts`** — `buildMonitorText`: ORIGINAL (como sempre) · TEMPLATE/AI ou só-link → produto + compositor; IA falha → modelo (`aiErrorCode`); sem dados → original; rede de segurança também sobre o texto composto; foto da mensagem, senão do produto. **`offerMessageText.ts`** — `hasTextBeyondLinks`. 8 testes novos no worker.
- **DTO/schema** da captura — `textSource`, `aiErrorCode`.

#### Frontend

- **`MonitoringSettingsForm.tsx`** — card "Texto da oferta": Original / Modelo / Reescrita com IA, `AudiencePicker` do gerador quando IA, switch "Montar a oferta quando chegar só o link". Sai o "Em breve" da IA. **`settingsDraft.ts`** versão 3.
- **`CapturedOffersList.tsx`** — chips "Texto original / do modelo / da IA" e "IA indisponível" (tooltip com o código).
- **`strings.ts`** (monitoring) — textos novos, sem marca.

#### Docs

- `docs/monitoramento-grupos.md` §1, §2.1.1, §5, §6, §8; `docs/gerador-de-ofertas.md`; `docs/produto-roadmap.md` itens 4 e 7.


### Changed — api (0.40.0) — pausar/parar compacta a faixa de envio

- **`compactLane.ts`** (novo, `campaigns/domain/services`) — regra pura: depois de uma pausa/parada, os envios seguintes da sessão vêm para uma folga sorteada após o último envio; buracos maiores que o intervalo máximo viram folga; ordem e espaçamentos normais ficam; sessão que nunca enviou mantém o primeiro horário. Testes próprios.
- **`OfferSendControlUseCases.ts`** — `PauseOfferUseCase` e `CancelOfferUseCase` chamam `compactLanes` nas sessões da oferta. **`IOfferDispatchRepository`** / **`PrismaOfferDispatchRepository`** — `laneState` (QUEUED de ofertas SENDING já começadas + último `claimedAt`) e `rescheduleMany`. Fakes e testes de controle cobrem pausar, parar e oferta agendada.
- **`docs/fila-de-envio.md`** §2.3 — por quê: owner pausou uma oferta com intervalo 1–2 min e o próximo envio ficou a 1 h.


### Changed — api (0.39.0) · app (0.46.0) — controle da oferta no nível certo

Feedback do owner (2026-10-28): pausar uma linha da fila pausava "todos do mesmo item" e o card de
capturas não tinha controle nenhum. Pausar/retomar/parar sempre agiram na **oferta** (API); a UI
mostrava os botões por envio (grupo), o que confundia.

- **`PrismaCapturedOfferRepository.ts`**, **`ICapturedOfferRepository.ts`**, **`GroupMonitorDTO.ts`**, **`groupMonitoring.schema.ts`** — captura devolve `offerStatus`, `sentCount` e `totalCount` da oferta (uma consulta por página). Fakes de teste atualizados.
- **`OfferControls.tsx`** (novo, `features/sendQueue`) — `useOfferControl`, `OfferControlButtons` (`icon` | `text`) e `OfferControlFeedback` compartilhados; tooltips dizem o alcance ("N envios aguardando").
- **`CapturedOffersList.tsx`** — captura `QUEUED` mostra "x de N grupos", chip "Pausada"/"Enviada"/"Parada" e botões Pausar/Retomar/Parar da oferta.
- **`SendQueuePanel.tsx`** — botões só na 1ª linha de cada oferta (em curso ou aguardando), com "esta oferta · N grupos"; as demais linhas da mesma oferta não repetem. **`strings.ts`** — rótulos curtos + tooltips.


### Added — app (0.45.0) — controles na fila de envio (Monitoramento e Gerador)

- **`SendQueuePanel.tsx`** — pausar / retomar / parar por linha da fila, agindo na oferta (todos os envios dela) pelos endpoints `POST /campaigns/offers/:id/{pause|resume|cancel}` já existentes. Parar pede confirmação (`ConfirmDialog`, final). 409 `OFFER_INVALID_STATE` só recarrega a fila; outra falha mostra alerta. Botões só em envio em curso ou aguardando com oferta enviando/pausada; concluídos não têm. Antes, a tela de Monitoramento não tinha nenhum controle sobre a fila (o `SendQueuePanel` era montado sem "Abrir oferta", e oferta de origem `MONITORING` não abre no gerador).
- **`strings.ts`** (sendQueue) — textos dos controles, confirmação e erro. **`SendQueuePanel.test.tsx`** — 4 casos novos.


### Fixed — api (0.38.3) — link de afiliado ML nunca era gerado (monitoramento e gerador)

Incidente 2026-10-28: captura do monitoramento caía em `FAILED/LINK_RESOLVE_FAILED` para toda oferta
Mercado Livre; 0 de 21 ofertas ML do gerador tinham link novo. Detalhe em
[`docs/incidente-2026-10-28-link-ml.md`](docs/incidente-2026-10-28-link-ml.md).

- **`MercadoLivreAffiliateClient.ts`** — bootstrap em `/afiliados/linkbuilder` (era `/affiliate-program/link-builder`, que responde 404 e não devolve `_csrf`; o spike em `docs/extensao-ml-endpoints.md` sempre validou o primeiro). Redirect manual até 3 saltos com Set-Cookie mesclado; redirect para fora de `/afiliados/` = `AFFILIATE_CREDENTIAL_REJECTED`; status não-2xx = `AFFILIATE_API_UNAVAILABLE`. `createLink` e `tags` passam `Origin`, `Referer` e `X-Requested-With`, como o spike e o geralink.
- **`BuildTenantAffiliateLinkUseCase.ts`** — vitrine social: `product_id` é id de catálogo, URL enviada vira `/p/<id>` (era `produto…/MLB-<id>`, inexistente → ML 100). Vitrine lida sem cookie. Item recusado pela ML devolve `code: ML_<error_code>` (era só `AFFILIATE_LINK_NOT_CREATED`) e loga o código.
- **`HttpProductPageReader.ts`** — `sendsMlCookie` não cobre mais `/social/` (página com cookie do servidor cai no captcha).
- **`ProcessPendingCapturedOffersUseCase.ts`** — loga `capturedOfferId` + `code` quando o link do tenant falha; `reason` continua `LINK_RESOLVE_FAILED` (sem migration).
- **`docs/gerador-de-ofertas.md`**, **`docs/monitoramento-grupos.md`** — path correto do bootstrap, headers, catálogo × item na vitrine social.


### Added — app (0.44.0) — toggle mensal/anual na vitrine de planos

- **`PlansHero.tsx`** — pill Mensal/Anual no banner (modelo do Pulso), anual por padrão com selo "−20%".
- **`catalog.ts`** — `priceAnnualMonthly` por plano (77/133/197, ≈ −20% do mensal, valor provisório até o owner fixar), `ANNUAL_DISCOUNT`, `priceFor`, `savingsFor`; **`PlanCard.tsx`** — preço, "cobrado anualmente" e chip "economize R$ X/ano" seguem o período.
- **`PlansPage.tsx`** — período em `usePersistedState('plans.period')` (escopo da aba). **`catalog.test.ts`** — desconto real dentro de ±2 pontos do anunciado.

### Changed — app (0.43.1) — ajustes no catálogo de planos

- **`features/plans/catalog.ts`**, **`docs/produto-roadmap.md`** — Starter ganha "Gerador de ofertas" e "Envio digitando… antes de cada oferta" (sai da lista do Profissional, já coberto por "Tudo do Starter"); Business ganha "Monitorar em um WhatsApp e disparar em outro" (sessão cruzada, exclusivo). Tabela do roadmap alinhada.

### Added — app (0.43.0) — Vitrine de planos no menu

- **`AppLayout.tsx`** — item "Planos" (ícone `Crown`) no menu lateral, acima de Privacidade; **`AppRoutes.tsx`** — rota `/plans`.
- **`features/plans/catalog.ts`**, **`strings.ts`** — catálogo de vitrine (Starter, Profissional, Business) com preço de/por como texto de marketing e limites do `docs/produto-roadmap.md`; textos pt-BR centralizados.
- **`features/plans/components/`** — `PlansHero` (banner com coroa e selo de garantia), `PlanCard` (recomendado com moldura em gradiente, Tooltip nos termos), `PlansTrustStrip`, `GuaranteeSeal`; só tokens do tema, claro/escuro.
- **`pages/plans/PlansPage.tsx`** — página; botões apontam para `#` até o checkout da central existir.
- **`catalog.test.ts`**, **`docs/planos.md`** — teste do catálogo e doc com decisões e pendências (plano atual, checkout, preço anual).

### Changed — app (0.42.2) — Sessões dentro de Configurações

- **`AppLayout.tsx`** — "Sessões" sai do menu lateral; "Configurações" abre em `/settings/sessions`.
- **`SettingsLayout.tsx`**, **`settings/strings.ts`** — Sessões vira o primeiro item do submenu de Configurações.
- **`AppRoutes.tsx`** — rota `/settings/sessions`; índice de `/settings` aponta para ela; `/sessions` redireciona preservando a query (`?create=1&returnTo=…`), para links e favoritos antigos.
- **`DashboardPage.tsx`**, **`MonitoringPage.tsx`**, **`OfferGeneratorPage.tsx`**, **`SessionSummaryCard.tsx`**, **`ConfigSessionStep.tsx`** — links passam a usar o caminho novo.

### Changed — automation (api 0.38.1) — padrões do monitoramento

- **`monitorSettings.ts`**, **`schema.prisma`** + migration `20261028050000_monitoring_defaults` — horário de operação padrão 06:00–18:00 (era sem restrição) e intervalo entre envios padrão 15–40 min (era 2–5 min). Só vale para sessão ainda sem configuração; o que já foi salvo não muda.

### Changed — sessions/messaging (api 0.38.0) — auth state do WhatsApp gravado por chave

Causa raiz das quedas do Postgres em 2026-10-27: o estado Signal de cada sessão era um JSON único (6 MB na maior sessão, 2 MB numa só chave de app-state) regravado inteiro a cada chave alterada; 118 gravações de 241 ms e ~720 MB de temporários depois de um reinício. Doc: `docs/sessoes-auth-state.md`.

#### Backend

- **`schema.prisma`** + migration `20261028040000_create_session_auth_keys` — tabela `session_auth_keys` (uma linha por chave). `session_auth_states.statePayload` fica intacto por uma janela de rollback; `version` segue incrementando por flush.
- **`BaileysAuthStatePersistence.ts`** — leitura em memória como antes; flush grava **só as chaves alteradas/removidas** em lote (`INSERT … ON CONFLICT`); sessão ainda no blob é migrada no boot sem zerar o blob; serialização uma vez por `set` (antes `stringify` duas vezes na chave de 2 MB). `keys.set`/`saveCreds` **não esperam mais o flush**: o Baileys chama `set` ao descriptografar cada mensagem e esperava o debounce (até 10 s). Falha esgotando retries devolve as chaves a sujas e rearma o flush. **Um handle por sessão**: reconexão grava o pendente do anterior e o descarta; logout/credencial revogada descartam o pendente antes de `clearCredentials` (antes, um flush atrasado podia regravar chaves velhas ou ressuscitar o login). Comparação canônica (jsonb reordena chaves).
- **`ISessionAuthStateRepository.ts`**, **`PrismaSessionAuthStateRepository.ts`** — `findAllKeys`, `writeKeys` (transação com a linha-mãe), `clearCredentials`/`deleteBySessionId` apagam as chaves. Validado em Postgres real: flush de uma mensagem 11 ms, 500 chaves 13 ms.

### Fixed — app (painel) — áudio, vídeo e documento do chat com storage no R2

- **`render.yaml`** — CSP do painel liberava áudio/vídeo (`media-src`) e `fetch` (`connect-src`) só da API; com `MEDIA_STORAGE_DRIVER=s3` a mídia nova vem do bucket (`pub-…r2.dev`), então só a imagem aparecia (`img-src https:`). Origem do R2 e `media.copysync.app` adicionadas às duas diretivas. Bucket conferido ao vivo: 206 com Range, `Content-Type` e CORS corretos.
- **`docs/media-storage-r2.md`**, **`docs/app-bloqueio-indexacao.md`** — passo do CSP ao configurar/trocar `S3_PUBLIC_URL`.

### Fixed — campaigns (api 0.37.1 · app 0.42.1) — envio com a sessão fora do ar volta para a fila

Sessão que cai sem registro (banco segue "conectada") fazia cada grupo da vez virar "Falhou" e perder a oferta.

#### Backend

- **`ProcessDueOfferDispatchesUseCase.ts`** — `SESSION_NOT_CONNECTED` (levantado antes de gravar ou enviar, sem risco de duplicar) devolve o envio à fila com nova tentativa em 60 s; após 6 h fora do ar, falham juntos os atrasados da sessão e o resto da mesma oferta (oferta pausada intacta). `ENGINE_NOT_READY` e erro no meio do envio continuam falha (pode ter saído).
- **`PrismaOfferDispatchRepository.ts`** — `deferForOfflineSession`, `failOverdueInSession`; `claimDue` segura a sessão enquanto houver envio em espera e o devolve primeiro (ordem mantida). Validado em Postgres real.
- **`schema.prisma`** + migration `20261028030000_dispatch_waiting_session` — `OfferDispatch.waitingSessionSince` (nullable). Aditiva.
- **`OfferDTO.ts`**, **`GetSendQueueUseCase.ts`**, schemas — `waitingSession` no envio.

#### Frontend

- **`SendQueuePanel.tsx`**, **`OfferDispatchProgress.tsx`** — envio em espera aparece como "Aguardando a sessão" (com explicação no tooltip).

### Added — automation (api 0.37.0 · app 0.42.0) — monitoramento de grupos

Escuta grupos de concorrentes, troca o link pelo link de afiliado do tenant e reposta nos grupos de disparo, com horário de operação, intervalo, "digitando…", marcar todos e validade da oferta/cupom. Doc: `docs/monitoramento-grupos.md`.

#### Backend

- **`schema.prisma`** + migration `20261028020000_create_group_monitoring` — `group_monitor_configs` (uma por sessão), `monitored_groups`, `broadcast_groups`, `captured_offers`. Aditiva: só tabelas novas.
- **`modules/automation/`** (novo) — regras puras (`offerMessageText`: extrair/trocar links, remover convites do concorrente, detectar cupom, palavras-chave; `operatingWindow`: janela em São Paulo, inclusive noturna; `monitorSettings`: faixas e validade); use cases de configuração (limites `monitored_groups`/`broadcast_groups` somados no tenant, conflito monitorado × disparo, liga download de mídia do grupo monitorado), captura (`RegisterCapturedMessageUseCase`, sem rede e sem consulta para texto sem link) e processamento (`ProcessPendingCapturedOffersUseCase`, claim com token e retomada de travadas); rotas `/automation/group-monitoring/*`.
- **`BuildTenantAffiliateLinkUseCase.ts`** (novo, campaigns) — link de produto de terceiro → link do tenant a partir da URL canônica sem query (Amazon `tag`, Shopee `generateShortLink`, Mercado Livre `createAffiliateLinks`, inclusive vitrine "social"). Nada do afiliado de origem sobrevive.
- **`EnqueueOfferUseCase.ts`** (novo, campaigns) — oferta pronta de outro módulo entra na fila de envio da sessão (origem `MONITORING`, validade); não cria nada se a fila a empurrar para depois da validade.
- **`server.ts`**, **`env.ts`** — `GROUP_MONITORING_ENABLED` (padrão `false`, só na Render) liga o listener de captura e o processamento no tick do worker de envio, cada parte do tick isolada.
- **`Offer.sourceKey`** (único, nullable) — chave idempotente `captured:<id>`: captura reprocessada após queda não vira segunda oferta (oferta que ficou DRAFT é enfileirada).
- Revisão final: link sem protocolo entre `_itálico_` também é trocado; rede de segurança recusa texto com qualquer link que não seja do tenant; orçamento de 25 s por captura; faixa da sessão segura envio em `SEND_TIMEOUT` por pelo menos 120 s; link com `https://` entre `_itálico_` trocado sem duplicar o protocolo; DRAFT órfã enfileirada com o "marcar todos" gravado nela; validade checada com o relógio do envio (não do início do lote); painel não cita nome de grupo em erro (privacidade), aba da fila por sessão, rascunho alterado durante o salvar não é apagado, "Abrir oferta" descarta a resposta se houver edição.
- **`GroupMonitorErrors.ts`** (novo) — `GROUP_MONITOR_INVALID_INPUT`, `GROUP_MONITOR_GROUP_CONFLICT`, `CAPTURED_OFFER_NOT_FOUND`, `CAPTURED_OFFER_NOT_RETRYABLE`.

#### Frontend

- **`pages/monitoring/MonitoringPage.tsx`**, **`features/monitoring/`** (novos) — seletor de sessão, cards de sessão e grupos (n/max), seletor de grupos com palavras-chave, horário de operação só por slider (00:00–24:00, noturna), envio, validade, ofertas capturadas com "Tentar de novo" e fila de envio da sessão. Rascunho por sessão, privacidade `monitoring.*`, textos em `strings.ts`.
- **`SessionsPage.tsx`**, **`features/sessions/utils.ts`** — `?create=1&returnTo=` abre o assistente e, ao fechar, volta com a sessão criada selecionada (`safeReturnPath` só aceita caminho interno).
- **`RangeSlider.tsx`** — prop opcional `marks` (rótulos intermediários). **`GroupChip.tsx`** — flags de privacidade da tela que o usa. **`privacyFlags.ts`** — bloco `monitoring`.

### Added — campaigns (api 0.36.0 · app 0.41.0) — fila de envio por sessão, visível em qualquer aba

Envio já era do servidor; faltavam série por número de WhatsApp (gerador + monitoramento na mesma sessão furavam o cooldown) e uma forma de ver a fila fora da aba que disparou. Doc: `docs/fila-de-envio.md`.

#### Backend

- **`schema.prisma`** + migration `20261028010000_add_send_queue_lanes` — `OfferDispatch.sessionId` (cópia da sessão da conversa, com backfill dos envios existentes) e `gapSeconds`; `Offer.origin` (`GENERATOR | MONITORING`) e `Offer.expiresAt`; índices `(sessionId, status)` e `(tenantId, updatedAt)`. Aditiva: fila em andamento segue de onde parou.
- **`PrismaOfferDispatchRepository.ts`** — `claimDue` pega no máximo um envio por sessão e só se a sessão não tem envio em curso nem envio iniciado há menos de `gapSeconds`; claims serializados por advisory lock (dois workers não abrem a mesma faixa); 5 s de tolerância no intervalo para a latência do tick. `releaseStale` fecha como `CANCELLED` envio travado de oferta já parada (antes voltava à fila órfão). `laneTails` lê o fim de cada faixa (ignora oferta agendada para depois). Validado num Postgres real com corrida de claims.
- **`domain/services/appendToLanes.ts`** (novo) — desloca a agenda da oferta para depois do fim da faixa de cada sessão sem mudar a ordem nem o espaçamento interno.
- **`SendOfferUseCase.ts`**, **`OfferSendControlUseCases.ts`** — disparo e retomada encostam no fim da faixa; cada envio grava sessão e intervalo mínimo.
- **`ProcessDueOfferDispatchesUseCase.ts`** — oferta com `expiresAt` vencido não sai (`SKIPPED`/`OFFER_EXPIRED`).
- **`GetSendQueueUseCase.ts`**, **`PrismaSendQueueReader.ts`**, **`ISendQueueReader.ts`**, **`sendQueue.routes.ts`**, **`sendQueue.schema.ts`** (novos) — `GET /campaigns/send-queue[?sessionId]`: por sessão, envio em curso, aguardando (pausados à parte), concluídos hoje e contadores exatos (`groupBy`; listas lidas por sessão para uma fila longa não esconder as outras). Sempre filtrado por tenant.
- **`OfferDTO.ts`**, **`offer.schema.ts`** — `origin` e `expiresAt` na saída da oferta.

#### Frontend

- **`features/sendQueue/`** (novo) — `SendQueuePanel` (por sessão: contagens com tooltip, alerta de sessão desconectada, "Enviando agora", `CooldownBar` até o próximo com relógio do servidor, abas Aguardando/Concluídos hoje, origem da oferta, "Abrir oferta"), `useSendQueue` (polling 5 s/20 s, para com a aba oculta, descarta resposta de sessão anterior), `laneCooldown`, `strings.ts`.
- **`OfferGeneratorPage.tsx`**, **`useOfferGenerator.ts`** — painel da fila no fim do gerador, inclusive com o assistente aberto; `open(offerId)` carrega uma oferta disparada em outra aba e sobe a tela até ela (bloqueado com edição pendente; só a última resposta vale).
- **`api.types.ts`**, **`sendQueue.service.ts`** — tipos e serviço da fila; `OfferItem.origin`/`expiresAt`.
- **`offers/strings.ts`** — motivo `OFFER_EXPIRED`.

### Added — campaigns (api 0.35.0 · app 0.40.0) — início agendado e prévia lado a lado com o envio

#### Backend

- **`schema.prisma`** + migration `20261028000000_offer_scheduled_start` — `Offer.scheduledAt` (nullable; null = começa ao disparar). Aditiva, sem backfill.
- **`domain/offerSchedule.ts`** — regras puras: `offerScheduleProblem` (futuro, teto de 30 dias: oferta de afiliado envelhece) e `dispatchStartAt` (agendado ainda no futuro, senão agora).
- **`offerScheduleInput.ts`** — `scheduledAt` ISO do HTTP → `Date`; passado/além do teto → 422 `OFFER_INVALID_INPUT` com `field: scheduledAt`.
- **`GenerateOfferUseCase.ts`**, **`UpdateOfferUseCase.ts`** — aceitam `scheduledAt` (update: `null` remove). Validação antes de qualquer rede.
- **`SendOfferUseCase.ts`** — o 1º envio sai no início agendado e os demais encadeiam o intervalo da configuração a partir dele. Agendamento vencido no disparo começa agora. Sem status novo: a oferta fica `SENDING` com `notBefore` futuro e o worker já respeita (`claimDue`).
- **`OfferSendControlUseCases.ts`** — retomar uma oferta pausada antes do horário mantém o início agendado (não sai "agora").
- **`offer.schema.ts`**, **`offer.routes.ts`**, **`OfferDTO.ts`** — `scheduledAt` na entrada (generate/patch) e na saída.

#### Frontend

- **`OfferGeneratorPage.tsx`** — depois de gerar, o card de geração some e a prévia e o envio ficam lado a lado (empilhados no celular). "+ Novo" na prévia reabre a geração (`offers.composing` persistido); "Voltar para a oferta" desfaz. Bloqueado com tooltip enquanto a oferta está `SENDING`/`PAUSED` (uma oferta ativa por vez até existir fila por sessão).
- **`OfferSendPanel.tsx`** (novo) — card "Envio" do rascunho: marcar todos, digitando, **Agendar início**, destinos e disparo (movidos do `OfferResultPanel.tsx`, que ficou só com prévia/editar/gerar de novo).
- **`OfferScheduleField.tsx`** (novo) — `ToggleOption` + `datetime-local` nativo (sem lib de datas; `colorScheme` segue o tema). Usado na geração e no card de envio (grava ao sair do campo).
- **`OfferDispatchProgress.tsx`** — antes do início: alerta "Envio agendado" + `CooldownBar` até o horário (pausar/parar disponíveis).
- **`utils/offerSchedule.ts`** — conversão hora local ↔ ISO, limites, sugestão (próxima hora cheia), validação espelhando a API, relógio `serverNow()`.
- **`strings.ts`**, **`offerErrors.ts`** — textos do agendamento; 422 em `scheduledAt` vira mensagem própria.

### Fixed — messaging (api 0.34.2) — "digitando…" em grupo com identidade LID

- **`BaileysMessagingEngineAdapter.ts`** — `sendPresenceUpdate('composing', grupo)` da lib manda o chatstate com `from` = JID de telefone (`me.id`); só usa `me.lid` quando o destino é `@lid`. Grupo no Baileys 7 é endereçado por LID, e os participantes conhecem a conta pelo LID: o chatstate de telefone não é exibido. O adapter reenvia o mesmo chatstate (`composing`/`paused`) com `from = me.lid` via `sendNode` (melhor esforço). Log `Presence sent` por envio (sessão, jid, presença, se há `pushName` — sem ele a lib ignora `available` em silêncio) e `typing indicator start` no sender.

### Fixed — campaigns (api 0.34.1) — "marcar todos" não marcava ninguém

- **`ChatOfferMessageSender.ts`**, **`IMessagingEngine.ts`** (`GroupParticipantInfo.jid`), **`BaileysMessagingEngineAdapter.ts`** — a menção ia com o JID de telefone (`…@s.whatsapp.net`) de cada participante, mas grupo no Baileys 7 é endereçado por LID por padrão (`addressing_mode: 'lid'`): o WhatsApp ignora `mentionedJid` que não bate com o endereçamento do grupo, e participante só com LID nem entrava. Agora o adapter devolve o `jid` como o grupo endereça o participante (`@lid` ou telefone) e a oferta menciona por ele. Log `offer mention all` com contagem.

### Added — campaigns (api 0.34.0 · app 0.39.0) — pausar, retomar e parar o envio

O envio já era do servidor (fila `OfferDispatch` + worker): reload ou fechar o navegador nunca interrompeu. Faltava o operador poder intervir.

#### Backend

- **`schema.prisma`** + migration `20261027230000_offer_send_controls` — `OfferStatus` += `PAUSED`, `CANCELLED`; `OfferDispatchStatus` += `CANCELLED`.
- **`OfferSendControlUseCases.ts`** — `PauseOfferUseCase` (SENDING → PAUSED), `ResumeOfferUseCase` (PAUSED → SENDING; QUEUED reagendados a partir de agora com o intervalo da configuração, mesma ordem — nada sai em rajada), `CancelOfferUseCase` (SENDING|PAUSED → CANCELLED; QUEUED → CANCELLED, final). Fora do estado esperado → 409 `OFFER_INVALID_STATE` (**`OfferErrors.ts`**).
- **`PrismaOfferDispatchRepository.ts`** — `claimDue` só reivindica envio de oferta `SENDING` (pausa segura a fila); `rescheduleQueued`, `cancelQueued`; varredura de órfãs inclui `PAUSED`.
- **`ProcessDueOfferDispatchesUseCase.ts`** — `finalizeIfDone` fecha também oferta `PAUSED` sem envio aberto (pausa com o último envio já saindo). Envio `SENDING` no worker sempre termina: pausar/parar não interrompem mensagem em curso.
- **`offer.routes.ts`** — `POST /campaigns/offers/:id/pause|resume|cancel` → 200 oferta + envios.

#### Frontend

- **`OfferDispatchProgress.tsx`** — botões Pausar / Retomar / Parar (Lucide `Pause`/`Play`/`Square`) no cabeçalho do card; Parar pede confirmação com quantos grupos ficarão de fora; pausado esconde a `CooldownBar`, barra âmbar e chips "Pausado"; cancelado mostra quantos receberam × ficaram de fora.
- **`useOfferGenerator.ts`** — `control(action)`; 409 `OFFER_INVALID_STATE` recarrega a oferta em vez de mostrar erro; polling segue em `PAUSED`.
- **`offer.service.ts`** — `pause`, `resume`, `cancel`.

### Fixed — deploy (api 0.33.2)

- **`api/Dockerfile`**, **`api/package.json`** — o container subia direto com `node dist/app/server.js` e nenhuma etapa rodava `prisma migrate deploy`: a API 0.33.x foi ao ar esperando `offer_generator_config_sessions`/`dispatchOrder` sem a migration `20261027200000_offer_config_multi_session` aplicada → "Não foi possível carregar a configuração do gerador". Novo script `start:migrate` (migrate deploy com retry → servidor) é o `CMD` da imagem; migration falhando impede o boot e a Render mantém a versão anterior.
- **`app.ts`** — versão do OpenAPI lida do `package.json` em vez de `'0.24.0'` fixo.

### Fixed — sessions (app 0.38.2)

- **`useSessionConnection.ts`** — o polling parava em `DISCONNECTED`/`FAILED`. Após ler o QR o WhatsApp reinicia o socket (515) e o status passa por `DISCONNECTED` antes de `CONNECTED`: o painel parava de consultar e ficava em "código expirou" com a sessão já conectada. Agora só `CONNECTED`/`LOGGED_OUT` param; `DISCONNECTED`/`PENDING` mostram "aguardando" em vez de "não concluída"; e expirado/falha nunca sobrepõem conectado (**`SessionConnectPanel.tsx`**).

### Changed — sessions (api 0.33.1 · app 0.38.1)

- **QR de pareamento vive 2 min** — `qrTimeout: 120_000` no adapter Baileys (padrão da lib: 60 s no 1º QR e 20 s nos seguintes) e `QR_TTL_MS` do painel igualado; a contagem regressiva mostra `m:ss`.

### Added — app 0.38.0 — persistência contra reload

- **`hooks/usePersistedState.ts`** — `useState` que sobrevive a reload (sessionStorage por padrão; localStorage opcional), com `version`, `serialize`/`deserialize` e `clear()`; testado. Regra de projeto no AGENTS.md e em `docs/padrao-ui-painel.md` ("Persistência contra reload").
- **Gerador de ofertas** — formulário (link, cupom, público), oferta aberta (recarregada pelo id), assistente inteiro (passo, sessões, grupos, intervalo, ordem; limpo ao salvar/cancelar), filtros do passo de grupos e assistente aberto/fechado sobrevivem a reload.

### Added — campaigns (api 0.33.0 · app 0.37.0) — disparo por várias sessões

- **API** — configuração do gerador aceita várias sessões na ordem de envio (`OfferGeneratorConfigSession`, migration `20261027200000_offer_config_multi_session` com backfill da sessão única) e `dispatchOrder` (`SEQUENTIAL` | `INTERLEAVED`). Regra pura **`orderDispatchTargets`** (testada); `SendOfferUseCase` exige todas conectadas e usa o mesmo intervalo entre quaisquer envios consecutivos. Limite de sessões pelo entitlement `whatsapp_sessions` (`sessionLimit` no `GET /config`). **Breaking**: `PUT /campaigns/offers/config` passa a receber `sessionIds[]` + `dispatchOrder` (não mais `sessionId`); `GET` devolve `sessionIds`, `dispatchOrder`, `sessionLimit`.
- **Painel** — passo Sessões com escolha múltipla e número da ordem (cor por sessão); passo Grupos com busca em todas as sessões, filtro por sessão, campo "Excluir" por palavra e etiqueta "via sessão"; passo Confirmar com grupos por sessão e **`DispatchOrderPicker`** (dois cartões, linha do tempo animada mostrando a sequência real, teclado por setas, sem animação sob `prefers-reduced-motion`). Resumo refeito: sessões em chips e grupos como pilha de avatares + linha de nomes (cabe no celular). Progresso mostra "via sessão" por linha e na contagem regressiva.
- **`GroupChip.tsx`** — avatar do chip com tamanho explícito (18 px): em produção o cascade deixava o avatar maior que o chip.

### Added — app 0.36.1

- **Privacidade** — flags novas: e-mail e papel do usuário no menu (`layout.userIdentity`), nome e número da sessão (`offers.sessionName`: resumo, passos Sessão e Confirmar) e público-alvo escolhido (`offers.audience`: chip e seletor de novo texto).

### Added — app 0.36.0

- **Privacidade** — item "Privacidade" no menu (acima de Configurações) abre um diálogo responsivo (tela cheia e deslizando de baixo no celular; crescendo do centro no desktop; sem animação sob `prefers-reduced-motion`) com flags de borrar dados por tela. **`features/privacy/`**: registro `privacyFlags.ts`, `PrivacyProvider` (`localStorage`, por navegador), `Blurred`/`useBlur`, `PrivacyDialog`. Primeira tela: Gerador de ofertas — fotos e nomes dos grupos, imagens e título/texto das ofertas (chips, lista de grupos, prévia da mensagem, editor). Ponto no menu indica flags ativas.
- **Regra de projeto** — toda tela nova nasce com flags de privacidade (AGENTS.md e `docs/padrao-ui-painel.md`, seção "Privacidade").
- **`ConfigGroupsStep.tsx`** — lista de grupos abre resumida (6 cartões) com "Ver todos (+N)" / "Esconder"; a busca continua procurando em todos os grupos.

### Fixed — campaigns (api 0.32.1)

- **"Digitando…" não aparecia nos grupos** — a sessão conecta com `markOnlineOnConnect: false` e o WhatsApp não exibe chatstate de conta offline. **`BaileysMessagingEngineAdapter.sendPresence`** passa a mandar `available` no primeiro `composing` e `unavailable` no `paused` (teste `…presence.test.ts` com a sequência). **`ChatOfferMessageSender`** manda `paused` sempre (também na falha), para a conta não ficar online.

### Added — app 0.35.0

- **Menu lateral** — itens Monitoramento (`/monitoring`), Espelhamento (`/mirroring`), Gestor de membros (`/members`) e Página de ofertas (`/storefront`), com ícones Lucide (radar, repetição, pessoas, loja). Cada um abre uma página de módulo em desenvolvimento (**`pages/modules/`**, `UpcomingModulePage`) com o que o módulo fará, segundo o roadmap.
- **`AppLayout.tsx`** — todos os ícones do menu (navegação, colapso, tema, troca de tenant, sair, hambúrguer) migrados de `@mui/icons-material` para Lucide via `AppIcon`, conforme `docs/padrao-icones.md`.

### Changed — app 0.34.2

- **`AppLayout.tsx`** — seção "Em breve" do menu lateral (Contatos, Campanhas, Flows, Automação, Assistentes, Métricas) comentada: some do painel até cada módulo existir; código mantido para reativar.

### Changed — app 0.34.1

- **`OfferGeneratorForm.tsx`** — campo do cupom na mesma linha do toggle "Tem cupom" (revelação horizontal, espaço de 24 px); em tela estreita desce para a linha de baixo.

### Added — app 0.34.0

- **`ToggleOption.tsx`** (`components/`) — linha de configuração com toggle: linha inteira clicável (≥ 44 px), título + texto auxiliar alinhados ao conteúdo, realce sutil quando ligada e controles filhos revelados com `Collapse` (sem animação sob `prefers-reduced-motion`). **`OfferResultPanel.tsx`**: "Marcar todos" e "Simular digitação" (com o contador de tempo como filho) usam o componente.
- **`theme.ts`** — `FormControlLabel` com switch perde o `-11px` de compensação de checkbox: toggles inline ("Tem cupom", consentimento da extensão) alinham pela borda do conteúdo.

### Changed — app 0.33.1

- **`theme.ts`** — Switch menor (36×20, bolinha 16) e ligado em azul primário em vez de verde, para seguir a identidade do painel; doc atualizada.

### Added — campaigns (api 0.32.0 · app 0.33.0)

- **Foto dos grupos nos chips e na lista** — `avatarUrl` (de `chat_conversations.groupAvatarUrl`) em `OfferDestinationView`, no DTO/schema de `/config` e na busca de grupos (`mergeSessionGroups`). Painel: **`GroupChip.tsx`** (`GroupAvatar` + `GroupChip`: foto → iniciais → ícone) usado no resumo, no painel da oferta, no passo "Confirmar" e na lista do passo "Grupos". Seleção do assistente guarda `{ title, avatarUrl }`.

### Changed — campaigns (api 0.31.0 · app 0.32.0)

- **Intervalo entre grupos em minutos** — API aceita 60–3600 s (antes 5–120 s), padrão 120–300 s; painel mostra 1–60 min inteiros (`OfferGeneratorConfigUseCases.ts`, `offerConfig.ts`, `ConfigConfirmStep.tsx`). **Breaking**: `PUT /campaigns/offers/config` com intervalo < 60 s passa a dar 400; configuração salva com valores antigos continua valendo no envio até ser salva de novo (o slider já mostra o valor corrigido).
- **Termômetro de risco no `RangeSlider`** (`status`): cor da faixa e rótulo central animados pela média do intervalo (`intervalRisk`, com teste); "Alto risco" pulsa. Textos de confirmação e contagem regressiva em minutos (`m:ss`).

### Added — app 0.31.0

- **`RangeSlider.tsx`** (`components/`) — faixa mínimo–máximo em barra com dois cursores arrastáveis; valores nos extremos acompanham o arraste, limites da escala abaixo, `minDistance`, teclado e `aria-valuetext`. Regra `clampRange` pura e testada. **`ConfigConfirmStep.tsx`**: intervalo entre grupos usa o slider no lugar de dois campos numéricos.
- **`theme.ts`** — `<Switch>` no padrão iOS em todo o painel (trilho verde ligado, bolinha branca com sombra, sem ripple, foco visível, claro/escuro), via override `MuiSwitch`: nenhuma tela muda.
- **`docs/padrao-ui-painel.md`** — tabela caso → componente (switch, faixa, cooldown, ícone, confirmação) + regra no AGENTS.md.

### Fixed — campaigns (api 0.30.0 · app 0.30.0)

- **Busca de grupos trazia só parte dos grupos** — a configuração do gerador listava `chat_conversations` (50 por página, sem arquivadas): grupo sem mensagem recebida não existia no chat e nunca aparecia. Agora **`IMessagingEngine.listParticipatingGroups`** (adapter Baileys, `groupFetchAllParticipating`, cache 60 s) + **`ISessionGroupDirectory`**/`ChatSessionGroupDirectory` + **`ListSessionGroupsUseCase`**/`EnsureSessionGroupUseCase` + rotas `GET /campaigns/offers/config/groups` e `POST …/config/groups/ensure`. Regra pura **`mergeSessionGroups`** (busca sem acento/caixa; sessão fora → lista parcial). Painel: `useSessionGroups` usa a rota nova; marcar grupo sem conversa cria a conversa na hora (`ConfigGroupsStep`).
- **`PrismaChatConversationRepository.ts`** — conversa sem mensagem (criada como destino) vai ao fim da lista (`nulls: 'last'`), não ao topo.

### Fixed — app 0.30.1

- **`AppLayout.tsx`** — trocar de tenant não recarregava as páginas (dados do tenant anterior ficavam na tela) e erro no clique era engolido. Agora recarrega em `/dashboard` após a troca e mostra aviso em falha; item selecionado vem do estado, não do `localStorage`.

### Fixed — api 0.29.3 (API caindo em loop — causa raiz)

- **`app/onSendHooks.ts`** (novo), **`app.ts`** — os dois hooks `onSend` globais (`X-Server-Time` e `Content-Disposition` do storage) viram **síncronos**. Causa raiz do incidente: com `onSend` async, `reply.send()` devolve antes de a resposta ser escrita; em handler async que envia sem `return reply` (quase todas as rotas) o Fastify chamava `send` de novo, e a 2ª escrita lançava `ERR_HTTP_HEADERS_SENT` dentro de uma promise — rejeição não tratada, processo morto. Com 1 hook async a ordem das microtasks escondia; o 2º hook (0.29.1) fez acontecer em toda requisição, com ou sem extensão. O 0.29.2 corrigiu só um sintoma (hooks da extensão). Reprodução e regressão em **`onSendHooks.test.ts`**.
- **`server.ts`** — `unhandledRejection` loga com stack e mantém o processo (uma requisição não derruba todas as sessões); `uncaughtException` loga com stack e encerra (antes só a 1ª linha do erro chegava ao log do Render).

### Fixed — api 0.29.2 (hotfix: API caindo em loop)

- **`extensionAuthHook.ts`**, **`extensionRequestGuard.ts`** — hooks async respondiam 401/403 com `send` + `return;`. Com `onSend` async, `reply.sent` ainda é false quando o Fastify decide chamar o handler: heartbeat/`/me` rodavam sem sessão (TypeError) e respondiam de novo (`ERR_HTTP_HEADERS_SENT`, exceção não tratada → processo caía). Bug latente desde a F1; o `onSend` do `X-Server-Time` (0.29.1) alongou a escrita e fez a corrida acontecer sempre. Agora `return reply.code(…).send(…)`. Teste de regressão `extensionHooks.test.ts` reproduz a corrida.
- **`RecordLifecycleSignalUseCase.ts`** — sinal de instalação ainda não vinculada (FK `P2003`) virava 500 na rota pública; agora é descartado.

### Added — app 0.29.0

- **Padrão de ícones** — `lucide-react@1.55.0` + **`AppIcon.tsx`** com tokens de tamanho (`inline` 1.25em acompanha o texto em desktop/mobile; `sm`/`md`/`lg` em px). Decisão em **`docs/padrao-icones.md`** e regra no AGENTS.md.
- **`AudiencePicker.tsx`**, **`OfferResultPanel.tsx`** — públicos-alvo com ícone Lucide na mesma linha do nome (antes: emoji acima); mapa `AUDIENCE_ICONS` em `offerConfig.ts`, emoji removido de `strings.ts`.

### Added — app 0.28.0 · api 0.29.1

- **`CooldownBar.tsx`** (`components/`) — barra de energia reutilizável para qualquer cooldown: esvazia até zerar por `requestAnimationFrame` escrevendo `transform` no DOM (React só re-renderiza 1×/s), recalcula pelo relógio a cada quadro (aba em segundo plano retoma no ponto certo), cor contínua verde→laranja→vermelho, células, brilho, pulso na reserva baixa; `role="progressbar"`, `prefers-reduced-motion`, temas claro/escuro.
- **`serverClock.ts`** + **`apiClient.ts`** — relógio do servidor estimado pelo ponto médio da ida e volta (amostra de menor latência); `serverNow()` / `serverToLocal()`.
- **`app.ts`** (api) — header `X-Server-Time` em toda resposta, exposto no CORS.
- **`OfferDispatchProgress.tsx`** + **`dispatchCooldown.ts`** — card "Envio" mostra a espera sorteada até o próximo envio.

### Added — campaigns (api 0.29.0 · app 0.27.0)

- **`IMessagingEngine.sendPresence`** + **`BaileysMessagingEngineAdapter`** — capacidade "digitando…"/"pausado" no motor (Baileys só no adapter).
- **`ChatOfferMessageSender.ts`** — com `simulateTyping`, mostra "digitando…" por `typingSeconds` (renovado a cada 8 s) antes da oferta; falha na presença não segura o envio.
- **`ProcessDueOfferDispatchesUseCase.ts`** — timeout do envio soma o tempo de digitação.
- **`offerTyping.ts`**, **`UpdateOfferUseCase.ts`**, schemas — `typingSeconds` inteiro 1–30, padrão 15.
- **Migration `20261027150000_add_offer_simulate_typing`** — `offers.simulateTyping` (false) e `offers.typingSeconds` (15).
- **`OfferResultPanel.tsx`** — switch "Simular digitação" abaixo de "Marcar todos", com contador −/+ do tempo; **`useOfferGenerator.ts`** grava otimista e ignora respostas fora de ordem.

### Fixed — app 0.26.1 · extension 3.2.0

- **`AppLayout.tsx`** — lista de tenants só era carregada no login; após recarregar a página ficava vazia e o seletor de tenant sumia (super admin preso no tenant atual). Agora carrega ao montar o layout.
- **`index.ts`** (extensão) — clique no ícone foca a aba do painel já aberta em vez de abrir outra. **`webpack.js`** inclui a origem do painel em `host_permissions` (a atualização pede a permissão nova ao usuário).

### Added — extension (api 0.28.0 · app 0.26.0)

- **`extension.routes.ts`** — `DELETE /extension/marketplaces/ml/session`: "Desconectar Mercado Livre" chamava rota inexistente. Revoga o consentimento ML de todas as sessões da extensão do tenant e apaga a sessão cifrada; etiqueta e secreto ficam. `POST /extension/marketplaces/ml/consent` reautoriza a instalação.
- **`ClearAffiliateSessionUseCase.ts`** + **`clearSession`** no repositório — idempotente, audita `AFFILIATE_SESSION_ACCOUNT_RESET`.
- **`IAuditLogRepository.ts`** — espelho TS ganha `AFFILIATE_SESSION_ACCOUNT_RESET` (já existia no enum Prisma).
- **`useExtension.ts`** — "Sincronizar agora" reautoriza a instalação antes do sync; **`ExtensionMlCard.tsx`** mostra erro ao desconectar.

### Fixed — extension (app 0.25.4 · extension 3.1.3)

- **`marketplaceSession.ts`** — captura descartava cookies de sessão do navegador (`!cookie.session`); o status "Logado" não. Com `ssid` de sessão: painel mostrava "Logado", mas o sync falhava com `ml_not_logged` sem chamar a API.
- **`handlers.ts` / `channel.ts`** — `ml.syncSession` escondia falha como `UNCHANGED`; agora `FAILED` + `errorCode`.
- **`useExtension.ts`, `ExtensionMlCard.tsx`, `BrowserSessionCredentialDialog.tsx`** — "Sincronizar agora" mostra erro (antes: rejeição sem `catch`).
- **`extensionApi.ts`** — status ML lia `GET /integrations/affiliate-credentials/MERCADO_LIVRE`, rota inexistente (404 → sempre "Ainda não sincronizada" e sem etiqueta). Agora lê da lista.

### Fixed — extension (api 0.27.1 · extension 3.1.2)

- **`GetExtensionProfileUseCase.ts`** — `GET /extension/me` devolvia `{ id, name, email, tenants[].mlSessionAllowed }`, mas a extensão lê `{ user, mlTenantId, tenants[].permissions }`. Com `/me` respondendo 200, o handshake estourava em `profile.user.id` e o painel mostrava "Extensão não encontrada". **Breaking** do contrato `/me` (único consumidor: a extensão).
- **`handlers.ts`** (extensão) — handshake tolera perfil sem `user`.
- **`guard.ts` / `apiFetch.ts`** (extensão 3.1.1) — ops públicas esperam no máximo 1,2s pela API; `apiFetch` com timeout de 10s.

### Added — extension (api 0.27.0)

- **`extension.routes.ts`** — `PUT /extension/marketplaces/ml/session`: rota que a extensão já chamava e não existia (sync sempre 404). Exige consentimento ML da sessão e entitlement; guarda só `ML_SESSION_COOKIES`, busca a etiqueta ativa no ML e grava via `UpsertAffiliateSessionUseCase`.
- **`extensionAuthHook.ts`** — contexto expõe `mlConsent`.

### Fixed — extension (api 0.26.1)

- **`extension.routes.ts`** — `POST /extension/session` lia `user.id` e `request.tenantId`, que não existem (`request.user.userId` / `request.tenantContext.tenantId`): 403 para todos e depois 500 no Prisma. Rotas agora usam os tipos do Fastify, sem `as any`.
- **`PrismaExtensionSessionRepository.ts`** — `create` → `issue` (upsert por usuário+instalação). Revincular o mesmo navegador violava `@@unique([userId, installationId])` → 500.
- **`lifecycle.ts`** (extensão) — evento sem `channel` obrigatório → 400.

> **Estado do versionamento (2026-09-25)**: `api/package.json` e `app/package.json` estão em
> `0.12.0`, mas a única TAG do repositório é `v0.2.0` e a última seção fechada aqui é `[0.2.0]`.
> Tudo abaixo é trabalho acumulado desde então, atravessando várias versões dos `package.json`
> sem seção nem TAG correspondente — AGENTS.md §31.3 pede os três lugares em sincronia.
>
> Sanar isso exige decidir o recorte das versões intermediárias, o que não dá para inferir do
> histórico com segurança. Duas saídas: criar `release/v0.11.0` distribuindo o conteúdo abaixo
> entre as versões que ele representa, ou assumir `0.11.0` como marco único, fechando a seção
> com tudo. A segunda é mais honesta com o que de fato foi entregue em bloco.
>
> _Remover esta nota ao fechar a primeira seção de versão._

### Added

#### Frontend (`app/`) — Diálogo de credencial ML com wizard da extensão (`0.25.0`)

Substitui o diálogo genérico de etiqueta pelo wizard completo da extensão ao configurar Mercado Livre.

- **`app/src/features/settings/components/BrowserSessionCredentialDialog.tsx`** — novo diálogo para provedores com sessão de navegador; embute `ExtensionSetupWizard` quando extensão não está conectada, exibe status ML (sessão, última sync, etiqueta) quando conectada; botão de sincronizar e link para `/settings/extension`
- **`app/src/pages/settings/AffiliateCredentialsPage.tsx`** — detecta `usesBrowserSession` e abre `BrowserSessionCredentialDialog` ao invés de `AffiliateCredentialDialog` para ML; `onClose` recarrega credenciais

#### API (`api/`) — HubOutboxWorker e ExtensionRetentionJob (F6, `0.26.0`)

Worker de outbox para envio de eventos de extensão ao hub central com assinatura M2M HMAC.

- **`api/src/modules/extension/infrastructure/hub/hmacSigner.ts`** — assinatura M2M canônica (`method\npath\nquery\ntimestamp\nnonce\nsha256(body)`), headers `X-Application-Key`/`X-Timestamp`/`X-Nonce`/`X-Signature`; recalculada a cada tentativa
- **`api/src/modules/extension/domain/contracts/IHubOutboxRepository.ts`** — porta: `claimHeads` (cabeça por `clientKey`, `SKIP LOCKED`), `markSent`, `markDead`, `scheduleRetry`, `purgeSent`, `purgeDead`
- **`api/src/modules/extension/infrastructure/repositories/PrismaHubOutboxRepository.ts`** — implementação Prisma; `claimHeads` bloqueia cliente com evento `DEAD`; `DISTINCT ON (clientKey)` com `FOR UPDATE SKIP LOCKED`
- **`api/src/modules/extension/infrastructure/hub/HubOutboxWorker.ts`** — worker setInterval 5 s, head-of-line por `clientKey`, POST `${hubUrl}/events` com fetch nativo + 8 s timeout; 4xx → DEAD imediato; 5xx/rede → backoff 1 min → 24 h (×2), máx 10 tentativas; `HUB_EVENTS_ENABLED` + `HUB_EVENTS_CONFIGURED` para ligar
- **`api/src/modules/extension/infrastructure/jobs/ExtensionRetentionJob.ts`** — job diário com `pg_try_advisory_lock`; purga outbox SENT > 30 d, DEAD > 90 d, lifecycle events > 365 d, sessões revogadas/expiradas > 30 d
- **`api/src/modules/extension/infrastructure/extensionContainer.ts`** — adicionado `outboxRepository`
- **`api/src/app/server.ts`** — registro do worker e retention job com gate `HUB_EVENTS_ENABLED && HUB_EVENTS_CONFIGURED`; shutdown gracioso
- **`api/src/modules/extension/infrastructure/hub/hmacSigner.test.ts`** — vetor de assinatura M2M: formato canônico, body vazio, query string, uppercase de método, unicidade de nonce
- **`api/src/modules/extension/infrastructure/hub/HubOutboxWorker.test.ts`** — 2xx → SENT, 4xx → DEAD, 5xx → retry com backoff, max attempts → DEAD, network error → retry, backoff cap 24 h

#### API (`api/`) — MercadoLivreAffiliateClient: geração automática de links de afiliado ML (`0.25.0`)

Cliente da API interna do programa de afiliados do Mercado Livre (não documentada; requer sessão de navegador sincronizada pela extensão).

- **`api/src/modules/campaigns/domain/contracts/IMercadoLivreAffiliateClient.ts`** — porta: `createAffiliateLinks` (batch até 20 URLs → short_url), `getActiveTag`
- **`api/src/modules/campaigns/infrastructure/http/MercadoLivreAffiliateClient.ts`** — bootstrap (GET link-builder → cookies temporários `_csrf`, `_d2id`, `_mldataSessionId`), tags (`/affiliate-program/api/v2/stripe/user/tags`), createLink (`POST /affiliate-program/api/v2/affiliates/createLink`). Nunca loga cookies/body/headers. 8s timeout. Validação anti-injeção de cookie

### Fixed

#### Extensão Chrome (`extension/`) — Popup abria localhost em produção (`3.0.1`)

- **`extension/dist/`** — rebuild com `.env` de produção; dist anterior foi gerado com `.env.dev` (localhost:5174). Botão "Abrir painel" agora abre `https://app.copysync.app`

### Changed

- **`api/src/modules/campaigns/application/use-cases/GenerateOfferUseCase.ts`** — quando URL colada é produto ML sem `matt_word` e o tenant tem sessão da extensão, gera link de afiliado automaticamente via `MercadoLivreAffiliateClient`. Degradação graciosa: falha na API ML → `OFFER_LINK_NOT_AFFILIATE` como antes
- **`api/src/modules/campaigns/infrastructure/offersContainer.ts`** — wiring do `MercadoLivreAffiliateClient` no container

---

#### Painel (`app/`) — Feature Extensão: canal, wizard, configurações (`0.24.0`)

Feature completa de gestão da extensão Chrome no painel.

- **`app/src/features/extension/channel/client.ts`** — cliente de canal `chrome.runtime.sendMessage` via `externally_connectable`; tenta IDs de `VITE_EXTENSION_IDS`, cache do ID ativo, timeout 3s
- **`app/src/features/extension/hooks/useExtension.ts`** — hook principal: detecta extensão, handshake, status ML, credencial, connect, sync, disconnect
- **`app/src/features/extension/services/extensionApi.ts`** — chamadas à API de extensão: issueSession, revokeSession, listSessions, getMlCredentialStatus, disconnectMl
- **`app/src/features/extension/strings.ts`** — textos i18n pt-BR (settings, ml, wizard, errors)
- **`app/src/features/extension/components/ExtensionSetupWizard.tsx`** — wizard 4 passos (detectar, vincular, sincronizar, concluir)
- **`app/src/features/extension/components/ExtensionMlCard.tsx`** — card de status ML com sync, desconectar, aviso de expiração
- **`app/src/features/extension/components/ExtensionStatusBadge.tsx`** — chip colorido por status da extensão
- **`app/src/pages/settings/ExtensionSettingsPage.tsx`** — página Configurações › Extensão

### Changed

- **`app/src/features/settings/components/SettingsLayout.tsx`** — adicionado item "Extensão" na navegação de configurações
- **`app/src/routes/AppRoutes.tsx`** — rota `/settings/extension`
- **`app/src/contexts/AuthContext.tsx`** — logout explícito revoga sessão da extensão (`DELETE /api/extension/session`, best-effort)

---

#### Extensão Chrome (`extension/`) — v3.0.0: reescrita para modelo cookie-auth + channel (`3.0.0`)

Reescrita completa da extensão do modelo Bearer-token/password-login para cookie-auth via painel.
A extensão não tem mais tela de login — sessão vem do cookie HttpOnly `__Host-ext_session` definido
pelo painel. Comunicação painel↔extensão via `externally_connectable` channel com envelope versionado.

- **`extension/src/background/channel/`** — pipeline de canal: validação de origem, filtro de envelope (TTL 15s, anti-replay), guard de sessão/permissão, handlers para 5 ops v1 (handshake, bridge.identify, session.changed, ml.status, ml.syncSession), `assertNoSecrets` para impedir vazamento de cookies
- **`extension/src/contract/channel.ts`** — contrato do canal (envelope, ops, error codes), copiado identicamente para `app/src/features/extension/contract/channel.ts`
- **`extension/src/background/apiFetch.ts`** — HTTP client com cookie auth (`credentials:'include'`), sem Bearer tokens
- **`extension/src/background/store.ts`** — substitui `authStore.ts`; sem tokens em storage; apenas settings, syncState, installationId, mlCookieHash
- **`extension/src/background/sessionResolver.ts`** — single-flight `GET /api/extension/me` com cache TTL 5min
- **`extension/src/background/lifecycle.ts`** — onInstalled/onStartup, heartbeat 30min, reserve sync 60min, uninstall URL
- **`extension/src/background/constants.ts`** — listas de cookies ML reais (ssid, orguseridp, orgnickp, orguserid) confirmadas pelo spike F0
- **`extension/src/background/marketplaceSession.ts`** — leitura de cookies via `chrome.cookies.getAll` com hash SHA-256 para detecção de mudanças
- **`extension/src/background/syncSession.ts`** — sync via `PUT /api/extension/marketplaces/ml/session` com cookie auth, rate limit 15min
- **`extension/src/background/index.ts`** — SW entry: channel, lifecycle, alarms, `cookies.onChanged` debounce, popup messages
- **`extension/src/popup/`** — popup simplificado: tela "conectar via painel" (sem login) ou status ML + sync; sem tag/tenant/logout
- **`extension/public/manifest.json`** — removido `content_scripts`, `scripting`/`tabs` permissions, hosts `.ar`/`.mx`; adicionado `externally_connectable`
- **`extension/webpack.js`** — removido entry `content`; transforms para `externally_connectable.matches` e `host_permissions` a partir de env; strip `key` em build de loja
- **`extension/scripts/check-contract-sync.mjs`** — verifica paridade `channel.ts` entre extension/ e app/

### Removed

- **`extension/src/content/index.ts`** — content script eliminado (cookies lidos via API `chrome.cookies`)
- **`extension/src/background/authStore.ts`** — substituído por `store.ts` (sem tokens)
- **`extension/src/background/apiClient.ts`** — substituído por `apiFetch.ts` (cookie auth)
- **`extension/src/contract/messages.ts`** — substituído por `contract/channel.ts`
- **`extension/src/contract/api.ts`** — não mais necessário

### Changed

- **`api/src/modules/extension/domain/constants.ts`** — nomes de cookies ML corrigidos de placeholders para nomes reais; TTLs: 7d→30d sliding, 30d→90d absolute

---

#### Backend — M1-B: Hub billing receiver, provisioning, invites, entitlements (`0.20.0`)

- **`api/src/modules/integrations/billing/verifyBillingHmac.ts`** — HMAC verification (sha256, timingSafeEqual, ±5min drift tolerance)
- **`api/src/modules/integrations/billing/ApplyBillingEventUseCase.ts`** — processa eventos do hub: provision (subscription.activated), status changes (renewed/reactivated→ACTIVE, payment_failed→SUSPENDED, canceled/expired→CANCELLED), idempotency via BillingEventReceipt, seq watermark, entitlements sync inline
- **`api/src/modules/integrations/billing/billing.routes.ts`** — POST /integrations/billing/webhook com raw body parser, HMAC auth, sem authHook
- **`api/src/modules/integrations/billing/SyncTenantEntitlementsUseCase.ts`** — sincroniza entitlements do tenant a partir de PlanEntitlementPreset
- **`api/src/modules/integrations/billing/ReconcileSubscriptionsUseCase.ts`** — reconciliação periódica com lease (JobLease), placeholder para M2 hub API
- **`api/src/modules/tenants/application/use-cases/ProvisionTenantUseCase.ts`** — cria Tenant + User + UserTenant(ADMIN) + UserInvite em UoW, email afterCommit
- **`api/src/modules/tenants/application/use-cases/UpdateTenantStatusUseCase.ts`** — muda status, emite TENANT_SUSPENDED para SUSPENDED/CANCELLED
- **`api/src/modules/users/application/use-cases/InviteUserUseCase.ts`** — convite por email com token hash, expiração 7 dias
- **`api/src/modules/users/application/use-cases/AcceptInviteUseCase.ts`** — aceita convite (3 paths: novo user, user existente sem senha, user com senha)
- **`api/src/modules/tenants/presentation/routes/provisioning.routes.ts`** — rotas super-admin: POST /provisioning/tenants, PATCH /:id/status, POST /:id/invite
- **`api/src/modules/auth/presentation/routes/invite.routes.ts`** — GET/POST /auth/invites/:token (public)
- **`api/src/modules/sessions/infrastructure/listeners/TenantSuspendedSessionListener.ts`** — desconecta sessões ativas ao suspender tenant
- **`api/src/shared/database/UnitOfWork.ts`** — UoW pattern com TransactionClient + afterCommit
- **`api/src/shared/events/InternalTeamEvent.ts`** — eventos MEMBER_DEACTIVATED e TENANT_SUSPENDED
- **`api/src/shared/events/InternalEventBus.ts`** — generalizado para InternalEvent = InternalMessagingEvent | InternalTeamEvent
- **`api/src/modules/users/domain/contracts/IUserInviteRepository.ts`** + **`PrismaUserInviteRepository.ts`** — repositório de convites
- **`api/src/modules/integrations/domain/contracts/IEmailSender.ts`** — porta email (NoopEmailSender, SmtpEmailSender, EmailSenderFactory)
- **`api/src/shared/utils/normalizeEmail.ts`** + **`generateInviteToken.ts`** — utilitários de convite
- **`api/prisma/migrations/20261026140000_add_billing_integration_models/`** — TenantEntitlement, PlanEntitlementPreset, BillingEventReceipt, JobLease, planSlug/lastBillingEventSeq em Tenant, mustChangePassword em User

#### Frontend — M1-B: Tela de aceitar convite (`0.19.0`)

- **`app/src/pages/InvitePage.tsx`** — tela pública /invite/:token (info do convite, set password, aceitar)
- **`app/src/services/invite.service.ts`** — service para GET/POST invite API
- **`app/src/i18n/locales/pt-BR/invite.json`** + **`en/invite.json`** — i18n do fluxo de convite

### Changed

- **`api/src/app/routes.ts`** — registro condicional de billingRoutes (BILLING_ENABLED) e provisioningRoutes
- **`api/src/app/server.ts`** — billing reconciliation interval, warning EMAIL_SENDER=noop+BILLING_ENABLED, cleanup no shutdown
- **`api/src/shared/config/env.ts`** — vars BILLING_* e EMAIL_* para billing hub e email sender
- **`api/src/shared/http/hooks/superAdminHook.ts`** — hook de autorização super-admin
- **`api/src/modules/tenants/domain/entities/Tenant.ts`** — adicionado lastBillingEventSeq, isSuspended()
- **`api/src/modules/users/domain/entities/User.ts`** — passwordHash nullable, mustChangePassword, hasPassword()

---

#### Backend — M0 fundação: billing fields, team invites, auth flush, adapter unificado (`0.18.4`)

- **`api/prisma/migrations/20261026120000_add_team_invites_and_billing_fields/migration.sql`** — migration manual (prod DB): `tenants.billingCustomerId` (unique nullable), `tenants.suspendedAt`, `users.passwordHash` DROP NOT NULL, `users.passwordSetAt`, tabela `user_invites` com FK cascade + índice (tenantId, email)
- **`api/prisma/schema.prisma`** — modelo `UserInvite`, campos `billingCustomerId`/`suspendedAt` em Tenant, `passwordHash` nullable + `passwordSetAt` em User
- **`api/src/shared/errors/internal/TeamErrors.ts`** — `TenantSuspendedError` (403) e `UserInactiveError` (403) para rejeição semântica de tenant suspenso/membro inativo
- **`api/src/shared/http/hooks/resolveMembership.ts`** — extração da lógica duplicada de `tenantHook` + `sseAuthHook`; usa `TenantSuspendedError` em vez de `ForbiddenError` genérico
- **`api/src/shared/http/hooks/tenantHook.ts`** — refatorado para usar `resolveMembership`
- **`api/src/shared/http/hooks/sseAuthHook.ts`** — refatorado para usar `resolveMembership`
- **`api/src/modules/auth/application/use-cases/LoginUseCase.ts`** — guard `passwordHash` null → `InvalidCredentialsError` (contas provisionadas via billing sem senha)
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysAuthStatePersistence.ts`** — `flushAllAuthStates()` no shutdown (registry `activeFlushers` + `forceFlush`/`dispose` por sessão); elimina perda de auth state no SIGTERM
- **`api/src/app/server.ts`** — shutdown chama `flushAllAuthStates()` antes de `app.close()`; bootstrap usa `getActiveEngine()` em vez de criar 2ª instância do adapter Baileys
- **`api/.env.dev`** — `connection_limit=5` na DATABASE_URL (limita pool Prisma por processo)

#### Docs — billing via API central e plano de lançamento (`0.18.3`)

- **`docs/arquitetura-central-billing.md`** — decisão de 2026-10-26: a API central (`pulsosocial_api`) é o hub de checkout, assinatura, e-mail e créditos; o CopySync só recebe eventos HMAC, provisiona tenant e guarda entitlements. Lista o que implementar aqui, o que não fazer, a ordem, as alternativas descartadas (fork, 2ª instância, checkout próprio, SSO, repo novo, instâncias pelo hub), a carga do CopySync no hub e o que fica para o futuro (checkout para terceiros, cascata de gateway).
- **`.specs/features/service-desk/integracao-api-central.md`** — seção 9 com as decisões (sem fork, sem segunda instância, sem checkout próprio, cascata de gateway conservadora, créditos por flag de aplicação); §6 item 2 marcado como superado.
- **`.specs/features/service-desk/design.md`**, **`context.md`** — D7 marcada como superada; `Tenant.planSnapshot` vira `planSlug`; `origin` tipado em `ProvisionTenantUseCase`/`UpdateTenantStatusUseCase`; `EMAIL_SENDER=noop|smtp|hub`; decisão "não desconectar sessão de tenant suspenso" superada pela integração.
- **`AGENTS.md`**, **`docs/produto-roadmap.md`** — ponteiros para o doc novo.
- **`docs/arquitetura-escala.md`** — escada do Postgres dedicado (256mb dev → 0.5c-1g primeiro cliente → 1c-2g ~50 sessões), região Virginia, `connection_limit=5`, migração a partir do banco compartilhado.
- **`docs/plano-lancamento-hub-copysync.md`** — plano mestre em marcos M0–M4 amarrando hub, escala, produto e billing; rede de segurança S1–S7 para o PulsoSocial (central hoje sem testes/CI/staging); gestão de instâncias fica na infra e no super-admin do CopySync, não no hub.

#### Frontend (`app/`, `settings`) — Redesenho da tela de credenciais de afiliado (`0.18.2`)

- **`features/settings/components/AffiliateConnectionSummary.tsx`** — topo com progresso ("X de 3 marketplaces conectados", só ativas contam), logos com selo de conectado, barra que anima ao montar (sem animação com `prefers-reduced-motion`) e "Como funciona" em 3 passos; aviso de cifragem vira rodapé com cadeado
- **`features/settings/components/AffiliateCredentialCard.tsx`** — cabeçalho próprio (sem `SectionCard`): logo à esquerda do nome e chip de status sob o nome (ao lado, em 3 colunas, sobrepunha o nome); faixa e fundo translúcido na cor da marca; 3 destaques com ícone; CTA "Conectar {marketplace}"; hover com leve elevação
- **`features/settings/components/MarketplaceLogo.tsx`** — bloco branco da logo reaproveitado pelo card e pelo resumo
- **`features/settings/affiliateProviders.ts`** — `brandColor` (cor oficial, só como acento) e `highlights` (ícone + texto) por marketplace; textos em `strings.ts`

#### Frontend (`app/`, `settings`) — Logos dos marketplaces nos cards de credencial (`0.18.1`)

- **`app/public/assets/marketplaces/`** — `shopee.svg`, `amazon.svg` (Simple Icons, CC0, cor da marca) e `mercado-livre.svg` (theSVG, MIT); licenças em `LICENSE.md` da pasta
- **`features/settings/affiliateProviders.ts`** — catálogo troca o ícone genérico do MUI por `logo` (caminho do SVG)
- **`features/settings/components/AffiliateCredentialCard.tsx`** — logo em bloco de fundo branco com borda do tema, legível no claro e no escuro

#### Backend (`api/`, `integrations`) — Credenciais de afiliado (`0.18.0`)

Roadmap item 3. Doc: `docs/integracoes-credenciais-afiliado.md`; spec em `.specs/features/affiliate-credentials/`.

- **`prisma/schema.prisma`** + migration **`20261022135437_add_affiliate_credentials`** — enums `AffiliateProvider` (`SHOPEE`, `MERCADO_LIVRE`, `AMAZON`) e `AffiliateCredentialStatus`, tabela `affiliate_credentials` (`@@unique([tenantId, provider])`, segredo e sessão em colunas `Bytes` cifradas com `keyVersion` próprio, `publicIdentifier` opcional para a linha criada pela extensão) e 3 valores em `AuditAction` (`AFFILIATE_CREDENTIAL_UPSERTED`, `AFFILIATE_CREDENTIAL_DELETED`, `AFFILIATE_SESSION_SYNCED`)
- **`shared/security/AesGcmSecretCipher.ts`**, **`ISecretCipher.ts`**, **`SecretCipherFactory.ts`** — AES-256-GCM com Node `crypto`, AAD `tenantId:provider:campo` (blob trocado de linha/coluna não decifra); chave validada no primeiro uso: ausente/malformada → `SECRET_CIPHER_UNAVAILABLE` (503) só nas gravações que cifram, sem derrubar o boot
- **`shared/config/env.ts`** — `CREDENTIALS_ENCRYPTION_KEY` opcional (vazia = ausente) e carga de `api/.env.local` (gitignored) via `process.loadEnvFile`; **`package.json`** `engines.node >=20.12.0`
- **`app/server.ts`** — loga no boot se a chave está indisponível, sem imprimir o valor
- **`shared/errors/internal/AffiliateCredentialErrors.ts`**, **`SecretCipherErrors.ts`** — `AFFILIATE_CREDENTIAL_INVALID` (422, `meta.field`), `AFFILIATE_CREDENTIAL_NOT_FOUND` (404), `SECRET_CIPHER_UNAVAILABLE` (503), `SECRET_CIPHER_FAILED` (500)
- **`modules/integrations/domain/`** — entidade, contrato `IAffiliateCredentialRepository`, `maskIdentifier` (`••••3128`) e `affiliateProviderFields` (campos e regex permissivas por marketplace, verificadas em T0)
- **`modules/integrations/application/use-cases/`** — `List`, `Upsert` (secret vazio mantém o atual; cifra só quando há segredo), `Delete`, `SetStatus`, `Resolve` (único que decifra para uso; sem rota) e `UpsertAffiliateSession` (sessão da extensão: tag inválida descartada, tag só preenche ID vazio, auditoria só quando o token muda, blob indecifrável regravado sem 500)
- **`modules/integrations/infrastructure/`** — `PrismaAffiliateCredentialRepository` (tudo por `tenantId`; P2002 concorrente repete 1x; preenchimento de tag atômico no `WHERE`) e `PrismaAffiliateCredentialMapper`
- **`modules/integrations/presentation/`** — `GET/PUT/DELETE /integrations/affiliate-credentials[/:provider]`, `PATCH /:provider/status`, `PUT /:provider/session` (contrato da extensão), envelope `{ success, data }`, schema `AffiliateCredentialItem` sem campo secreto; **`app/app.ts`** registra o schema, a tag OpenAPI `Integrations` e `meta` no `ErrorResponse`
- **`shared/audit/IAuditLogRepository.ts`** — 3 ações novas, auditadas sem valor de chave/token

#### Frontend (`app/`, `settings`) — Configurações → Credenciais de afiliado (`0.18.0`)

- **`pages/settings/AffiliateCredentialsPage.tsx`** + rota `/settings/affiliate-credentials` em **`routes/AppRoutes.tsx`** — cabeçalho, aviso, grid 3/1 colunas de cards
- **`features/settings/components/AffiliateCredentialCard.tsx`** — chip Configurado/Não configurado/Inativo, valores só mascarados, switch Ativa, remover com `ConfirmDialog`; Mercado Livre mostra "Sessão sincronizada em …", "ID pendente" e orientação da extensão
- **`features/settings/components/AffiliateCredentialDialog.tsx`** — validação local espelhando o domínio, secret com olho e "mantido se vazio" na edição, mantém valores em erro e marca o campo recusado pela API
- **`features/settings/hooks/useAffiliateCredentials.ts`** — remoção/status otimistas com rollback; salvar não é otimista
- **`features/settings/affiliateProviders.ts`**, **`strings.ts`** — catálogo dos marketplaces e textos centralizados (inclui os de conta/senha migrados de `SettingsAccountPage`, `ChangePasswordForm`, `ChangePasswordPage`)
- **`features/settings/components/SettingsLayout.tsx`** — novo item de submenu; ícone do item agora é renderizado
- **`services/affiliateCredential.service.ts`**, **`types/api.types.ts`** — cliente e tipos do contrato
- **`services/apiClient.ts`** — erro rejeitado carrega `field` de `meta.field` (422)

#### Extensão (`extension/`) — rota de sessão disponível (`2.0.1`)

- **`extension/src/contract/api.ts`**, **`docs/extensao-navegador.md`** — rota `PUT …/session` deixou de ser pendência (T7b); extensão `2.0.1`

#### Deploy — credenciais de afiliado

- Criar **`CREDENTIALS_ENCRYPTION_KEY`** (`openssl rand -base64 32`) no dashboard da Render **antes** do deploy da API; sem ela as gravações que cifram respondem 503. Migration `add_affiliate_credentials` aplicada pelo `prisma:deploy`.

#### Extensão Chrome (`extension/`) — sessão de afiliado do marketplace (`0.17.6`)

Reescrita do legado "Redirect Flow" como projeto próprio (MV3, webpack + TypeScript), white label,
i18n `pt_BR`/`en` e temas sistema/claro/escuro. Doc: `docs/extensao-navegador.md`.

- **`extension/src/background/apiClient.ts`** — único lugar que monta URL (`env.apiUrl` + path): `login`, `refresh`, `syncAffiliateSession` (`PUT /integrations/affiliate-credentials/MERCADO_LIVRE/session` com `Authorization: Bearer` e `X-Tenant-Id`). Em 401 faz um refresh e repete; refresh recusado → limpa auth e `api_unauthorized`. 404 → `api_route_missing`, rede → `api_unreachable`, resto → `api_rejected`. Nunca propaga texto da API (AGENTS §13)
- **`extension/src/background/marketplaceSession.ts`** — único uso de `chrome.cookies` do projeto (cookie `ssid` do domínio do marketplace); acha a aba do marketplace e pede o CSRF ao content script, com fallback `chrome.scripting.executeScript` para aba aberta antes da instalação
- **`extension/src/background/syncSession.ts`** — `runSync('alarm'|'manual')` com mutex; grava `SyncState` (`syncing→ok|error`, `lastSyncAt`, `lastErrorCode`; `lastErrorDetail` só em DEV)
- **`extension/src/background/authStore.ts`**, **`errors.ts`**, **`index.ts`** — `chrome.storage.local` tipado (tenant padrão = primeiro da lista; `auth/select-tenant` valida pertencimento); `SyncError`; alarme `affiliate-session-sync` e `onMessage` com switch exaustivo em `RuntimeRequest`, remetente restrito à própria extensão
- **`extension/src/content/index.ts`** — só responde `page/get-csrf` lendo `meta[name="csrf-token"]`; sem polling, sem log, sem DOM
- **`extension/src/contract/messages.ts`** — `SyncErrorCode` ganha `login_invalid` e `login_no_tenant` (chaves `err_*` já existiam nas locales)
- **`extension/scripts/check-dist.mjs`** — pós-build: versão do manifest = `package.json`, sem `localhost`/IP privado, host de `API_URL` presente no `background.js`, sem `console.log(`/`debugger`, sem `_metadata/` nem `update_url`
- **`extension/scripts/check-cookie-scope.mjs`** — `chrome.cookies.*` só em `marketplaceSession.ts` e com `MARKETPLACE_COOKIE_DOMAIN`
- **`extension/scripts/check-i18n.mjs`** — paridade pt_BR ⇄ en e toda chave usada (`t()`, `data-i18n`, `data-i18n-attr`, `err_<SyncErrorCode>`) existe
- **`extension/README.md`**, **`docs/extensao-navegador.md`**, **`AGENTS.md`** — como rodar, variáveis, fluxo, contrato com a API (a rota `PUT …/session` ainda não existe — pendência de `.specs/features/affiliate-credentials`), sistema de proteção e publicação
- **`extension/src/popup/`** (`popup.html`, `popup.css`, `index.ts`, `view.ts`, `theme.ts`, `relativeTime.ts`) — popup redesenhado: tokens de cor da paleta do painel, tema sistema/claro/escuro (`prefers-color-scheme` + `data-theme` persistido), tooltips `tippy.js`, foco visível, `prefers-reduced-motion`, telas de login e de sessão (status, última sincronização relativa, seletor de espaço, etiqueta de afiliado, sair); só `textContent`/`createElement`, nunca `innerHTML`
- **`extension/public/_locales/{pt_BR,en}/messages.json`**, **`extension/src/core/i18n.ts`** — i18n nativo do Chrome; manifest usa `__MSG_*`; `t()` e `applyI18n()` com `data-i18n`/`data-i18n-attr`
- **`extension/public/manifest.json`** — chave `key` para ID estável (privada em `extension/.keys/*.pem`, ignorada); sem `update_url`; ícones gerados de `app/public/assets/brand/logo-source.png`
- **Revisão pós-implementação** — `apiClient.ts`: refresh recusado (401) limpa auth, refresh falho por rede/5xx não desloga; `API_URL` exige `https:` fora de DEV; `logout` revoga o refresh token em `POST /auth/logout` antes de limpar o storage; `authStore.ts`: escritas serializadas em fila (tema e etiqueta gravavam em paralelo e uma perdia), `applyRenewedAccessToken` não ressuscita sessão após logout/troca de tenant, `syncing` com mais de 5 min vira `idle` (service worker morto no meio); `index.ts`: popup recebe `AuthSummary` sem tokens, content script (`sender.tab`) não fala com o canal, `syncing` resetado em `onStartup`/`onInstalled`; `popup/index.ts`: etiqueta só marca "salva" após resposta ok e mostra erro inline
- **`api/package.json`**, **`app/package.json`** — `0.17.5` → `0.17.6`
- **Pendências** — rota `PUT …/affiliate-credentials/MERCADO_LIVRE/session` na API (T7b da spec), smoke com extensão carregada, nova listagem na Web Store, testes unitários: lista completa em `docs/extensao-navegador.md` → *Pendências*

### Removed

#### Extensão legada (`extension/iiobglifbapgfafnghkcakggkcaddpap/`)

- Pacote baixado da Web Store ("Redirect Flow") sai da pasta `extension/`; cópia preservada em `legadoML/`. Removidos com ele `_metadata/verified_contents.json` (assinatura da loja, inválida após edição) e `update_url` da listagem antiga, que fariam o Chrome auto-atualizar para pacote de terceiro

#### Docs — planos Starter/Profissional/Business e carga por plano (`0.17.5`)

- **`docs/produto-roadmap.md`** — planos reescritos conforme a tabela de venda (Starter R$ 97, Profissional R$ 167, Business R$ 247; limites por canal, Telegram a partir do Profissional, Template Instagram exclusivo do Business); funcionalidades 14-16 (menção a todos, domínio personalizado, níveis de suporte) e entitlements `mention_all_enabled`, `custom_domain_enabled`, `support_tier`; nova seção "Carga por plano" com sessões, msgs/dia e posts/dia por tenant e mix de referência para 1.000 tenants
- **`docs/arquitetura-escala.md`** — meta de dimensionamento recalculada pelos planos (~1.150 sessões WhatsApp + 650 Telegram para 1.000 tenants); gargalo identificado como envio em rajada nas janelas agendadas

#### Docs — estratégia de escala (`0.17.4`)

- **`docs/arquitetura-escala.md`** — novo: diagnóstico do acoplamento a processo único (registry Baileys, lease inexistente, WS/SSE e fila in-memory, mídia em disco), comparação com `legado1`/`legado2`, limites físicos por processo, arquitetura alvo (lease de sessão, shard, `PROCESS_ROLE` http/worker, BullMQ, Redis pub/sub, S3/R2), ordem de entrega em fases e escada de servidores Render × Hetzner+Coolify. Registra o estado da Render (disco em `/var/data`, Postgres compartilhado com o PulsoSocial) e a tabela de planos por faixa de sessões; seção 7 lista o que o adapter Baileys e o módulo `chat` gastam além do que o roadmap de afiliados exige (ingestão 1:1, presença, reações, avatares, blob único de auth state) e a ordem de corte

#### Chat — @menção resolvida (recebimento) e estruturada (envio) (`0.17.0`)

- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — `extractBaileysMessage` passa a capturar `contextInfo.mentionedJid`; novo `resolveMentionsInBody` troca `@<lid>` pelo telefone real via `signalRepository.lidMapping` (mesmo padrão já usado para participante de grupo) antes de persistir/emitir a mensagem recebida. Corrige menção exibida como LID cru em vez do contato
- **`BaileysMessagingEngineAdapter.ts`** (`0.17.3`) — `resolveMentionsInBody` cai no metadata do grupo (`GroupMetadataSnapshot.lidToPhone`, montado de `participants[].id/lid + phoneNumber`) quando `signalRepository.lidMapping` não conhece o LID: o store só mapeia quem já trocou chaves com a sessão, então menção vinda de outro aparelho (WhatsApp Web) a um terceiro do grupo chegava ao painel como `@<LID>`. O metadata já é buscado e cacheado pelo roteamento da própria mensagem — sem ida extra à rede
- **`api/src/modules/messaging/domain/contracts/IMessagingEngine.ts`**, **`BaileysMessagingEngineAdapter.sendTextMessage`** — novo campo `mentions?: string[]` (telefones); convertido para JID e repassado em `socket.sendMessage(jid, { text, mentions })`, habilitando menção estruturada (destaque real no WhatsApp) no envio pelo painel
- **`api/src/modules/chat/application/use-cases/SendMessageUseCase.ts`**, **`chat.schema.ts`**, **`chat.routes.ts`** — `SendMessageInput`/body da rota `POST /conversations/:id/messages` aceitam `mentions` (array de telefones, `additionalProperties: false` mantido)
- **`app/src/features/chat/components/MessageComposer.tsx`** — digitar `@` numa conversa de grupo abre popover de participantes (busca com debounce via `chatService.listGroupParticipants`); selecionar insere `@<telefone>` no texto. `extractMentionPhones` lê o texto final no envio — único ponto que decide o que vira menção, então editar/apagar o `@<telefone>` depois de inserido também remove a menção
- **`app/src/services/chat.service.ts`**, **`app/src/pages/ChatPage.tsx`**, **`app/src/features/chat/components/ChatWindow.tsx`** — `mentions` passado ponta a ponta do composer até a chamada HTTP
- **`app/src/features/chat/strings.ts`** — novas strings em `chatStrings.mention` (popover de autocompletar), seguindo o padrão de chaves semânticas do arquivo
- **`app/src/features/chat/mentions.ts`** (`0.17.2`) — `splitMentions`/`extractMentionPhones` e `MentionNamesContext` (telefone → nome dos participantes da conversa aberta, montado em `ChatPage` como `participantNames` e provido em `ChatWindow`). **`RichMessageText.tsx`** renderiza `@<telefone>` conhecido como `@Nome` em destaque, como o WhatsApp Web; desconhecido segue como número. **`MessageComposer.tsx`** mostra `@Nome` no campo e converte para `@<telefone>` só no envio (`resolveMentionsForSend`) — o texto gravado e o enviado ao WhatsApp seguem com o telefone, que é o formato que todo cliente resolve de volta

#### Login — vídeo ambiente no painel desktop (`0.16.0`)

- **`app/src/pages/login/LoginAmbientVideo.tsx`** — novo: poster + `<video muted loop playsInline>` em loop atrás do overlay navy; montado após o primeiro paint (`requestIdleCallback`), fade de 600 ms no `canplay`, pausa com a aba oculta e retoma ao voltar, `ended` reinicia o loop, `play()` rejeitado cai no poster. Hook `useAmbientVideoAllowed` desliga o vídeo fora do desktop (md+), com `prefers-reduced-motion`, `Save-Data` e rede 2g
- **`app/src/pages/login/LoginShowcasePanel.tsx`**, **`loginContent.ts`** — painel desktop usa o vídeo (`LOGIN_IMAGES.ambient*`); mobile segue com a foto
- **`app/src/pages/login/loginReveal.ts`** — novo: keyframe `loginRise` (sobe 14 px, fade, blur 6 px → 0, 520 ms, ease-out cúbico) e `revealSx(delay)`; estado final = estado natural (sem opacidade 0 fora do keyframe) e `animation: none` em `prefers-reduced-motion`
- **`LoginShowcasePanel.tsx`**, **`LoginMobileBanner.tsx`** — reveal escalonado no load: headline palavra a palavra (70 ms), subtítulo aos 420 ms, índice 01–05 e prova social a partir de 600 ms com 60 ms por item; logo não anima. Mobile só fade/rise da headline curta. Substitui a animação única do bloco
- **`app/public/assets/login/team-ambient.{mp4,webm}`**, **`team-poster.webp`**, **`CREDITS.md`** — clipe Pexels (Ivan S, Pexels License), 12 s com crossfade de loop, 1280×720, ≈ 1 MB cada; comandos de troca em `docs/rebranding-copysync.md`

### Changed

#### Login — índice editorial no lugar das cápsulas (`0.15.1`)

Os 5 benefícios deixam de ser chips e viram um índice numerado que conta o fluxo do produto
em ordem (conectar → contas de afiliado → IA → horário → rodízio), sem fundo nem ícone.

- **`LoginShowcasePanel.tsx`** — `<ol>` com `01`–`05` em fonte tabular (branco α 0,55), rótulo 600, fios de 1 px (α 0,14); hover: número em `primary.light` e fio que cresce da esquerda (240 ms, desligado em `prefers-reduced-motion`); hint via `Tooltip describeChild` + texto só para leitor de tela; itens não focáveis
- **`loginContent.ts`** — `LoginBenefit` vira `{ label, hint }`, ícones removidos
- **`api/package.json`**, **`app/package.json`** — `0.15.0` → `0.15.1`

### Added

#### Login humanizada e premium em proporção áurea (`0.15.0`)

Tela de login com foto real de equipe, prova social e layout em proporção áurea, alinhada ao
propósito do produto (afiliados publicando ofertas). Validada em claro, escuro e mobile.

- **`app/src/pages/login/goldenRatio.ts`** — novo: `PHI`, divisão 61,8/38,2, tipografia 16/26/42 e espaçamentos 8×φⁿ; comentários no código indicam cada aplicação
- **`app/src/pages/login/loginContent.ts`** — novo: copy, `LOGIN_BENEFITS` (ícone + `Tooltip describeChild`) e caminhos das fotos; **`LoginShowcasePanel.tsx`** (desktop) e **`LoginMobileBanner.tsx`** (xs/sm) — novos
- **`LoginPage.tsx`** — grid áureo, card com blur e borda translúcida, reveal único desligado em `prefers-reduced-motion`, `aria-label` no toggle de tema e no olho da senha; `handleSubmit`, `IS_DEV`, `BrandLogo` e `APP_NAME` intactos
- **`app/public/assets/login/`** — `team-hero.webp` (~96 KB, `fetchPriority="high"`, dimensões reservadas) e 3 avatares (~3 KB, lazy), Unsplash License; autores e links em `CREDITS.md`
- **`docs/rebranding-copysync.md`** — subseção *Tela de login* (layout, fotos, como trocar)
- **`api/package.json`**, **`app/package.json`** — `0.14.2` → `0.15.0`

### Changed

#### Logo com fundo transparente (`0.14.2`)

- **`app/public/assets/brand/`** — fonte substituída pela versão com fundo transparente (128×128) e todos os derivados regenerados (favicon 16/32/ico, apple-touch 180, ícones 192/512, `logo-512`). Tamanhos acima de 128 px são ampliados; trocar por fonte maior quando houver
- **`api/package.json`**, **`app/package.json`** — `0.14.1` → `0.14.2`

#### Login alinhado ao posicionamento do produto (`0.14.1`)

O painel esquerdo do login falava em "CRM, chatbots e métricas" (herança do projeto original).
Agora apresenta o que o produto faz: ofertas de afiliado publicadas no automático. Copy produzida
com a skill de copywriting; visual sem roxo, só azuis da marca.

- **`docs/produto-roadmap.md`** — novo: funcionalidades, planos (Básico/Plus/Pro) com limites por tenant, chaves de entitlement sugeridas, ordem de entrega e copy de referência; **`AGENTS.md`** — ponteiro na seção *Marca e domínios*
- **`LoginPage.tsx`** — headline "Suas ofertas de afiliado publicadas no automático", subtítulo e 5 provas em `LOGIN_BENEFITS` (WhatsApp e Telegram, Shopee/Mercado Livre/Amazon, reescrita com IA, horário programado, rodízio de links), cada uma com ícone MUI e `Tooltip describeChild` focável por teclado; gradiente `#0b1a4a → #15307e → primary.main`; brilhos radiais `aria-hidden` no lugar dos círculos sólidos; "Bem-vindo de volta" vira `h1`
- **`api/package.json`**, **`app/package.json`** — `0.14.0` → `0.14.1`

#### Rebranding → CopySync — fase 2, painel (`0.14.0`)

Tela de login, sidebar, título da aba, favicon, apple-touch-icon e manifest PWA passam a usar a
marca CopySync. O nome do produto sai de uma constante única e o logo de um componente, então
nenhuma tela repete a string da marca (white label).

- **`app/src/shared/branding/brand.ts`** — novo: `APP_NAME` e caminhos dos assets de marca
- **`app/src/shared/branding/BrandLogo.tsx`** — novo: logo em tile branco arredondado com borda sutil; o PNG tem fundo branco, o tile mantém contraste igual sobre o gradiente do login e nos temas claro/escuro
- **`app/public/assets/brand/`** — fonte 1254 px e derivados (512, 192, 180, 32, 16, `.ico`) gerados com Pillow; **`app/public/site.webmanifest`** — novo, ícones 192/512 e cores de tema
- **`app/index.html`** — `<title>CopySync</title>`, `favicon.ico` + PNG 32/16, apple-touch-icon, link do manifest; `data-app="copysync"` (o `DomGuardian` valida só a presença do atributo, não o valor)
- **`LoginPage.tsx`** — logo e nome no painel esquerdo, cabeçalho mobile (substitui o tile "W" por `BrandLogo`) e rodapé via `APP_NAME`
- **`AppLayout.tsx`** — logo/nome da sidebar, tooltip de versão e rótulo padrão via `APP_NAME`; chave `localStorage` `waioprime-sidebar-collapsed` → `sidebar-collapsed` (usuário perde só a preferência de sidebar recolhida)
- **`conversations.mock.ts`**, **`resolveMediaUrl.ts`**, **`DomGuardian.ts`** — textos de mock e comentários
- **`app/.env.dev`** — comentário neutro; `VITE_DEV_PROXY_TARGET` segue na API atual com TODO até `api.copysync.app` existir
- **`app/package.json`** — `"name"` → `copysync-app`; **`api/package.json`**, **`app/package.json`** — `0.13.1` → `0.14.0`

### Removed

- **`app/public/assets/logo_waiochat.png`**, **`waioFavicon-256x256.png`**, **`waioLogo-256x256.png`**, **`waiochat-pro*.png`**, **`copysync-logo*.png`** (raiz) — substituídos por `assets/brand/`

#### Rebranding → CopySync — fase 1, documentação (`0.13.1`)

O projeto é cópia do WaioPrime e passa a se chamar **CopySync** (painel `https://copysync.app`,
API `https://api.copysync.app`). Nesta fase só documentação, assets e caminhos de clone mudam;
nenhum identificador de código, banco, Keychain ou container foi renomeado. Plano por fase e lista
do que **não** renomear em `docs/rebranding-copysync.md`.

- **`docs/rebranding-copysync.md`** — novo: identidade, fases 2–4 (painel, API, tooling) com arquivo e troca exata, itens proibidos (banco de produção `waioprime`) e comando de verificação
- **`AGENTS.md`** — seção *Marca e domínios* apontando para o guia
- **`README.md`**, **`api/README.md`**, **`.cursor/MCP_SETUP.md`**, **`.github/MCP_SETUP.md`**, **`api/db.instructions.md`**, **`.specs/features/service-desk/integracao-api-central.md`** — prosa, domínios e caminho do clone (`~/www/copysync`); dump local passa a `copysync-local.sql`
- **`.cursor/plans/rules_skills_mcps_copysync_c5f11ded.plan.md`** — renomeado (era `…_waioprime_…`); nomes propostos de rules/skills `copysync-*`
- **`.cursor/scripts/mcp/waioprime-mcp.zsh`** — alias `cw` abre `~/www/copysync` (caminho antigo não existe); reinstalar com `install-mcp-scripts.sh`
- **`app/public/assets/copysync-logo.png`**, **`copysync-logo-256x256.png`** — logo oficial (ainda não referenciado pelo painel; fase 2)
- **`render.yaml`** — só o comentário de cabeçalho; serviço continua `waioprime`
- **`api/package.json`**, **`app/package.json`** — `0.13.0` → `0.13.1`

### Added

#### Chat — Listas na barra de filtros e emoji no composer (`0.13.0`)

Chip ▾ ao fim da faixa `Tudo · Não lidas · Favoritas · …`, como no WhatsApp Web: abre as listas
do painel (ordem alfabética, com contagem) e "Nova lista". Com uma lista ativa o chip mostra o
nome e a contagem. A lista tem registro próprio no catálogo do tenant (`/api/chat/lists`): pode
ficar vazia, e renomear/excluir alcançam todas as conversas, não só as carregadas no painel.

- **`conversationFilters.ts`** (+ teste) — filtro `list:<nome>` (`listFilter`/`listFilterName`), `collectKnownLists`, `countInList` e `validateListName` (aparado, ≤ 40, sem repetir sem diferenciar maiúsculas); **`types.ts`** — `ConversationFilter` = `ConversationStatusFilter | ConversationListFilter`
- **`ConversationSidebar.tsx`** — chip ▾ (`aria-haspopup="menu"`), menu das listas e diálogo; props `knownLists` e `onCreateList(name, ids)` (sem o callback o chip não aparece)
- **`NewListDialog.tsx`** (+ teste) — nome com validação inline, busca, conversas com checkbox e contador; Criar só com nome válido e ≥ 1 conversa; tela cheia no mobile
- **`ChatPage.tsx`** — `handleCreateList`: otimista + `updateConversationState` em lote (`allSettled`); as que falham voltam e o snackbar avisa; o filtro da lista liga se alguma entrou
- **Editar e excluir lista** — ⋮ em cada item do menu ▾ (`aria-label` "Ações da lista <nome>") e, com uma lista ativa, um ⋮ ao lado do chip abre "Editar lista"/"Excluir lista". Editar reabre o `NewListDialog` em `mode="edit"` (nome e conversas pré-preenchidos; o próprio nome não conta como repetido; Salvar envia o conjunto final). Excluir pede confirmação no **`components/ConfirmDialog.tsx`** (novo, genérico; botão `error`). **`conversationFilters.ts`** — `planListUpdate(conversations, oldName, newName | null, memberIds)` (+ teste): regra pura que devolve só as conversas que mudam; `null` exclui. **`ChatPage.tsx`** — `commitListPlan` reúne o lote otimista + `allSettled` + reversão parcial + snackbar (`lists.updatePartialFailure`) e serve a criar/editar/excluir; `handleUpdateList` troca o filtro `list:antigo` por `list:novo`, `handleDeleteList` volta a Todos. Só as conversas carregadas no painel são regravadas — uma fora dele (outra sessão, arquivada) mantém o nome antigo
- **Catálogo de listas** — o painel passa a usar `GET/POST/PATCH/DELETE /api/chat/lists` em vez de tratar a lista como só o nome gravado em cada conversa. **`chat.api.types.ts`** — `ChatListDto` (`id: string | null`, `name`, `conversationCount`; `id: null` = nome antigo ainda só em `tags`) e `ChatListRef`; **`chat.service.ts`** — `listLists`, `createList`, `renameList(ref, newName)` (por id ou `by-name`), `deleteList(ref)`. **`ChatPage.tsx`** — estado `lists` carregado com as conversas e recarregado após criar/renomear/excluir e após mudar `lists` de uma conversa; `knownLists` = catálogo ∪ conversas carregadas; `handleCreateList` cria no catálogo **antes** de gravar membros (lista vazia persiste); `handleUpdateList` renomeia pela API (cascata em todas as conversas do tenant) e só depois grava a diferença de membros; `handleDeleteList` exclui pela API e espelha localmente. Sem fallback: se a API falhar, nada muda e o snackbar avisa (`lists.errors.*`; 409 → "Já existe uma lista chamada …"). **`conversationFilters.ts`** (+ teste) — `planListUpdate` deu lugar a `planListMembers(conversations, name, memberIds)` (só pertença, nunca renomeia) e aos espelhos `applyListRename`/`applyListRemoval`. **`ConversationSidebar.tsx`** (+ teste) — prop `lists: Array<{ name; count }>`: contagem do ▾, do chip ativo e da confirmação de exclusão vêm do catálogo. **`NewListDialog.tsx`** (+ teste) — criar/editar sem exigir conversa marcada
- **`strings.ts`** — grupo `lists` (+ `errors`, textos de lista vazia)
- **API — catálogo de listas** (`api/`) — migration **`20260925180000_add_chat_lists`**: tabela `chat_lists` (`tenantId`+`name` únicos, FK cascade) e GIN em `chat_conversations.tags`; aditiva, dado antigo em `tags` segue válido. Rotas `/api/chat/lists`: `GET` (catálogo ∪ nomes só em `tags`, com `conversationCount`, ordem alfabética; sem entrada → `id: null`), `POST { name }` (201; repetido → 200), `PATCH /:id { name }` e `PATCH /by-name { name, newName }` (renomeia + cascata em `tags` sem duplicar; colisão → 409 `CONFLICT`), `DELETE /:id` e `DELETE /by-name/:name` (204, cascata). Novos **`ChatList.ts`**, **`IChatListRepository.ts`**, **`PrismaChatListRepository.ts`**, **`chatConversationTagsSql.ts`** (`array_replace`/`array_remove` na transação do catálogo), `normalizeChatListName.ts`, use cases `ListChatLists`/`CreateChatList`/`RenameChatList`/`DeleteChatList` (+ testes de use case e de rota); `replaceTag`/`removeTag` em `IChatConversationRepository`. **`UpdateConversationStateUseCase.ts`** garante a entrada no catálogo de cada nome em `lists` (`ensure`). Doc: `docs/chat-listas.md`
- **`MessageComposer.tsx`** — botão de emoji habilitado: abre o `EmojiPicker` das reações num popover acima do botão, insere na posição do cursor (substitui seleção), mantém o foco no campo e o popover aberto para escolher mais; desabilitado com conversa encerrada ou barra de voz aberta

#### Chat — Anexos e mensagem de voz (`0.12.0`)

O operador envia documento, foto, vídeo (até 180 MB) e mensagem de voz gravada no navegador, em
lote, com legenda, arrastar e colar. O arquivo sobe em partes retomáveis; a mensagem nasce
`PENDING` e vira `SENT` (ou `FAILED`, com reenvio) quando o WhatsApp aceita. Versão `0.11.2` →
`0.12.0` em `api/` e `app/`. Doc: `docs/chat-midias-anexos.md`.

Migration **`20260925120000_add_pending_chat_message_status`** (aditiva: só `ALTER TYPE ... ADD
VALUE 'PENDING'`, no fim do enum). Env novas, todas opcionais (tabela na doc): `MEDIA_UPLOAD_*`,
`MEDIA_DISK_RESERVE_BYTES`, `MEDIA_TMP_RESERVE_BYTES`, `MEDIA_MAX_*`, `MEDIA_SEND_*`,
`MEDIA_PROCESS_CONCURRENCY`, `MEDIA_ECHO_*`, `MEDIA_PENDING_*`, `FFMPEG_PATH`/`FFPROBE_PATH`.
**Na Render: `MEDIA_PENDING_RECOVERY_ENABLED=true`** (padrão `false`: `api/.env` aponta para
produção). ffmpeg/ffprobe vêm do runtime nativo da Render (5.1.9 com `libopus`); `api/Dockerfile`
instala só para o `docker-compose` local.

##### api/

- **`prisma/schema.prisma`**, **`ChatMessageEnums.ts`**, **`IChatMessageRepository.ts`**, **`PrismaChatMessageRepository.ts`** — `PENDING`; `create` com status opcional (texto e recebidas seguem `SENT`); `transitionStatus` condicional (`SENT` tardio não sobrescreve `DELIVERED`) e `failPending` para a recuperação
- **`shared/errors/internal/MediaErrors.ts`** — oito erros de mídia/upload (AGENTS.md §13); **`shared/http/httpResponse.ts`** ganha `accepted` (202)
- **`shared/config/env.ts`** — env de mídia; pasta de upload derivada de `STORAGE_PATH`, fora da raiz estática (`media-uploads/` no `.gitignore`/`.dockerignore`)
- **`modules/media/domain/services/`** — regras puras com teste: `sniffMediaType` (magic bytes), `classifyOutboundMedia`, `sanitizeFileName`, `uploadPlan`, `diskBudget` (limites relativos ao disco), `mediaUploadConfig`, `parseProbeOutput`, `buildWaveform`
- **`media/infrastructure/uploads/DiskUploadSessionStore.ts`**, **`UploadSessionSweeper.ts`** — `.bin` esparso + lateral JSON atômico, mutex por upload; varredura de expirados e alerta de disco baixo
- **`media/application/use-cases/`** (criar, receber parte, consultar, cancelar, config) + **`media/presentation/routes/media.upload.routes.ts`** — `/media/uploads`, com parser `octet-stream` isolado no plugin e sem `bodyLimit` na rota
- **`media/infrastructure/storage/LocalMediaFileStore.ts`** — promoção por `rename` (`EXDEV` → cópia por stream) com a mesma regra de nome do download
- **`media/infrastructure/ffmpeg/`** (`FfmpegMediaProcessor`, `ffmpegArgs`, `runProcess`) — voz Ogg/Opus, probe, miniatura e ondas; `spawn` sem shell, whitelist de protocolo e demuxer, timeout com `SIGKILL`, capacidades detectadas no boot
- **`media/infrastructure/mediaContainer.ts`**, **`chat/infrastructure/chatMediaContainer.ts`** — singletons compartilhados pelas rotas de `media` e `chat`
- **`chat/application/use-cases/SendMediaMessageUseCase.ts`**, **`chat.routes.ts`**, **`chat.schema.ts`** — `POST /conversations/:id/messages/media`: id pré-gerado, classifica, grava `PENDING`, enfileira; 202 (200 se repetida)
- **`chat/infrastructure/queue/InMemoryOutboundMediaQueue.ts`**, **`DispatchOutboundMediaUseCase.ts`**, **`IOutboundMediaQueue.ts`**, **`IMessageStatusPublisher.ts`** — fila serial por conversa (2 por sessão, 2 no total) e despacho em `try/finally`, publicando `SENT`/`FAILED`
- **`RetryOutboundMediaUseCase.ts`** — `POST /messages/:messageId/retry`, reusa o id gravado
- **`FailOrphanPendingMediaUseCase.ts`**, **`ReconcileInterruptedUploadsUseCase.ts`**, **`app/server.ts`** — recuperação de `PENDING` atrás de flag (boot + a cada 5 min), reconciliação de uploads interrompidos, `drain` de 25 s no shutdown
- **`IMessagingEngine.ts`**, **`BaileysMessagingEngineAdapter.ts`**, **`buildBaileysMediaContent.ts`** — `createOutboundMessageId` e `sendMediaMessage` por arquivo (`{ url }`, stream), com duração, dimensões, miniatura, `waveform`, citação pelo mesmo `buildQuoted` do texto e checagem do `maxContentLengthBytes`
- **`isOwnOutboundEcho.ts`**, **`sentMediaCache.ts`** — eco da mídia própria descartado antes do download; `getMessage` responde pedido de reenvio da mídia enviada (grupo sem "Aguardando esta mensagem")

##### app/

- **`services/media.service.ts`**, **`services/chat.service.ts`**, **`types/media.api.types.ts`**, **`types/chat.api.types.ts`**, **`features/chat/types.ts`** — upload (`Content-Type` binário por chamada, `signal`, 120 s por parte), `sendMediaMessage`, `retryMessage`; `PENDING` → `sending`
- **`features/chat/media/chunkedUpload.ts`** — partes com retry exponencial por até ~3 min e retomada
- **`mediaPolicy.ts`**, **`dataTransferFiles.ts`** — espelho da classificação (tipo e tamanho) e arquivos de arrastar/colar
- **`outgoingMediaState.ts`**, **`useOutgoingMedia.ts`**, **`useMediaUploadConfig.ts`** — bolhas otimistas sobrepostas à lista, status antecipado do WS, decisões por `error.code`
- **`components/AttachmentMenu.tsx`**, **`AttachmentPreviewPanel.tsx`**, **`DropZoneOverlay.tsx`** — menu do clipe, prévia do lote com legenda por item, área de soltar
- **`messages/UploadProgressOverlay.tsx`**, **`messages/FailedMessageActions.tsx`**, **`MessageBubble.tsx`** — progresso, cancelar, tentar de novo e descartar na bolha
- **`MessageComposer.tsx`**, **`ChatWindow.tsx`**, **`MessageList.tsx`**, **`pages/ChatPage.tsx`**, **`strings.ts`** — clipe, colar, soltar e prévia integrados; textos centralizados
- **`voiceRecorderMachine.ts`**, **`pickRecorderMimeType.ts`**, **`useVoiceRecorder.ts`**, **`components/VoiceRecorderBar.tsx`** — voz: formato por navegador, ondas, pausar/retomar, pré-escuta e barra no lugar do composer. Microfone só com campo vazio; trocar de conversa gravando vira rascunho da conversa. O gravador vive num provider próprio (**`media/VoiceRecorderProvider.tsx`**), fora do `ChatPage` (o estado por quadro não re-renderiza a lista); soltar arquivo fica bloqueado com a barra aberta
- **`messages/AudioMessage.tsx`**, **`media/audioWaveform.ts`**, **`media/activeAudio.ts`** — bolha de áudio no estilo do WhatsApp Web: avatar do remetente (selo de microfone em nota de voz), play/pause, onda de 44 barras com trecho tocado e cursor arrastável (seek por clique/teclado), tempo corrente e velocidade 1×/1,5×/2×; onda real decodificada por Web Audio ao entrar no viewport (cache por URL) com onda provisória determinística por id enquanto isso (Safari fica na provisória); um áudio toca por vez
- **`messages/DocumentMessage.tsx`**, **`media/useMediaFileSize.ts`** — cartão de documento horizontal compacto: ícone por tipo com a extensão, nome em uma linha, subtítulo `ZIP • 2 MB` (tamanho por `HEAD` sob demanda, cache por URL) e botão de download; PDF/imagem/texto abrem em nova aba, o resto baixa. Download com o nome original: a API está em outra origem e o navegador ignora o `download` de link cross-origin, então o cartão passa `?name=` e a rota estática responde `Content-Disposition` com `filename*` (`app.ts`, `staticMediaPolicy.ts`)

### Fixed

#### Chat — `@Nome` na prévia da lista e resiliente à sessão fora (`0.17.5`)

O balão já exibia `@Nome`, mas a prévia da lista seguia com `@<telefone>` (a lista não tem os
participantes de cada grupo) e, com a sessão desconectada, até o balão voltava ao número porque
`listGroupParticipants` falha sem socket. Portado do `waioprime` e estendido.

- **`api/src/modules/chat/domain/services/resolveMentionNames.ts`** (+ teste) — função pura: `extractMentionPhonesFromText` e `resolveMentionNames` (`@<telefone>` → `@Nome` só com fronteira de espaço)
- **`api/src/modules/chat/application/use-cases/ListConversationsUseCase.ts`** — resolve os telefones mencionados nas prévias de grupo pelo contato do tenant numa única `findByPhones`; o valor gravado segue com o telefone
- **`app/src/features/chat/mentions.ts`** (+ teste) — `applyMentionNames`; **`ConversationListItem.tsx`** aplica na prévia de grupo via `useMentionNames`
- **`app/src/pages/ChatPage.tsx`** — `knownMentionNames` acumula contatos das conversas individuais carregadas + participantes de todo grupo aberto (participante vence no mesmo telefone) e alimenta tanto a `ConversationSidebar` quanto o `ChatWindow`; nomes seguem no balão mesmo sem a lista de participantes
- **`docs/chat-mencoes.md`** — novo: formato canônico, fluxo de recebimento/envio, painel, limites e o que não fazer

#### Sessions — sessão morria após dois deploys seguidos (`0.17.1`)

Sintoma: após o deploy, "Nenhum participante disponível" nos grupos e envio recusado — a única
sessão conectada constava `FAILED` no banco, com `lastConnectedAt` 379 ms antes do `FAILED`.

- **`api/.../baileys/BaileysErrorTranslator.ts`** — `translateDisconnect` passa a devolver `takenOverByAnotherInstance`, verdadeiro só para `connectionReplaced` (440). Só outra instância desta API consegue tomar a sessão com as mesmas credenciais (overlap do deploy na Render, ou API local apontando para o mesmo banco)
- **`api/.../baileys/BaileysMessagingEngineAdapter.ts`** — no `close` com a sessão tomada, o socket perdedor limpa o registro e sai sem gravar status nem emitir `SESSION_DISCONNECTED`. Antes gravava `FAILED` por cima do `CONNECTED` que a instância nova acabara de escrever; o bootstrap do deploy seguinte só reconecta `CONNECTED`, então pulava a sessão e ela ficava morta até reconexão manual. Teste em `BaileysErrorTranslator.test.ts`

#### Chat — Anexos e mensagem de voz (`0.12.0`)

- **`OutboundEchoRegistry.ts`**, **`outboundEchoRegistries.ts`**, **`BaileysMessagingEngineAdapter.ts`** — o registro de eco era por instância do adapter e há duas no processo: com o bootstrap ligado, a reação registrava numa e o eco chegava na outra. Agora é de módulo (`ReactionEchoRegistry.ts` reexporta)
- **`api/src/app/app.ts`**, **`shared/storage/staticMediaPolicy.ts`** — `/api/storage/` servia a raiz inteira: restrita a `media/` com caminho normalizado (`/media/../x` passava), `dotfiles: 'deny'` e `Content-Disposition: attachment` fora da allowlist inline (svg/html/xml abriam na origem da API)
- **`SetMessageReactionUseCase.ts`**, **`MessageBubble.tsx`** — reação recusada (409) em mensagem `PENDING`/`FAILED`: o id pré-gerado existe antes de a mensagem chegar ao WhatsApp. No painel, reagir e responder ficam ocultos em envio/falha
- **Revisão pós-implementação (api)** — `CreateUploadSessionUseCase.ts`/`env.ts`: teto de bytes abertos por usuário e mutex na criação (um operador podia reservar o disco inteiro e negar upload a todos os tenants); `media.upload.routes.ts`: vagas de partes em andamento adquiridas em `onRequest` (PUTs paralelos de 8 MiB podiam esgotar a memória); `DiskUploadSessionStore.ts`/`CancelUploadSessionUseCase.ts`: cancelar durante o consumo marca o upload e responde 409 (antes era ignorado e a mídia saía mesmo "cancelada"); varredura reconfere sob o mutex e nunca apaga `CONSUMING`; reconciliação reabre upload intacto em vez de apagar; `.bin` da voz sai após o consumo; `SendMediaMessageUseCase.ts`: documento não roda probe e probe que falha em foto/vídeo vira documento (antes 422); voz não grava legenda que o WhatsApp não recebe; `PrismaChatMessageRepository.ts`: varredura de pendentes lê a fila depois do `select` (reenvio podia voltar a `FAILED` enquanto era enviado); `sniffMediaType.ts`/`mediaFileExtension.ts`: subtipo declarado e extensão só com caracteres seguros, `ftyp` desconhecido não vira `video/mp4`, `avif`; voz só com ffmpeg **e** ffprobe
- **`ConversationSidebar.tsx`**, **`types.ts`** — filtro **Favoritas** na barra de conversas (a marcação existia no painel lateral e no menu, mas não havia como filtrar por ela)
- **Revisão pós-implementação (app)** — `OutgoingMediaProvider.tsx`/`VoiceRecorderProvider.tsx`/`AppLayout.tsx`: sair da tela do chat cancelava todos os envios e a gravação (providers sobem para o layout; logout/troca de tenant abortam); `messagesMerge.ts`/`ChatPage.tsx`: mídia confirmada com a conversa ainda carregando sumia; resync recarrega a conversa aberta (mídia `PENDING` ficava presa sob o véu); progresso limitado a ~4/s e `MessageBubble` memoizado (a página re-renderizava a cada 1%); `useMediaUploadConfig.ts`: tenta de novo e recarrega ao focar; `mediaSendRunner.ts`: consulta o GET do upload antes de reconfirmar/descartar (resposta perdida podia descartar mídia já enviada ou duplicá-la); `chunkedUpload.ts`: timeout por inatividade (60 s) em vez de 120 s pela parte inteira (uploads lentos nunca terminavam); colar do Office cola o texto; menu vazio some; rascunho de voz não envia em conversa encerrada

#### Chat — Responder volta a citar a mensagem no WhatsApp (`0.11.1`, `0.11.2`)

Regressão: `b45f4e7` ("simplifica adapter — remove grupos, midia, avatares e reply") tirou o
`quoted` do envio; grupos, mídia e avatares voltaram depois, a citação não. O painel continuava
mostrando o bloco citado (vínculo gravado localmente), então a falha só aparecia no celular do
contato. Versão `0.11.0` → `0.11.1` em `api/` e `app/`.

- **`api/.../engines/baileys/buildBaileysQuotedMessage.ts`** — novo, puro: monta a key e o conteúdo mínimo da citada (nunca vazio — `proto` descarta campo vazio e a lib quebra, lição de `dea6c36`). Não cita quando a referência é de outra conversa (viraria "citação de outro chat") nem em grupo sem autor conhecido (o Baileys atribuiria a citação ao próprio grupo). Teste inclui contrato com o `generateWAMessage` real da lib
- **`api/.../engines/baileys/BaileysMessagingEngineAdapter.ts`** — `sendTextMessage` passa `{ quoted }`; a citação nunca derruba o envio (sem citação possível, sai sem ela e loga o motivo)
- **`api/.../messaging/domain/contracts/IMessagingEngine.ts`** — `QuotedMessageRef.participant` (opcional)
- **`api/.../chat/application/use-cases/resolveConversationTarget.ts`** — referência em grupo leva o autor (`fromParticipant`) quando a citada não é nossa; a reação monta o próprio alvo e não muda
- **`api/.../chat/application/use-cases/SendMessageUseCase.ts`** — vínculo só com a citada encontrada **nesta** conversa (antes, id não encontrado ia para o `create`, que resolve também por `externalMessageId` em todo o tenant e podia ligar a resposta a outro chat); citada apagada não vai ao WhatsApp (a linha guarda o id da revogação e nenhum conteúdo — o contato veria citação em branco), mas o vínculo no painel continua. Primeiro teste do use case (`SendMessageUseCase.test.ts`), cobrindo citação e o comportamento de envio mantido
- **`app/src/features/chat/components/MessageBubble.tsx`** — mensagem apagada não oferece "Responder" (botão e menu), como no WhatsApp; primeiro teste do componente (`MessageBubble.test.tsx`)

`0.11.2` — após o primeiro teste em produção (citação de mensagem nossa em grupo não aparecia
no outro aparelho; foco não ia ao campo):

- **`api/.../engines/baileys/BaileysMessagingEngineAdapter.ts`**, **`buildBaileysQuotedMessage.ts`** — em grupo LID (padrão do Baileys), a citação passa a levar o **LID** do autor, como os clientes oficiais: o da sessão para mensagem nossa (o Baileys usaria o número — `TODO: Add support for LIDs` em `Utils/messages.js`) e o do participante via `lidMapping`. Grupo `pn`, LID não resolvido ou consulta lenta (> 3 s) seguem pelo número. Log `Reply quote attached` com autor e tipo citado, para diagnóstico
- **`api/.../messaging/domain/contracts/IMessagingEngine.ts`**, **`resolveConversationTarget.ts`** — referência citada leva `mimeType`, `fileName` e `durationSeconds`: o preview da citação de mídia sai com tipo, nome do documento e duração, em vez de vazio
- **`app/src/features/chat/components/MessageComposer.tsx`** — escolher "Responder" leva o foco ao campo de texto (no quadro seguinte, para não perder para o `Menu`, que devolve o foco ao botão ao fechar); primeiro teste do componente (`MessageComposer.test.tsx`)

### Changed

#### Chat — Anexos e mensagem de voz (`0.12.0`)

- **`shared/storage/mediaFileExtension.ts`** (era `mimeTypeToExt` no adapter) — regra única de nome para download e envio; mídia **recebida** de Office, `video/quicktime`, `text/plain` e `application/octet-stream` passa a gravar extensão curta (`docx`, `mov`, `txt`, `bin`…) em vez do subtipo cru. Arquivos antigos não mudam
- **`chat/domain/services/buildMessagePreview.ts`**, **`IngestIncomingMessageUseCase.ts`** — prévia da última mensagem extraída para o domínio (mesma saída), reusada no envio
- **`IMessagingEngine.ts`** — `MediaType` e o `SendMediaMessageInput` antigos (sem chamador) dão lugar ao contrato por arquivo

### Added

#### Chat — Reações em mensagens

Reagir, trocar e remover reação pelo painel (barra rápida + seletor completo) e receber as do
WhatsApp em tempo real, individual e grupo. Doc: `docs/chat-reacoes-mensagens.md`.

Migration **`20260924120000_add_chat_message_reactions`** (aditiva): tabela `chat_message_reactions`
(unique `messageId+reactorKey`, índice `tenantId+messageId`) e índice `tenantId+externalMessageId`
em `chat_messages`. Env novas (opcionais): `REACTION_ECHO_TTL_MS` (120000),
`REACTION_MAX_PER_MINUTE` (30), `REACTION_MIN_INTERVAL_MS` (700). Dependência nova no app:
`emoji-picker-react` `4.22.2` (versão fixa).

##### api/

- **`api/prisma/schema.prisma`** — model `ChatMessageReaction` (uma linha por mensagem × autor; `emoji` nulo = tombstone de remoção) e back-relations em `ChatMessage`/`Tenant`
- **`api/src/modules/chat/domain/entities/ChatMessageReaction.ts`**, **`.../domain/contracts/IChatMessageReactionRepository.ts`** — entidade pura e contrato com porta única de escrita `apply` (last-write-wins), sem `upsert`/`remove` separados
- **`.../domain/services/decideReactionWrite.ts`** — regra pura: carimbo menor é ignorado, igual conta como ≥, remoção sem estado grava tombstone sem `changed`. Devolve `{ applied, changed }`
- **`.../domain/services/aggregateReactions.ts`** — um cálculo só para `PUT`, `GET` e WS: agrupa por emoji, ordena, resolve nome, corta em 10 autores, marca `isMe`; `revision` = maior `updatedAt` incluindo tombstones (remoção precisa avançar a revisão)
- **`.../infrastructure/repositories/PrismaChatMessageReactionRepository.ts`** + **`.../mappers/PrismaChatMessageReactionMapper.ts`** — `apply` em transação curta com `pg_advisory_xact_lock` por (mensagem, autor); linha de outro tenant → 404; erros transitórios do Prisma → 503; busca em lote numa query só
- **`.../application/use-cases/SetMessageReactionUseCase.ts`** — reação pelo painel: valida emoji por forma (≤ 64 bytes, não só ASCII, sem whitespace/`\p{Cc}`), exige sessão e `externalMessageId`, aplica limite, envia **antes** de gravar (nunca grava sem envio) e publica só se `changed`
- **`.../application/contracts/IReactionSendThrottle.ts`**, **`.../infrastructure/throttle/InMemoryReactionSendThrottle.ts`** — limite por mensagem (700 ms) e por sessão (30/min, janela deslizante), reserva síncrona e `release` quando a engine falha. Reação em volume fora do padrão humano arrisca o número
- **`.../application/contracts/IReactionUpdatePublisher.ts`** — porta de publicação WS, para o use case não depender do publisher concreto
- **`.../application/use-cases/IngestMessageReactionUseCase.ts`** — ingestão da reação recebida; não toca na conversa (sem mexer em `lastMessageAt`, não lidas ou arquivamento); `fromMe` sem eco usa o relógio do servidor
- **`.../infrastructure/listeners/ChatMessageReactionListener.ts`**, **`api/src/app/server.ts`** — consome `MESSAGE_REACTION_UPDATED` e publica `chat.message.reaction.updated` só quando a ingestão devolve resultado
- **`.../application/use-cases/ListMessagesUseCase.ts`** — `reactions` e `reactionsRevision` em cada mensagem, com uma busca de reações e uma de contatos por página
- **`.../presentation/routes/chat.routes.ts`**, **`.../schemas/chat.schema.ts`**, **`.../presenters/ChatPresenter.ts`** — `PUT /chat/messages/:messageId/reaction` (`emoji` obrigatório, `null` remove); throttle em instância única do módulo
- **`.../infrastructure/ws/ChatWebSocketPublisher.ts`** — evento `chat.message.reaction.updated` com o agregado completo
- **`api/src/modules/messaging/domain/contracts/IMessagingEngine.ts`** — `sendReaction` e `ReactionTargetRef`, sem tipo do Baileys
- **`api/src/shared/events/InternalMessagingEvent.ts`** — `MESSAGE_REACTION_UPDATED`, com `reactorKey` crua (`self`/`lid:`/`pn:`) e `isEcho`
- **`.../engines/baileys/BaileysMessagingEngineAdapter.ts`** — `sendReaction` (id pré-gerado, `senderTimestampMs` do servidor) e handler `messages.reaction`
- **`.../engines/baileys/normalizeReactionEvent.ts`** — tradução pura do evento: alvo em `item.key`, autor em `item.reaction.key` (a lib inverte a intuição)
- **`.../engines/baileys/ReactionEchoRegistry.ts`** — ids das reações enviadas, com TTL e teto derivado do limite, para reconhecer o eco e não publicar duas vezes
- **`.../engines/baileys/BaileysErrorTranslator.ts`**, **`api/src/shared/errors/internal/ResourceErrors.ts`** — tradução do erro de envio de reação e `TooManyRequestsError` (429)
- **`api/src/shared/config/env.ts`** — as três env de reação e o teto derivado `REACTION_ECHO_MAX_PER_SESSION`

##### app/

- **`app/src/components/EmojiPicker.tsx`** — `emoji-picker-react` lazy, tema do MUI, emoji nativo (sem CDN), dados em pt e fallback silencioso se o chunk falhar
- **`app/src/features/chat/components/messages/ReactionBar.tsx`** — barra rápida (👍 ❤️ 😂 😮 😢 🙏) + `+`; toggle, setas e `Esc`
- **`app/src/features/chat/components/messages/MessageReactions.tsx`** — chips por emoji com contagem, `aria-pressed` e tooltip de autores ("Você", "Participante")
- **`app/src/features/chat/components/MessageBubble.tsx`**, **`MessageList.tsx`**, **`ChatWindow.tsx`** — botão de reagir no hover/foco e item no menu; oculto em mensagem apagada ou sem `externalMessageId`
- **`app/src/features/chat/reactionsState.ts`** — redutores puros: estado `server` + `pending`, aceita agregado só com `revision` ≥ atual, `selectReactionToSend`
- **`app/src/features/chat/reactionDispatcher.ts`**, **`useReactionDispatcher.ts`** — envio agrupado fora do React (400 ms parado e ≥ 1000 ms desde o último envio; só o último gesto sai); `reset()` no logout e troca de tenant (**`AuthContext.tsx`**, **`TenantContext.tsx`**)
- **`app/src/pages/ChatPage.tsx`** — estado otimista, erro não bloqueante e handler do WS
- **`app/src/features/chat/strings.ts`**, **`types.ts`**, **`app/src/types/chat.api.types.ts`**, **`app/src/services/chat.service.ts`**, **`app/src/hooks/useChatWebSocket.ts`** — textos centralizados, tipos, `setMessageReaction` e evento WS tipado

### Fixed

- **`api/.../presentation/presenters/ChatPresenter.ts`** — o presenter escolhe campo a campo e descartava `reactions`/`reactionsRevision` da listagem e nunca enviava o `externalMessageId` que o painel já declarava no DTO
- **`api/.../listeners/ChatIncomingMessageListener.ts`**, **`.../ws/ChatWebSocketPublisher.ts`** — `chat.message.created` passa a levar `externalMessageId`; sem ele a mensagem recém-chegada não oferecia reagir até recarregar a conversa
- **`api/.../aggregateReactions.ts`**, **`app/src/features/chat/reactionsState.ts`**, **`MessageReactions.tsx`** — a própria reação era identificada por nome e telefone nulos, formato idêntico ao de participante `@lid`: o otimista podia remover o participante no lugar do operador. Cada autor ganha `isMe` (aditivo)

### Changed

- **`api/.../use-cases/SendMessageUseCase.ts`**, **`resolveConversationTarget.ts`** — resolução de destino e da referência externa extraída para função pura com teste de caracterização, reusada pela reação. Refactor sem mudança de comportamento
- **`app/src/services/apiClient.ts`** — erro rejeitado leva `status` e `code` da API (distingue 429 de 409 de sessão); mensagem inalterada
- **`app/src/features/chat/components/MessageBubble.tsx`** — ações de hover (inclusive Responder) também aparecem com foco de teclado

### Added

#### Chat — Estado de conversa sincronizado entre dispositivos e abas

- **`api/src/modules/messaging/infrastructure/engines/baileys/normalizeChatState.ts`** — traduz num único lugar a semântica numérica do Baileys: `unreadCount` 0 é conversa lida, negativo é marcação manual de não lida, positivo é **incremento** e por isso é descartado (o contador do painel vem da ingestão de mensagens; copiar o valor duplicaria a contagem). `pinned` chega como timestamp e `muteEndTime` como epoch, ambos podendo vir como `Long` do protobuf
- **`api/src/shared/events/InternalMessagingEvent.ts`** — `CHAT_ARCHIVE_UPDATED` dá lugar a `CHAT_STATE_UPDATED`, que carrega estado parcial (`read`, `manuallyUnread`, `archived`, `pinned`, `mutedUntil`). Campo ausente significa "o WhatsApp não falou disso", nunca `false` — sem isso, um evento de fixação apagaria o arquivamento persistido
- **`api/.../repositories/PrismaChatConversationRepository.ts`** — `setArchivedByChat` dá lugar a `applyRemoteState`, que lê o estado atual, calcula o diff e grava por compare-and-set. Diff vazio não grava nem publica: é o que impede o eco das ações do próprio painel (que já espelha para o WhatsApp via `chatModify`) de virar gravação e frame de WebSocket. Corrida perdida também não republica, para não emitir valor obsoleto
- **`api/.../listeners/ChatConversationStateListener.ts`** — substitui `ChatArchiveListener` e publica `chat.state.updated` só quando algo mudou. Não chama a engine em nenhum caminho: reagir a evento recebido com chamada de saída fecharia o laço painel ↔ WhatsApp
- **`api/.../ws/ChatWebSocketPublisher.ts`** — evento `chat.state.updated` substitui `chat.archive.updated`, que era publicado sem nenhum consumidor no painel e identificava a conversa por `chatId` em vez de `conversationId`
- **`api/.../routes/chat.routes.ts`** — `PATCH /conversations/:id/state` passa a publicar o estado resultante; antes, arquivar numa aba não chegava às demais nem aos outros operadores do tenant
- **`app/src/hooks/shouldResync.ts`** — decide quando recarregar a lista após o painel ficar sem receber eventos. Janela de 5 s para reconexão (houve perda real de frames) e de 60 s para retomada de aba (alt-tab curto não perde nada; janela curta ali seria polling com outro nome), com 30 s de intervalo mínimo entre dois resyncs
- **`app/src/hooks/useChatWebSocket.ts`** — avisa por `onResync` na reconexão e na volta da aba; o WebSocket não reenvia o que se perdeu durante a queda. Nenhum timer periódico é criado
- **`app/src/pages/ChatPage.tsx`** — trata `chat.state.updated` com merge parcial; arquivamento remoto remove a conversa da visão carregada e ajusta o contador de arquivadas, porque o filtro é do servidor e não da renderização
- **`app/src/features/chat/utils.ts`** — `isUnread` e `countUnread` passam a considerar a marcação manual (conversa marcada vale 1 no total, como no WhatsApp Web), e `byPinnedThenRecent` extrai a ordenação que estava embutida no `ChatPage`
- **`api/.../initialStateFromRemote.ts`**, **`IngestHistorySyncUseCase.ts`**, **`PrismaChatConversationRepository.ts`** — conversa criada pelo history sync nasce com o retrato do aparelho: não lidas, arquivamento, fixação e silenciamento. Os dois caminhos de sincronização rodam fora de ordem — o estado é emitido assim que o lote chega, as mensagens são ingeridas em background — então, para a conversa que ainda não existe, o espelhamento não tem o que atualizar e o estado se perderia. Ela nasceria lida, desarquivada e sem fixação, e nada a corrigiria depois. Vale só na criação, que acontece uma vez e por isso não sofre do problema de lote atrasado
- **`api/.../BaileysMessagingEngineAdapter.ts`** — chat entregue por LID tem o telefone real resolvido via `pnJid` ao montar o retrato, mesma chave que o mapeamento de mensagens usa; sem isso a conversa nascia sem estado em silêncio. Chat LID sem `pnJid` é contado num log debug, em vez de sumir sem rastro
- **`api/src/modules/chat/domain/services/diffRemoteState.ts`** — a regra que decide o que muda ao espelhar estado remoto sai do repositório para o domínio, onde é testável sem banco. O total vindo do history sync só é adotado quando **reduz** o contador: os lotes chegam sem ordem garantida, e um retrato atrasado faria o badge ressuscitar numa conversa recém-lida — inclusive na que está aberta na tela. Para cima quem manda é a ingestão, que reage a cada mensagem e não depende de sincronização
- **`api/.../normalizeChatState.ts`**, **`BaileysMessagingEngineAdapter.ts`** — o contador do `messaging-history.set` passa a ser adotado como **total** do aparelho. É a única fonte absoluta: na sincronização inicial de app-state, conversa já lida chega com `unreadCount: null` (a lib trata "lida" como padrão — `chat-utils.js:707`), então sem essa reconciliação o acumulado anterior à conexão nunca seria corrigido. Em `chats.update` o positivo continua descartado, porque ali é incremento
- **`api/src/test/setup.ts`** — env sintético para os testes da API: `shared/config/env` valida no import e derrubava qualquer teste que alcançasse um módulo com log

### Fixed

- **`app/src/pages/ChatPage.tsx`** — mensagem que chega na conversa aberta não gera mais badge, e a confirmação de leitura é agrupada em uma chamada por 1,5 s: antes, uma rajada de cinco mensagens virava cinco chamadas de saída ao WhatsApp
- **`app/src/pages/ChatPage.tsx`**, **`ConversationListItem.tsx`**, **`ConversationSidebar.tsx`** — marcação manual de não lida deixa de ser simulada com `Math.max(1, unreadCount)` e passa a usar a flag real; a conversa exibe ponto sem número, em vez de um "1" inventado
- **`api/.../MarkConversationAsReadUseCase.ts`**, **`PrismaChatConversationRepository.ts`** — abrir a conversa limpa `manuallyUnread` junto do contador, no banco e nas demais abas; antes a conversa seguia destacada depois de lida

### Changed

- **Contrato de evento interno**: `CHAT_ARCHIVE_UPDATED` deixa de existir. Emissor (adapter Baileys) e consumidor (listener do chat) foram atualizados no mesmo commit
- **Contrato WebSocket**: `chat.archive.updated` removido (sem consumidor); `chat.unread.updated` ganha `manuallyUnread` opcional, aditivo

Sem migration Prisma: `archived`, `pinned`, `mutedUntil` e `manuallyUnread` já existiam em `chat_conversations`.

### Added

#### Testes — Vitest em `api/` e `app/`

- **`api/vitest.config.mts`**, **`app/vite.config.ts`** — o projeto passa a ter runner de testes; antes o único gate automatizado era `tsc --noEmit`, que não pega regra de negócio errada. Escopo deliberado: lógica pura, use cases com dependências injetadas e componentes visuais. Repositórios Prisma, rotas Fastify e páginas com estado grande seguem validados por smoke manual — sem banco de teste, um teste de repositório custa mais do que entrega
- **`app/vite.config.ts`** — a configuração do Vitest do painel fica dentro da config do Vite, não em arquivo separado, para herdar `define`, `resolve.alias` e plugins. Em arquivo separado, os testes rodavam sem `__APP_VERSION__` (qualquer componente que exiba a versão quebraria por `ReferenceError`) e resolviam módulos por um alias paralelo, que silenciosamente divergiria do app. **`app/src/test/appVersion.test.ts`** trava essa regressão
- **`.github/workflows/ci.yml`** — CI rodando `typecheck` e `test` em `api/` e `app/` a cada push e PR para `develop` e `main`; sem isso os gates do AGENTS.md §36 dependiam de alguém lembrar de executá-los
- **`app/package.json`** — `vite` sobe para `^6.4.0`, que é o mínimo exigido pelo Vitest 5; o intervalo anterior (`^6.2.1`) permitia resolver uma versão incompatível com o runner
- **`api/tsconfig.build.json`** — exclui `src/**/*.test.ts` do build, para que nenhum teste vá para `dist/`
- **`app/src/test/setup.ts`**, **`app/src/test/renderWithTheme.tsx`** — setup do Testing Library com limpeza entre testes e helper que renderiza no `ThemeProvider` com o modo (claro/escuro) como parâmetro, já que toda tela precisa funcionar nos dois
- **`api/src/shared/utils/passwordPolicy.test.ts`**, **`app/src/features/chat/utils.test.ts`**, **`app/src/features/chat/components/EmptyConversationState.test.tsx`** — primeiros testes, cobrindo código já existente: política de senha, formatação de telefone/preview de mensagem e render de componente nos dois temas
- **`package.json` (api e app)** — scripts `test` (`vitest run`) e `test:watch`
- **`.specs/codebase/TESTING.md`** — matriz de cobertura por camada, convenções (testes co-locados, imports explícitos do Vitest, consultas por texto/role) e dívidas conhecidas

### Added

#### Interface — Barreiras de cópia e inspeção

- **`app/src/security/uiGuards.ts`**, **`useUiGuards.ts`**, **`AppLayout.tsx`** — módulo global, sem dependência de framework, aplicado uma vez na área autenticada: bloqueia cópia e recorte fora de campos de entrada, o menu de contexto e os atalhos de DevTools e código-fonte no Windows/Linux (`F12`, `Ctrl+Shift+I/J/C`, `Ctrl+U`) e no macOS (`Cmd+Alt+I/J/C`, `Cmd+U`). Campos de entrada seguem funcionando, para não atrapalhar digitação e gerenciadores de senha. **Isso é atrito, não segurança**: as DevTools abrem pelo menu do navegador e o conteúdo aparece na aba de rede — o que não pode vazar não deve chegar ao cliente, que é a razão da paginação por cursor acima
- **`uiGuards.ts`** — o estilo global é marcado com `data-app`, senão o `DomGuardian` o remove como injeção de extensão; e a configuração é resolvida campo a campo, porque espalhar as opções sobrescrevia os padrões com `undefined` e desligava todas as barreiras silenciosamente

#### Chat — Membros paginados, ações do painel e navegação por teclado

- **`OpaqueCursor.ts`**, **`ListGroupParticipantsUseCase.ts`**, **`chat.routes.ts`**, **`chat.schema.ts`** — a rota de participantes deixa de aceitar `limit`/`offset`: o tamanho da página é do servidor e a posição vem num cursor opaco assinado por HMAC, amarrado ao recurso e com validade de 30 minutos. Com `limit` vindo do front, bastava alterar a requisição para puxar a lista inteira — que é dado pessoal de centenas de pessoas. A resposta traz `{ participants, total, nextCursor }`, e um cursor inválido ou expirado é tratado como início da lista
- **`GroupMembersDialog.tsx`**, **`ConversationDetailsPanel.tsx`** — o painel exibe 10 membros e um "Ver todos"; o modal carrega de 10 em 10 sob demanda, com busca, e limpa a lista ao fechar. O botão "Carregar mais" saiu: a próxima página é pedida por `IntersectionObserver` numa sentinela no fim da lista, exigindo rolagem real do usuário e dificultando a coleta automatizada
- **`ConversationDetailsPanel.tsx`** — ações na ordem do WhatsApp Web: Favoritos e Adicionar à lista funcionando; exportar, limpar e sair do grupo visíveis e desabilitadas, com aviso de "em breve"
- **`ChatPage.tsx`** — `Esc` fecha em cascata: busca, depois painel de contexto, depois conversa; diálogos e menus abertos tratam o próprio `Esc`
- **`ChatPage.tsx`** — arquivar e fixar passam a atualizar a lista localmente (remoção da visão atual e reordenação), sem recarregá-la inteira; o recarregamento fica reservado para o caso de falha da chamada
- **`VideoMessage.tsx`** — `preload="metadata"` e clique único para reproduzir; sem os metadados o primeiro clique era gasto carregando

#### Chat — Ações da conversa

- **`schema.prisma`**, **migration `add_conversation_state_flags`** — colunas `pinned`, `mutedUntil`, `favorite` e `manuallyUnread`, mais o índice `(tenantId, pinned)`; as listas reaproveitam o campo `tags`
- **`IMessagingEngine.ts`**, **`BaileysMessagingEngineAdapter.ts`** — `updateChatState` traduz para `chatModify`. `archive` e `markRead` exigem a última mensagem da conversa, que o protocolo usa para localizar o ponto do histórico
- **`UpdateConversationStateUseCase.ts`**, **`chat.routes.ts`** — `PATCH /chat/conversations/:id/state`. A mudança local é persistida antes da sincronização e não é desfeita quando ela falha; o retorno informa em `syncedToWhatsApp` se chegou ao aparelho. Arquivar, fixar, silenciar e marcar como não lida são espelhados no WhatsApp; favoritos e listas ficam no painel, porque a biblioteca não expõe equivalentes
- **`ConversationActionsMenu.tsx`** — os submenus passam de `Menu` para `Popper` com `placement="right-start"` e `flip`: como `Menu` ficavam sobre o próprio item, disparando `mouseleave`/`mouseenter` em ciclo e piscando. Sem espaço à direita abrem à esquerda, e a abertura por hover fica restrita a dispositivos com ponteiro fino
- **`ConversationActionsMenu.tsx`** — os submenus de listas e de silenciar abrem ao passar o mouse, e não só por clique; o menu principal permanece visível ao lado. Sem backdrop, que capturaria o ponteiro, e com atraso curto no fechamento, para o submenu não sumir enquanto o ponteiro atravessa o vão
- **`ConversationActionsMenu.tsx`**, **`ConversationListItem.tsx`**, **`ConversationSidebar.tsx`**, **`ChatPage.tsx`** — chevron no item da lista abre o menu com as seis ações na ordem do WhatsApp Web; o card exibe os indicadores de fixada, silenciada e favorita. Fixadas passam a vir no topo da listagem

#### Chat — Sugestão de contatos ao iniciar conversa

- **`SuggestContactsUseCase.ts`**, **`chat.routes.ts`**, **`IMessagingEngine.ts`** — `GET /chat/contacts/suggest` combina os contatos conhecidos do tenant (nome ou telefone parcial) com a verificação no WhatsApp via `onWhatsApp` quando o texto já é um telefone completo desconhecido, trazendo a foto quando disponível. `checkNumberExists` devolve `null` com a sessão fora do ar, caso em que não se pode afirmar que o número não existe
- **`NewConversationDialog.tsx`** — lista as sugestões enquanto o usuário digita; escolher uma preenche número e, para contato conhecido, o nome

#### Chat — Nova conversa, arquivadas e painel no mobile

- **`NewConversationDialog.tsx`**, **`ConversationSidebar.tsx`**, **`ChatPage.tsx`** — o botão "Nova" era decorativo; abre um diálogo com número, nome opcional e escolha da sessão quando há mais de uma conectada. O número é normalizado para dígitos. O diálogo capturava a lista de sessões antes dela carregar, deixando o botão de confirmar sempre desabilitado — corrigido, com a lista memoizada na página
- **`BaileysMessagingEngineAdapter.ts`** — o estado de arquivamento passa a ser lido também do `messaging-history.set`, único momento em que chega para sessões já pareadas (o `chats.upsert` ocorre apenas na sincronização inicial). Sem isso a seção "Arquivadas" nunca aparecia, porque nenhuma conversa era marcada
- **`ConversationSidebar.tsx`** — a linha "Arquivadas" esticava verticalmente e empurrava a lista para baixo: `ListItemButton` nasce com `flex-grow: 1`, pensado para viver dentro de um `ListItem` em linha, e na coluna da lista ocupava todo o espaço livre
- **`ConversationDetailsPanel.tsx`** — no mobile o painel ganha botão de voltar e título que identifica o conteúdo ("Dados do grupo" / "Dados do contato"), já que ali ocupa a tela inteira

#### Chat — Abrir conversa com um participante

- **`StartConversationUseCase.ts`**, **`chat.routes.ts`** — `POST /chat/conversations` abre a conversa individual com um contato pela sessão indicada, reaproveitando contato e conversa ativa quando já existirem; responde 201 ao criar e 200 ao reaproveitar
- **`ChatPage.tsx`**, **`chat.service.ts`**, **`MessageBubble.tsx`** — a opção "Conversar com" do menu da mensagem, que só funcionava havendo conversa prévia, passa a criar a conversa quando necessário. A lista é recarregada antes da seleção, já que o carregamento descarta o id que ainda não consta nela. A opção só aparece quando o remetente tem telefone válido, evitando criar contato a partir de um LID gravado por mensagens antigas

#### Chat — Acesso aos dados da conversa

- **`ConversationDetailsPanel.tsx`** — largura do painel de contexto de 280 para 322 px (+15 %) no desktop; no mobile segue como sobreposição de tela cheia

- **`ChatHeader.tsx`** — o ícone de informação sai do cabeçalho e vira item do menu de três pontos, com rótulo que acompanha o estado ("Dados do grupo" / "Dados do contato" / "Fechar dados"). O avatar do cabeçalho passa a ser o atalho direto para o painel, com papel de botão, rótulo, foco visível e acionamento por teclado

#### Chat — Busca dentro da conversa

- **`ListMessagesUseCase.ts`**, **`PrismaChatMessageRepository.ts`**, **`chat.routes.ts`** — `GET /chat/conversations/:id/messages` aceita `search`, com `contains` insensitive sobre o conteúdo, ignorando mensagens apagadas e devolvendo do mais recente para o mais antigo. A leitura normal da conversa segue em ordem cronológica, sem mudança de comportamento
- **`IChatMessageRepository.ts`**, **`PrismaChatMessageRepository.ts`**, **`ListMessagesUseCase.ts`** — `findAround` devolve a janela de mensagens ao redor de uma âncora (duas consultas, anteriores em ordem decrescente e seguintes em crescente), exposta por `around` na rota. Permite saltar da busca para um trecho do histórico que não está em nenhuma página carregada
- **`MessageList.tsx`**, **`ChatPage.tsx`** — clicar num resultado rola a conversa até a mensagem e aplica um destaque breve, que some sozinho; se a mensagem não estiver carregada, a janela ao redor é buscada antes
- **`ConversationSearchPanel.tsx`**, **`ChatHeader.tsx`**, **`ChatPage.tsx`** — a lupa do cabeçalho, que não fazia nada, passa a abrir o painel de busca com resultados datados e o termo destacado. A consulta é feita no servidor, para alcançar o histórico que ainda não foi carregado; a digitação é aguardada antes de consultar e a busca começa com dois caracteres. Busca e contexto dividem a mesma coluna, então abrir um fecha o outro

#### Chat — Conversas arquivadas

- **`schema.prisma`**, **migration `add_conversation_archived`** — nova coluna `archived` em `chat_conversations` e índice `(tenantId, archived)`, que é como a listagem sempre filtra
- **`BaileysMessagingEngineAdapter.ts`** — passa a escutar `chats.upsert` (sincronização inicial) e `chats.update` (mudança em qualquer aparelho), emitindo `CHAT_ARCHIVE_UPDATED`. Por ser estado de conversa, e não histórico de mensagens, não depende de `BAILEYS_SYNC_FULL_HISTORY`
- **`ChatArchiveListener.ts`** — persiste o estado e anuncia por WebSocket; conversa desconhecida é ignorada em silêncio, já que o WhatsApp envia o estado de todos os chats do aparelho
- **`chat.routes.ts`**, **`ListConversationsUseCase.ts`** — `GET /chat/conversations` aceita `archived` e devolve `{ conversations, archivedCount }`, evitando uma segunda chamada só para a contagem. O serviço do painel tolera a resposta antiga em array durante a janela entre os deploys
- **`ConversationSidebar.tsx`**, **`ChatPage.tsx`** — linha "Arquivadas · N" acima da lista e visão de arquivadas com botão de voltar



#### Painel — Layout do chat e conformidade de interface

Verificado no navegador em 1440×900 e 390×844, com medições do DOM.

- **`AppLayout.tsx`** — o `main` não tinha `minWidth: 0` e não encolhia abaixo da largura intrínseca do conteúdo: a página esticava para 849 px numa viewport de 390 px, com rolagem horizontal no mobile. O `marginTop` também colapsava com a margem negativa usada pelas páginas para anular o padding do wrapper, jogando o conteúdo para trás da AppBar fixa e escondendo o cabeçalho da conversa — trocado por `paddingTop`
- **`ChatPage.tsx`** — o padding do wrapper era anulado só nas laterais e no rodapé, deixando faixa vazia acima da lista; a altura passa a descontar apenas a barra superior real (56 px no mobile, 52 px no desktop). O painel de contexto passa a iniciar fechado no mobile, onde é sobreposição de tela cheia
- **`MessageBubble.tsx`** — bolha ocupa 85 % da largura no mobile e o número do participante aparece só a partir de `sm`
- **`index.html`**, **`MessageComposer.tsx`**, **`ChatHeader.tsx`** — `theme-color` por esquema de cor, `viewport-fit=cover`, `color-scheme: light dark`, `touch-action: manipulation`, respeito a `prefers-reduced-motion`, área segura no campo de mensagem e `aria-label` nos botões de ícone (eram 13 com apenas 1 rotulado)

#### Chat — Layout responsivo e navegação mobile

- **`ConversationSidebar.tsx`** — a coluna de conversas tinha largura fixa de 320 px e não acompanhava o espaço disponível; passa a ser fluida (tela cheia no mobile, 300/340/380 px conforme o breakpoint)
- **`ChatPage.tsx`**, **`ChatWindow.tsx`**, **`ChatHeader.tsx`** — no mobile, lista e conversa passam a ser telas separadas, como num app de mensagens: selecionar uma conversa substitui a lista pela janela de mensagens e o cabeçalho ganha botão de voltar. O painel de contexto, terceira coluna no desktop, vira sobreposição de tela cheia

#### Sessões/Chat — Avatar ausente e leitura dos cards

- **`app.ts`** — o schema de resposta `SessionItem` não declarava `avatarUrl`, e o serializer do Fastify remove silenciosamente propriedades ausentes do schema: a foto do número conectado nunca chegava ao painel, mesmo com o presenter devolvendo o campo
- **`ConversationListItem.tsx`** — o card passa a exibir nome (ou o telefone formatado, quando o contato não tem nome salvo) e a prévia da última mensagem logo abaixo, com o badge de não lidas ao lado, como no WhatsApp Web; a linha dedicada ao telefone sai
- **`MessageBubble.tsx`** — o canto agudo do balão vai para o topo, do lado de quem fala (a mesma aresta do avatar), e ganha um bico triangular saindo para fora

#### Painel — Versão no menu e navegação

- **`AppLayout.tsx`**, **`vite.config.ts`**, **`vite-env.d.ts`** — a versão do painel passa a aparecer discretamente no rodapé do menu, também no modo compacto; o número é lido do `package.json` em tempo de build e injetado como `__APP_VERSION__`
- **`AppLayout.tsx`** — item ativo ganha indicador lateral (o `selected` do MUI não era evidente no tema escuro), alvo de toque de 44 px no mobile, AppBar mobile mostrando a seção atual em vez do nome do produto e drawer com `keepMounted`
- **`MessageBubble.tsx`** — o balão passa a ser alinhado ao topo, com o avatar do remetente na linha do nome, como no WhatsApp Web

#### Chat — Avatar do remetente nas bolhas de grupo

- **`ChatPage.tsx`**, **`ChatWindow.tsx`**, **`MessageList.tsx`**, **`MessageBubble.tsx`**, **`ConversationDetailsPanel.tsx`** — a bolha só exibia foto quando o remetente tinha contato salvo com avatar (apenas 7 de 1503 contatos têm, porque o sync cobre só quem tem conversa individual). Os participantes passam a ser carregados uma vez pelo `ChatPage` e alimentam tanto o painel quanto um mapa telefone → avatar usado nas bolhas; o painel deixa de fazer requisição própria
- **`DashboardPage.tsx`** — o card de sessão passa a mostrar avatar com o ponto de status sobreposto, nome e número centrados na linha média e o status em chip

#### Sessões — Foto do número conectado

- **`ListSessionsUseCase.ts`**, **`SessionPresenter.ts`**, **`SessionCard.tsx`** — o card exibia sempre a inicial do nome da sessão; passa a mostrar a foto de perfil do número conectado, com a inicial como fallback. Só sessões `CONNECTED` são consultadas e o resultado usa o cache de 6 h do adapter, para a listagem não rebaixar a imagem a cada chamada
- **`ConversationListItem.tsx`**, **`ChatHeader.tsx`**, **`ConversationDetailsPanel.tsx`** — nome e número passam a formar um bloco centrado na linha média do avatar, com espaçamento uniforme entre as linhas

#### Chat — Avatares de contatos, grupos e remetentes

- **`IMessagingEngine.ts`**, **`BaileysMessagingEngineAdapter.ts`** — nova capacidade `fetchProfilePicture`, que baixa a foto e a armazena: a URL do WhatsApp expira em horas, então persisti-la deixaria avatares quebrados; guardamos a imagem e devolvemos uma URL estável
- **`SyncChatAvatarsUseCase.ts`**, **`chat.routes.ts`** — `POST /chat/avatars/sync` varre as conversas sem avatar e emite `CONTACT_AVATAR_UPDATED`/`GROUP_AVATAR_UPDATED`, eventos que os listeners já consumiam mas que **nenhum ponto do sistema emitia** — daí `chat_contacts.avatarUrl` estar nulo em 1503 de 1503 contatos. Trabalha em lotes e devolve quantas faltam
- **`ChatGroupAvatarListener.ts`**, **`ChatWebSocketPublisher.ts`** — passa a publicar `chat.group.avatar.updated` com `groupJid`; casava por `contact.phone`, hoje vazio em grupos de propósito, e a atualização nunca chegaria ao painel
- **`ListMessagesUseCase.ts`**, **`MessageBubble.tsx`** — mensagens de grupo trazem `fromParticipantAvatarUrl`, resolvido em consulta única por página, e a bolha exibe o avatar do remetente ao lado da mensagem, como no WhatsApp Web
- **`ChatPage.tsx`**, **`chat.service.ts`** — o painel dispara o sync ao abrir e acompanha a fila até zerar
- **`chat.api.types.ts`**, **`ChatPage.tsx`**, **`chat.service.ts`** — avatares são persistidos como caminho relativo (`/api/storage/media/...`) e eram usados direto no `src`: em produção o painel é servido por `waioprime.com` e a API por `api.waioprime.com`, então o navegador buscava a imagem no domínio do site estático e recebia 404 (o mesmo arquivo responde 200 na API). O helper `resolveMediaUrl`, que só cobria `mediaUrl` de mensagens, passa a cobrir o avatar do contato, o do remetente nas bolhas, os participantes e os avatares vindos por WebSocket

- **`BaileysMessagingEngineAdapter.ts`**, **`ListGroupParticipantsUseCase.ts`**, **`ConversationDetailsPanel.tsx`** — num grupo de 172 membros só 50 exibiam foto: o limite de 60 consultas deixava 112 sem tentar, e 10 das tentadas falhavam por privacidade do perfil. O limite sobe para 200, as consultas passam a ser feitas em lotes de 8 (172 simultâneas causam timeout no WhatsApp) e um cache por JID com validade de 6 h evita repetir a busca a cada abertura, inclusive para resultados negativos. Participante identificado só pelo número deixa de exibir a inicial "5" e passa a usar o ícone de pessoa

#### Chat — Participantes do grupo

- **`IMessagingEngine.ts`**, **`BaileysMessagingEngineAdapter.ts`** — nova capacidade `getGroupParticipants`, com o Baileys isolado no adapter. Participantes com privacidade de número chegam como `@lid` e o telefone real, quando disponível, vem em `phoneNumber`; sem telefone o campo fica nulo, para nunca exibir identificador interno como número
- **`ListGroupParticipantsUseCase.ts`** — monta a lista enriquecida com os contatos já conhecidos do tenant (nome salvo e avatar), em consulta única por lote
- **`chat.routes.ts`** — `GET /chat/conversations/:id/participants` devolve os participantes e o total
- **`ConversationDetailsPanel.tsx`**, **`chat.service.ts`**, **`chat.api.types.ts`** — a seção Participantes deixa de exibir texto fixo e passa a listar os membros com avatar, nome, telefone e marcação de admin, com o total no título

### Changed

- **`ConversationDetailsPanel.tsx`** — recursos exclusivos de grupo (participantes, "Ver todos", download automático de mídia e "Sair do grupo") não são mais renderizados em conversa de contato, onde apareciam vazios. Regra registrada em `AGENTS.md` e em `docs/sessoes-e-chat-diagnostico.md`
- **`@whiskeysockets/baileys`** — atualizado de `7.0.0-rc.9` (21/11/2025) para `7.0.0-rc14` (29/07/2026). Traz o rc10 (correções de estabilidade em reenvio de mensagens, upload de mídia, Mutex, vazamento de memória e sincronia de app state) e o rc13 (parsing de `protocolMessage` com `fromMe` incorretamente `false`). Pontos de contato verificados: `key.participantAlt`/`remoteJidAlt`, entrega offline como `append`, `lidMapping.getPNForLID` (agora tipado), `profilePictureUrl`, `Contact.phoneNumber` e os valores de `DisconnectReason` seguem inalterados
- **`BaileysMessagingEngineAdapter.ts`** — remove `printQRInTerminal`, deprecado na rc14; o QR já vinha do evento `connection.update` e é publicado via `SESSION_QR_UPDATED`
- **`docs/sessoes-e-chat-diagnostico.md`** — novo documento com os doze problemas investigados em 06–07/09/2026, causas reais, soluções, cuidados não óbvios ao mexer e armadilhas de diagnóstico
- **`ListConversationsUseCase.ts`**, **`IChatContactRepository.ts`**, **`PrismaChatContactRepository.ts`** — a listagem buscava o contato de cada conversa individual com um `findById` dentro do laço, em série: 23 consultas para 51 conversas (19 individuais, 3 sessões) onde bastavam 3, cada uma pagando a latência até o Postgres (~125 ms de servidor contra ~33 ms da rota de mensagens). Os contatos passam a ser carregados em lote e resolvidos por `Map`; acrescenta `findByIds` e `findByPhones` ao repositório. Resposta HTTP inalterada

### Fixed

#### Chat — Mensagens novas não apareciam no painel

- **`PrismaChatMessageRepository.ts`** — a listagem paginava com `orderBy sentAt asc` + `take limit`, devolvendo as mensagens mais **antigas**. Em conversas maiores que a página (ex.: 78 mensagens com `PAGE_SIZE` 40) as recentes nunca chegavam ao painel: o card da lista mostrava a última mensagem, vinda de `lastMessagePreview`, mas a janela da conversa parava meses atrás. A janela passa a ser sempre as `limit` mais recentes, respeitando o cursor `before`; `orderDir` controla apenas a ordem do resultado, preservando o `desc` usado por `MarkConversationAsReadUseCase`
- **`useChatWebSocket.ts`** — o hook contornava o proxy do Vite montando a URL do WS com `window.location.hostname` + `VITE_API_PORT`. Como `pnpm dev` roda `--mode dev` e o `.env.dev` define `VITE_API_URL=/api`, o REST passava pelo proxy e funcionava, mas o WebSocket ia para `ws://<host>:3000` e falhava com `ERR_CONNECTION_REFUSED` em backoff infinito — o painel só via mensagens novas ao recarregar a página. Com `VITE_API_URL` relativo o WS passa a usar a origem da página (proxy do Vite em dev, domínio do painel em produção)
- **`ListConversationsUseCase.ts`**, **`GetConversationByIdUseCase.ts`** — conversas de grupo montam um contato sintético que recebia `phone: conv.groupJid`. O JID de grupo tem formato interno `<criador>-<timestamp>` (ex.: `554799247313-1615683047`) e era exibido onde vai o número do contato. O campo passa a ficar vazio em grupos
- **`ConversationListItem.tsx`**, **`ChatHeader.tsx`**, **`ConversationDetailsPanel.tsx`** — exibem "Grupo" no lugar do telefone quando a conversa é de grupo
- **`BaileysMessagingEngineAdapter.ts`** — participantes de grupo com privacidade de número chegam como `@lid` e o telefone real vem em `key.participantAlt`, campo que `extractParticipantJid` ignorava; `resolveParticipantPhone` ainda devolvia o LID como fallback, gravando o identificador interno em `fromParticipant` e exibindo-o como telefone (ex.: `Adriel · 144285148151969`). Agora `participantAlt` é preferido e, sem resolução possível, o campo fica nulo — a bolha mostra só o nome, como no WhatsApp Web. Mensagens já gravadas mantêm o LID até saneamento dos dados

#### Chat/Sessões — Perda silenciosa de mensagens e status mentiroso

- **`ChatPage.tsx`** — o handler de `chat.message.created` anexava a mensagem sem checar se ela já estava no estado, duplicando a bolha e gerando "two children with the same key" no `MessageList`. Ocorre com duas conexões WS (StrictMode em dev), reentrega após reconexão ou corrida entre evento e refetch. Passa a ignorar mensagem cujo id já existe
- **`ChatPage.tsx`**, **`ChatWindow.tsx`**, **`MessageList.tsx`** — o scroll ao fundo vinha de um contador global e a animação era inferida dele (`'auto'` só quando valia 1). Como o contador nunca volta a 1, toda abertura de conversa a partir da segunda animava a rolagem da mensagem mais antiga até a mais recente, atravessando todas as bolhas — efeito agravado por mídia, que muda de altura ao carregar. O sinal passa a carregar a intenção: abrir/trocar de conversa salta direto para o fim, mensagem nova e envio próprio animam
- **`ChatPage.tsx`** — a mensagem só era anexada quando a conversa estava aberta, e a abertura reaproveita o cache sem refetch: tudo que chegava com a conversa fechada atualizava apenas o card da lista e sumia ao reabrir, voltando só após recarregar a página. O cache passa a ser atualizado também com a conversa fechada (conversa ainda não carregada é ignorada, para não criar cache parcial que pularia o fetch)
- **`BaileysMessagingEngineAdapter.ts`** — mensagens recebidas enquanto a sessão está fora do ar são acumuladas pelo WhatsApp e entregues na reconexão como `append` (`upsertMessage(msg, node.attrs.offline ? 'append' : 'notify')`), mesmo tipo do history sync. Como `append` era descartado enquanto `BAILEYS_SYNC_FULL_HISTORY` estivesse desligado — o padrão —, tudo que chegava durante um deploy era perdido em silêncio. `append` passa a ser sempre ingerido, com dedupe por `externalMessageId`; o despejo de histórico do pareamento segue atrás da flag, via `messaging-history.set`
- **`SessionStatusReconciler.ts`**, **`server.ts`** — sockets não sobrevivem a restart, mas o status gravado antes do shutdown sim: a sessão seguia `CONNECTED` no painel sem socket algum e sem receber mensagens. No startup, com o bootstrap desligado, as sessões ainda marcadas como ativas passam a ser reconciliadas para `DISCONNECTED`. Com `SESSION_BOOTSTRAP_ON_STARTUP=true` elas são religadas com a credencial persistida, sem QR

#### Backend — Reconexão de sessão com credencial revogada

- **`BaileysErrorTranslator.ts`** — `translateDisconnect` passa a devolver `shouldClearCredentials`. Motivos em que o WhatsApp revoga o dispositivo (`loggedOut`, `forbidden`, `badSession`, `multideviceMismatch`) marcam a credencial como morta; `connectionReplaced` e falhas de transporte **não** marcam, pois a credencial continua válida e limpá-la forçaria um pareamento desnecessário
- **`BaileysMessagingEngineAdapter.ts`** — credencial revogada agora é apagada via `clearCredentials()` e o socket é **reaberto na hora** (`discardCredentials`), de modo que o QR de pareamento nasce da mesma ação do usuário que esbarrou na credencial morta. Antes, o reconnect reusava a credencial morta, o WhatsApp devolvia 401 em segundos e o único caminho de saída era deletar a sessão — o que quebrava o vínculo das conversas (`chat_conversations.sessionId`) e duplicava o histórico. Sessões já presas em `FAILED` se recuperam no primeiro clique em Reconectar, sem intervenção no banco
- **`BaileysMessagingEngineAdapter.ts`** — guarda `pairingRestarts` impede laço de limpeza/reabertura: se a credencial recém-gerada for revogada de novo, a sessão é estacionada em `LOGGED_OUT` para pareamento manual. O guard é liberado ao conectar e em toda ação manual (connect/disconnect/logout)
- **`BaileysMessagingEngineAdapter.ts`** — cada socket recebe um `epoch`; eventos vindos de um socket já substituído são descartados e seus listeners removidos (`detachSocket`). Antes, o `close` do socket antigo chegava depois da criação do novo, apagava a entrada do socket novo no registry, sobrescrevia o status e agendava reconexão paralela — dois sockets na mesma credencial faziam o WhatsApp responder `connectionReplaced` e a sessão caía em `FAILED` logo após clicar em Reconectar
- **`BaileysMessagingEngineAdapter.ts`** — contador de tentativas migrado para o registry e zerado em `connection === 'open'`. Antes ele vivia no closure do socket, então uma sessão que já tinha usado as 5 tentativas ia direto para `FAILED` na primeira queda recuperável seguinte
- **`BaileysMessagingEngineAdapter.ts`** — auto-reconexão agendada é abortada se um connect/reconnect manual já reabriu a sessão
- **`BaileysSessionRegistry.ts`** — entrada ganha `epoch` e `reconnectAttempt`, com `nextEpoch()`, `isCurrentEpoch()`, `deleteIfCurrentEpoch()` e acessores do contador

#### Frontend — Fluxo de reconexão coerente

- **`SessionCard.tsx`** — Reconectar sempre abre o QrCodeDialog (credencial válida → mostra o progresso; credencial revogada → mostra o QR), e o botão Conectar fica restrito a `PENDING`, eliminando dois botões com o mesmo efeito em `DISCONNECTED`/`FAILED`
- **`QrCodeDialog.tsx`** — `LOGGED_OUT` deixa de ser tratado como erro e passa a instruir o novo pareamento, informando que o histórico da sessão é preservado

### Added

#### Backend — Logout preserva vínculo de histórico da sessão

- **`ISessionAuthStateRepository.ts`** — adiciona `clearCredentials()` para invalidar credenciais sem apagar a linha de `session_auth_states`
- **`PrismaSessionAuthStateRepository.ts`** — implementa `clearCredentials()` zerando `statePayload` e mantendo o mesmo `sessionId`
- **`LogoutSessionUseCase.ts`** — troca `deleteBySessionId` por `clearCredentials` no logout; conversas, mídia em disco e `sessions.id` permanecem ligados à mesma sessão para reconexão com QR

#### Frontend — Reconectar após logout na mesma sessão

- **`SessionCard.tsx`** — exibe botão Reconectar em status `LOGGED_OUT`, abre QR na mesma sessão e deixa claro no tooltip que histórico e mídia são preservados

#### Backend — Alterar senha do usuário autenticado

- **`api/src/shared/utils/passwordPolicy.ts`** — validador central PWD-01…PWD-05 com `getUnmetRequirements` e `validatePasswordPolicy`
- **`api/src/shared/errors/internal/AuthErrors.ts`** — erros `PasswordMismatchError` e `WeakPasswordError` com códigos HTTP 400
- **`api/src/modules/users/application/dtos/ChangePasswordInputDto.ts`** — DTO de entrada para troca de senha
- **`api/src/modules/users/application/use-cases/ChangePasswordUseCase.ts`** — orquestra match, política, hash bcrypt e persistência via `IUserRepository.update()`
- **`api/src/modules/users/presentation/schemas/change-password.schema.ts`** — schema Fastify do body `{ newPassword, confirmPassword }`
- **`api/src/modules/users/presentation/routes/me.routes.ts`** — expõe `PATCH /api/me/password` autenticado, retorna `204 No Content`

#### Frontend — Configurações → Minha conta → Alterar senha

- **`app/src/features/settings/utils/passwordPolicy.ts`** — validação client-side espelhando PWD-01…PWD-06
- **`app/src/services/account.service.ts`** — serviço HTTP `changePassword` via `PATCH /me/password`
- **`app/src/types/api.types.ts`** — tipo `ChangePasswordRequest`
- **`app/src/features/settings/components/ChangePasswordForm.tsx`** — formulário com toggle de visibilidade, checklist de requisitos e feedback de sucesso/erro
- **`app/src/features/settings/components/SettingsLayout.tsx`** — layout de configurações com sidebar e `<Outlet />`
- **`app/src/pages/settings/SettingsAccountPage.tsx`** — página Minha conta com dados somente leitura e link para alterar senha
- **`app/src/pages/settings/ChangePasswordPage.tsx`** — página Alterar senha com breadcrumb
- **`app/src/routes/AppRoutes.tsx`** — rotas `/settings`, `/settings/account` e `/settings/account/password`
- **`app/src/app/AppLayout.tsx`** — item Configurações no menu lateral

#### Frontend — Filtro de conversas por sessão no chat

- **`app/src/pages/ChatPage.tsx`** — a tela de chat passa a carregar conversas usando `sessionId` opcional da API, mantém uma seleção explícita de sessão ativa, recarrega a lista quando o usuário alterna entre `Todos` e uma sessão conectada específica e invalida filtro/seleção quando a sessão deixa de estar conectada
- **`app/src/features/chat/components/ConversationSidebar.tsx`** — adiciona chips de sessão no topo da sidebar, com `Todos` + sessões conectadas do tenant em formato `Nome + número`, deixando a distinção entre números conectados mais clara sem misturar a filtragem local de status e busca

#### Frontend — Base visual da marca no painel

- **`app/public/assets/logo_waiochat.png`**, **`app/public/assets/waioFavicon-256x256.png`**, **`app/public/assets/waioLogo-256x256.png`**, **`app/public/assets/waiochat-pro.png`**, **`app/public/assets/waiochat-pro1.png`**, **`app/public/assets/waiochat-pro2.png`**, **`app/public/assets/iProtect-256x256.png`** e **`app/public/assets/iSaver-256x256.png`** — adiciona o pacote inicial de logos, favicon e peças visuais para reutilização no painel e em materiais da marca

#### Tooling — Padronização do repositório

- **`.gitattributes`** — normaliza finais de linha em `LF`, marca arquivos binários corretamente e reduz ruído entre ambientes macOS/Windows
- **`.prettierrc`** — adiciona baseline simples de formatação com `singleQuote` e `trailingComma: all`

#### Documentação — Planejamento do offload de mídia do chat

- **`docs/superpowers/plans/2026-05-09-chat-media-storage-architecture.md`** — adiciona um plano técnico detalhado para migrar a mídia do chat de disco local para object storage, cobrindo diagnóstico atual, arquitetura alvo, contratos, mapa de arquivos, etapas por task, riscos, rollout e estratégia de validação

#### Documentação — Migração do banco local para a Render

- **`api/db.instructions.md`** — adiciona um guia operacional completo para criar um novo banco em uma instância PostgreSQL já existente na Render, exportar o banco local do Docker, importar o dump no banco remoto, atualizar a `DATABASE_URL` da API, validar o Prisma e diagnosticar problemas comuns como `psql: not found`, uso de URL interna vs. externa e incompatibilidades do meta-comando `\l`

### Changed

#### Frontend — Aplicação da identidade visual no acesso ao painel

- **`app/index.html`** — troca o favicon SVG genérico pelo logo PNG da marca
- **`app/src/pages/LoginPage.tsx`** — substitui o monograma temporário pelo logo real na tela de login e ajusta a renderização do asset para usar proporção simples, sem bordas arredondadas artificiais
- **`app/src/app/AppLayout.tsx`** — aplica o mesmo logo oficial no drawer do painel autenticado, removendo o monograma placeholder e alinhando a navegação interna com a identidade visual já usada no login

### Fixed

#### Frontend — Build do painel na Render (corepack EROFS)

- **`render.yaml`** — define `buildCommand` do static site sem `corepack enable`; o Render nativo já instala pnpm ao detectar `app/pnpm-lock.yaml`, e `corepack enable` falha com `EROFS: read-only file system` ao tentar escrever em `/usr/bin/pnpm`

#### Backend — Sync histórico do Baileys só quando explicitamente habilitado

- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — adiciona retornos antecipados nos eventos `messages.upsert` com `append` e `messaging-history.set` quando `BAILEYS_SYNC_FULL_HISTORY=false`, impedindo que o reconnect execute `mapMessagesToHistoryItems()` e `IngestHistorySyncUseCase` para lotes históricos não solicitados
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — preserva o recebimento de mensagens novas em tempo real (`notify`) e corta apenas o path de histórico/gap sync; com isso, a reconexão deixa de abrir o lote pesado de queries de contatos, conversas e mensagens históricas que ainda sobrecarregava a API e o PostgreSQL da Render

#### Backend — Estabilidade ao conectar sessões WhatsApp na Render

- **`api/Dockerfile`** — remove `prisma migrate deploy` do `CMD` do container web; migrations devem rodar no pre-deploy/one-off job, evitando que o serviço HTTP morra antes de subir quando o PostgreSQL oscila temporariamente
- **`api/scripts/prisma-migrate-deploy-with-retry.mjs`** — adiciona `PRISMA_DEPLOY_ALLOW_UNAVAILABLE=true` como escape operacional explícito para permitir rollout quando o banco fecha conexão durante o pre-deploy e não há migration pendente crítica
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — desliga o `syncFullHistory` completo por padrão via `BAILEYS_SYNC_FULL_HISTORY=false`, reduzindo picos de memória/CPU ao conectar um número novo; também blinda handlers `connection.update`, `messages.upsert` e `messaging-history.set` para que falhas transitórias do Prisma (`P1001`/`P1017`) não derrubem o processo Node
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysAuthStatePersistence.ts`** — agrupa persistências do auth state com debounce e retry antes de gravar no PostgreSQL, reduzindo a avalanche de `sessionAuthState.upsert()` durante descriptografia, retry de mensagens e conexão de novos números
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysAuthStatePersistence.ts`** — elimina upserts desnecessários em `session_auth_states` com três mecanismos: (1) `setStateValue` e `deleteStateValue` que comparam JSON serializado antes de marcar dirty — `saveCreds` e `keys.set` só agendam persistência quando algum valor mudou de fato; (2) snapshot explícito `{ ...stateMap }` passado para `persistStateWithRetry` no momento do flush, garantindo que mudanças que chegam durante um `upsert` assíncrono não são gravadas parcialmente; (3) loop `do … while (hasPendingPersist)` que re-persiste automaticamente quando novas mudanças chegam enquanto a gravação anterior ainda está em andamento
- **`api/src/shared/config/env.ts`**, **`api/src/app/server.ts`** e **`api/src/modules/sessions/application/services/SessionBootstrapService.ts`** — adicionam `SESSION_BOOTSTRAP_ON_STARTUP=false` por padrão e `SESSION_BOOTSTRAP_MAX_CONCURRENT=1`, desligando a reconexão automática de sessões WhatsApp durante o boot/deploy e limitando a concorrência quando o bootstrap for reativado explicitamente; evita que cada deploy dispare novas conexões Baileys e `upsert`s gigantes em `session_auth_states` enquanto o PostgreSQL da Render está recuperando ou enquanto `prisma migrate deploy` tenta conectar
- **`api/src/shared/config/env.ts`** — adiciona `BAILEYS_SYNC_FULL_HISTORY`, `BAILEYS_AUTH_FLUSH_DEBOUNCE_MS`, `BAILEYS_AUTH_PERSIST_MAX_RETRIES`, `BAILEYS_AUTH_PERSIST_RETRY_DELAY_MS`, `DATABASE_CONNECT_MAX_ATTEMPTS` e `DATABASE_CONNECT_RETRY_DELAY_MS` para controlar sincronização inicial, persistência do auth state e retry de conexão com o banco em produção
- **`api/src/app/server.ts`** — adiciona retry na conexão inicial com o Prisma antes de encerrar o startup, evitando queda imediata quando o PostgreSQL da Render fecha uma conexão temporariamente
- **`api/scripts/prisma-migrate-deploy-with-retry.mjs`**, **`api/package.json`** e **`api/Dockerfile`** — fazem `prisma migrate deploy` tentar novamente antes de falhar, cobrindo oscilações curtas do PostgreSQL durante pre-deploy/startup

#### Frontend — Preview de PDF/documento e contato no chat

- **`app/src/features/chat/components/messages/DocumentMessage.tsx`** — redesenha o card de documentos recebidos com preview visual para PDF, nome truncado com tooltip nativo, metadado de tipo e ações por ícone para abrir ou baixar o arquivo; corrige a prévia compacta demais que deixava PDFs pouco legíveis no histórico do chat
- **`app/src/features/chat/components/messages/VCardMessage.tsx`** — redesenha o card de contato recebido com avatar, nome, telefone formatado quando disponível e ação para abrir conversa via número; melhora também o parser de vCard para extrair `FN` e `TEL` de payloads estruturados
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — passa a preferir o payload `vcard` completo ao ingerir `contactMessage` e `contactsArrayMessage`, preservando telefone e metadados para que novas mensagens de contato tenham preview mais informativo no painel

#### Backend — CORS em produção para domínio público do painel

- **`api/src/app/app.ts`** — normaliza origens configuradas em `CORS_ORIGIN`, adiciona os domínios públicos oficiais do painel como fallback seguro e registra no startup a lista efetiva de origens permitidas; corrige preflight `204` sem `Access-Control-Allow-Origin` quando a env da Render não casa exatamente com `https://waioprime.com`

#### Backend — Reativação de conversas de grupo e atualização de sessão no chat

- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — deixa de descartar mensagens `@g.us` no realtime e no history sync, volta a propagar `isGroup`, `groupJid`, `groupName`, `participant` e `participantName` para o módulo de chat e corrige a normalização de JID para preservar destinos de grupo em envio, leitura e presença
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — centraliza o roteamento de mensagens recebidas com resolução do remetente real, participante e metadados do grupo, reutilizando a mesma lógica para realtime e histórico e limpando cache de metadata ao desconectar/logout
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — passa a respeitar `autoDownloadMedia` apenas para conversas de grupo; novas conversas e grupos existentes ficam com download automático desligado por padrão para reduzir consumo de armazenamento, baixando mídia só após ativação explícita do usuário
- **`api/src/modules/messaging/infrastructure/MessagingEngineFactory.ts`** — volta a injetar `chatConversationRepo` no adapter do Baileys para permitir leitura do estado de `autoDownloadMedia` por conversa/grupo
- **`api/prisma/schema.prisma`** e **`api/prisma/migrations/20260509190000_change_auto_download_media_default_to_false/migration.sql`** — mudam o default de `autoDownloadMedia` para `false` e migram grupos já existentes para o novo comportamento de armazenamento conservador
- **`api/src/modules/chat/presentation/presenters/ChatPresenter.ts`** — alinha o fallback de `autoDownloadMedia` na resposta HTTP para `false`, evitando que o painel renderize grupos como se o download estivesse ligado por padrão
- **`api/src/modules/chat/infrastructure/listeners/ChatSessionStatusListener.ts`** — novo listener que publica `chat.session.updated` no WebSocket a partir dos eventos internos de sessão, permitindo ao painel reagir a sessões conectadas e desconectadas dentro da aba Chat
- **`api/src/app/server.ts`** — registra o listener de status de sessão junto com os demais listeners do módulo de chat

#### Frontend — Controle explícito do download automático de mídia em grupos

- **`app/src/types/chat.api.types.ts`** — o adapter do frontend deixa de assumir `autoDownloadMedia=true` quando o backend não envia o valor, alinhando o painel ao novo default de armazenamento
- **`app/src/features/chat/components/ConversationDetailsPanel.tsx`** — o toggle de download automático passa a abrir desligado por padrão e informa que a ativação só afeta as próximas mídias recebidas no grupo

#### Frontend — Renovação automática do access token no painel

- **`app/src/services/apiClient.ts`** — substitui o logout imediato em qualquer `401` por um fluxo de refresh com deduplicação de requisições concorrentes e retry automático da request original; corrige logout involuntário após expiração natural do JWT de acesso (`15m`) quando o `refreshToken` ainda é válido
- **`app/src/services/apiClient.ts`** — falhas temporárias de conexão durante reload/HMR do Vite deixam de limpar a sessão local; o refresh agora diferencia indisponibilidade transitória da API de refresh token inválido/expirado e preserva `authUser` até que a autenticação realmente deixe de ser válida

#### Backend — Persistência segura de replies durante history sync

- **`api/src/modules/chat/infrastructure/repositories/PrismaChatMessageRepository.ts`** — antes de gravar `quotedMessageId`, resolve o valor recebido para um ID interno válido da `chat_messages` (aceitando tanto ID interno quanto `externalMessageId` do WhatsApp); evita `P2003` ao ingerir mensagens históricas ou recebidas que citam uma mensagem ainda não mapeada no banco

#### Infraestrutura — Build/runtime da API no Docker com porta 3333

- **`api/src/app/app.ts`** — remove import em runtime de `fastify.d.ts`; a declaração continua válida para o TypeScript por estar incluída no projeto, mas deixa de quebrar o container com `Cannot find module '../shared/types/fastify.d'`
- **`api/src/shared/config/env.ts`** — alinha o `PORT` padrão da API para `3333`, consistente com `.env` e com o `docker-compose.yml`
- **`api/package.json`** — fixa `packageManager` em `pnpm@10.33.0` para manter o build do Docker alinhado ao lockfile e evitar o fluxo de aprovação de scripts do `pnpm 11` no container
- **`api/Dockerfile`** — adiciona Dockerfile multi-stage real para a API com `pnpm install`, `prisma generate`, `tsc build`, `prisma migrate deploy` no startup e `EXPOSE 3333`
- **`api/Dockerfile`** — runner passa a copiar `node_modules` da etapa `build` em vez da etapa `deps`, preservando o client gerado do Prisma e corrigindo o crash `@prisma/client did not initialize yet`
- **`api/prisma/seed.ts`** — o seed deixa de importar `hashPassword` de `src/` e passa a usar `bcryptjs` diretamente, permitindo executar `pnpm prisma:seed` dentro da imagem final da API na Render sem erro de `Cannot find module '../src/shared/utils/hash'`
- **`docker-compose.yml`** — sobrescreve `DATABASE_URL`, `HOST` e `PORT` do serviço `api` para valores válidos dentro da rede Docker; corrige restart loop causado por `localhost:5440` dentro do container e aplica a porta `3333`
- **`api/.env.dev`** — corrige o exemplo de `DATABASE_URL` para Docker Compose usando `postgres:5432` em vez da porta publicada no host
- **`api/.dockerignore`** — evita enviar `node_modules`, `dist`, `storage` e arquivos locais desnecessários para o build do Docker

#### Backend — Reativação da persistência de mídia do chat

- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — volta a baixar imagens, áudios, vídeos, documentos e stickers recebidos pelo Baileys, salva os binários em `storage/media` e repopula `mediaUrl` nos fluxos de mensagem em tempo real e history sync; corrige o chat exibindo apenas placeholders porque as mensagens estavam sendo persistidas com `mediaUrl=null`
- **`api/src/modules/messaging/infrastructure/engines/baileys/BaileysMessagingEngineAdapter.ts`** — passa a desempacotar wrappers comuns do WhatsApp (`ephemeralMessage`, `viewOnceMessage`, `viewOnceMessageV2`, `documentWithCaptionMessage`, `editedMessage`) antes de classificar a mensagem; corrige casos em que documentos/PDFs não chegavam ao chat como `DOCUMENT`

#### Frontend — Links clicáveis em mensagens de texto

- **`app/src/features/chat/components/messages/RichMessageText.tsx`** — novo renderer de texto com auto-link para URLs `http/https`, preservando quebra de linha e estilo do bubble
- **`app/src/features/chat/components/MessageBubble.tsx`** — mensagens de texto passam a usar renderer rico em vez de `Typography` pura, tornando links clicáveis no chat

#### Frontend — Correção de URL do WebSocket em ambiente de desenvolvimento

- **`useChatWebSocket.ts`** — reescreve a lógica de resolução de URL do WS para caminhos relativos (`/api`): passa a usar `window.location.hostname` + `VITE_API_PORT` ao invés de `window.location.host`, contornando o proxy do Vite 6 que não realiza o upgrade de WebSocket de forma confiável em sub-paths; resolve falha silenciosa de conexão WS ao acessar o painel de outro dispositivo na rede local
- **`app/.env.example`** — documenta `VITE_API_PORT=3000` e adiciona instruções sobre como configurar `VITE_API_URL` para acesso de outros dispositivos na rede

---

## [0.2.0] — 2026-03-22 — Chat V2: reply no WhatsApp, suporte a grupos, avatares em tempo real, menu contextual e estabilização do adapter

### Added

#### Backend — Reply entregue no WhatsApp (dea6c36)

- **`IMessagingEngine.ts`** — `SendTextMessageInput` ganhou `quotedMessage?: QuotedMessageRef | null`; novo tipo `QuotedMessageRef` com `externalId`, `remoteJid`, `fromMe`, `body` e `type` (necessário para montar o proto correto no Baileys)
- **`SendMessageUseCase.ts`** — busca a mensagem citada **antes** de chamar a engine para passar `QuotedMessageRef` completo; elimina segundo `findById` redundante; DTO de retorno inclui `quotedMessage` já resolvido
- **`BaileysMessagingEngineAdapter.ts`** — `sendTextMessage` constrói `WAMessage` mínimo e passa como `{ quoted }` no `socket.sendMessage()`; proto `IMessage` montado por tipo (`image/video/audio/document/text`) — corrige `TypeError` causado pelo proto3 descartar string vazia em `conversation`, quebrando `getContentType()`

#### Frontend — Bloco citado persistente após envio (dea6c36)

- **`ChatPage.tsx`** — no `.then()` do `sendMessage`, após substituir o otimístico, aplica `resolveQuotedMessages`; handler WS `chat.message.created` também resolve quoted em mensagens recebidas
- **`chat.api.types.ts`** — `ChatMessageApiDto` com `quotedMessage?` opcional; `apiMessageToFrontend()` mapeia para `QuotedMessagePreview`
- **`ListMessagesUseCase.ts`** — novo tipo `QuotedMessageSummary`; `ChatMessageDto` com `quotedMessage?: QuotedMessageSummary | null`
- **`ChatPresenter.ts`** — `presentMessage()` serializa `quotedMessage` na resposta HTTP

#### Backend — Suporte a mensagens de grupo (a92f750)

- **`schema.prisma`** — migration `20260321113258` adiciona `isGroup`, `groupJid`, `groupName`, `fromParticipant`, `fromParticipantName`
- **`ChatConversation`** / **`ChatMessage`** — novos campos de grupo nas entidades e value objects
- **`BaileysMessagingEngineAdapter.ts`** — processa mensagens de grupo (`@g.us`); `mapMessagesToHistoryItems` reescrito como `async` com suporte a grupos e download de mídia recente (< 30 min); nova função `fetchAndSaveContactAvatar`
- **`IngestHistorySyncUseCase.ts`** / **`IngestIncomingMessageUseCase.ts`** — aceitam e processam campos de grupo
- **`ChatIncomingMessageListener.ts`** — repassa campos de grupo ao use case
- **`ChatPresenter.ts`** — inclui `isGroup`, `groupJid`, `groupName` na resposta HTTP
- **`PrismaChatContactRepository.ts`** — corrige bug crítico que zerava `avatarUrl` no upsert sem `avatarUrl` explícito

#### Frontend — Exibição de grupos (a92f750)

- **`ConversationListItem.tsx`** — ícone de grupo (`GroupsOutlinedIcon` verde) para conversas `@g.us`
- **`MessageBubble.tsx`** — exibe `fromParticipantName` acima da mensagem em grupos
- **`ChatHeader.tsx`** — exibe ícone de grupo, nome do grupo e avatar
- **`useDomGuardian.ts`** / **`DomGuardian.ts`** — hook e classe para bloquear injeção de CSS externo

#### Backend — Avatares de contatos em tempo real via WebSocket (89d8ec4)

- **`IChatContactRepository.ts`** — novo método `updateAvatarUrlByPhone`
- **`PrismaChatContactRepository.ts`** — implementa `updateAvatarUrlByPhone` via `updateMany`
- **`InternalMessagingEvent.ts`** — novo evento `CONTACT_AVATAR_UPDATED { tenantId, phone, avatarUrl }`
- **`BaileysMessagingEngineAdapter.ts`** — após salvar avatar, emite `CONTACT_AVATAR_UPDATED`; para mensagens individuais recebidas, dispara fetch em background
- **`ChatContactAvatarListener.ts`** (novo) — ouve evento, persiste `avatarUrl` e publica `chat.contact.updated` via WebSocket
- **`ChatWebSocketPublisher.ts`** — tipo `chat.contact.updated { tenantId, phone, avatarUrl }`
- **`server.ts`** — registra `registerChatContactAvatarListener`

#### Frontend — Avatar em tempo real (89d8ec4)

- **`useChatWebSocket.ts`** — `WsContactUpdatedData` e `chat.contact.updated` ao `ChatWsPayload`
- **`ChatPage.tsx`** — trata `chat.contact.updated` atualizando `contact.avatarUrl` no estado local

#### Backend — Avatar de grupos em tempo real (8172db6)

- **`schema.prisma`** — migration `20260321123307` adiciona `groupAvatarUrl String?` em `ChatConversation`
- **`IChatConversationRepository.ts`** — novo método `updateGroupAvatarUrlByGroupJid`
- **`InternalMessagingEvent.ts`** — novo evento `GROUP_AVATAR_UPDATED { tenantId, groupJid, avatarUrl }`
- **`ChatGroupAvatarListener.ts`** (novo) — ouve evento, persiste e publica `chat.contact.updated` com `phone=groupJid`
- **`server.ts`** — registra `registerChatGroupAvatarListener`
- Use cases `ListConversations`, `GetConversationById`, `UpdateConversation` — DTO sintético usa `conv.groupAvatarUrl`

#### Frontend — Avatar no painel de contexto, cores por participante, autoDownloadMedia (570b340)

- **`ConversationDetailsPanel.tsx`** — `src={contact.avatarUrl}` no `Avatar`; toggle de download automático de mídia para grupos
- **`MessageBubble.tsx`** — cores distintas por participante via hash do phone (`participantColor`), igual ao WhatsApp Web
- **`schema.prisma`** — migration `20260321124408` adiciona `autoDownloadMedia Boolean @default(true)` em `ChatConversation`; propagado em todo o stack: entity → mapper → repository → use cases → presenter → rotas → frontend types
- **`BaileysMessagingEngineAdapter.ts`** — cache in-memory `autoDownloadCache`; verifica flag antes de baixar mídia de grupos
- **`MessagingEngineFactory.ts`** — recebe e repassa `chatConversationRepo` ao adapter

#### Backend — Resolução de LID → WID em mensagens de grupo (a060096)

- **`BaileysMessagingEngineAdapter.ts`** — detecta JID `@lid` e chama `socket.signalRepository.lidMapping.getPNForLID(lid)` para resolver o número real; fallback seguro para o LID bruto

#### Frontend — Menu contextual no bubble e nome clicável (a060096)

- **`MessageBubble.tsx`** — botão `⌄` no hover abre `<Menu>` MUI com **Responder**, **Copiar** e **Conversar com [nome]** (só grupos); nome do participante clicável com prop `onParticipantClick?(phone, name)`
- **`MessageList.tsx`** → **`ChatWindow.tsx`** → **`ChatPage.tsx`** — cadeia `onParticipantClick`; `handleParticipantClick` navega à conversa direta com o contato

### Fixed

#### Backend — fromParticipant/fromParticipantName dropados no pipeline (1ca12aa)

- **`ListMessagesUseCase.ts`** — `ChatMessageDto` agora inclui `fromParticipant` / `fromParticipantName`
- **`ChatPresenter.ts`** — serializa os dois campos na resposta HTTP
- **`ChatIncomingMessageListener.ts`** — evento `chat.message.created` (WebSocket) inclui os dois campos
- **`SendMessageUseCase.ts`** / **`ChatWebSocketPublisher.ts`** — DTO e tipo do evento incluem os campos

#### Frontend — Chave JSX duplicada (e62016d)

- **`ConversationListItem.tsx`** — removida chave `key` duplicada que causava warning no React

#### Infraestrutura — Prisma Client não gerado após `pnpm i` (24efa69)

- **`api/package.json`** — adicionado `"postinstall": "prisma generate"` e campo `"pnpm.onlyBuiltDependencies"`; resolve `Cannot find module '.prisma/client/default'` em primeiro uso após clonar ou reinstalar dependências

#### Frontend — Botão Conectar não abria o dialog de QR Code (24efa69)

- **`SessionCard.tsx`** — chama `onRequestQr({ ...session, status: res.status })` imediatamente após `sessionService.connect()` retornar com sucesso; QR Code gerado como **SVG** via `QRCodeSVG` (`qrcode.react`), polling de 4 s

### Changed

#### Backend — Simplificação do `BaileysMessagingEngineAdapter` (b45f4e7)

- **`BaileysMessagingEngineAdapter.ts`** — refactor de estabilização: `@g.us` filtrado junto com `@broadcast`; lógica de grupos, resolução de LID, download automático de mídia, fetch de avatar e reply/quoted removidos do adapter; `sendTextMessage` simplificado para `socket.sendMessage(jid, { text: input.body })` puro; `mapMessagesToHistoryItems` convertido de `async` para síncrono

---
