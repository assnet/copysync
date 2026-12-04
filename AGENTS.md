# AGENTS.md

## Visão geral do projeto

Este projeto é um sistema full-stack organizado em monorepo, com foco em mensageria, CRM, automação, assistentes de IA e métricas operacionais em tempo real.

Sempre interaja utilizando a linguagem Português Brasil, pt-BR.

Documentação da Lib Baileys: https://baileys.wiki/, https://baileys.wiki/docs/category/socket/, https://baileys.wiki/docs/intro/, https://github.com/WhiskeySockets/Baileys/releases

Pode buscar inspiração nos projetos legados em: legado1/ e legado2/

## Marca e domínios

- Produto: **CopySync** (rebranding do WaioPrime; cópia do repositório original).
- Painel: https://app.copysync.app · API: https://api.copysync.app
- Logo e ícones: `app/public/assets/brand/` (fonte `logo-source.png`; favicon, apple-touch, 192/512). Nome do produto só via `APP_NAME` em `app/src/shared/branding/brand.ts`; logo via `BrandLogo`.
- O banco de produção na Render mantém o nome `waioprime` — **não renomear**.
- Estado do rebranding, pendências por fase e o que não mexer: [`docs/rebranding-copysync.md`](docs/rebranding-copysync.md).
- A marca só aparece em texto exibido, `<title>`, OpenAPI e assets. Nomes de funções, chaves, eventos e rotas descrevem o recurso (white label).
- Funcionalidades, planos/limites e ordem de entrega do produto: [`docs/produto-roadmap.md`](docs/produto-roadmap.md). Feature nova deve caber em um item de lá.
- Credenciais de afiliado (cifra, rotas, o que não fazer): [`docs/integracoes-credenciais-afiliado.md`](docs/integracoes-credenciais-afiliado.md). Segredo só via `ISecretCipher`; nunca devolver/logar. Etiquetas do ML: lista só do sync da extensão, vinculadas até `mercado_livre_affiliate_tags` (LITE 1/PRO 2/MAX 10, ausente = 1); nunca trocar a principal sozinho.
- Billing, checkout e e-mail via API central (hub, webhook HMAC, entitlements): [`docs/arquitetura-central-billing.md`](docs/arquitetura-central-billing.md). Sem cálculo de preço nem gateway no CopySync: só receiver de eventos, status do tenant e entitlements.
- Acesso por produto (`tenant_products` sem backfill: sem linha = legado `AFFILIATES`/`CHAT` ativo, `SAVER`/`WARMER` inativo; `CHAT` acompanha `AFFILIATES`; `PRODUCT_ACCESS_GATE_MODE` off→log 48 h→enforce, produto novo sempre exigido; gate `withProduct` logo após `tenantHook`; super admin passa; falha de leitura: legado segue com log `error`, novo 503; segundo plano só em `enforce`, fail-open, filtro no SQL do envio/sync; extensão por cookie via `mlTenantId`; concessão `PUT /admin/tenants/:tenantId/products/:product`): [`docs/acesso-por-produto.md`](docs/acesso-por-produto.md). Sessões só pelo merge das chaves compartilhadas (plano de Afiliados sempre `Tenant.planSlug`); preset só nos planos do produto dono; nunca vender produto novo fora de `enforce`.
- Saver (extração de membros de grupo WhatsApp, `SAVER_LITE/PRO/MAX`, `saver_*` ausente = 0, `null` = ilimitado; audiência `SAVER_AUDIENCE` só valor inicial, depois flag "Só super admin" em `/admin/plan-entitlements`: ligada = super admin e contas com o produto `SAVER` ativo, desligada = toda conta vê a vitrine e só usa quem tem o plano; limites `saver_groups`/`saver_contacts`/`saver_group_scans_per_day`/`saver_auto_refresh_enabled` editáveis por plano na mesma tela (`null` = ilimitado só em grupos e contatos; reduzir não apaga nada); painel do super admin em `/admin/saver/*` (visão geral, contas com cursor assinado, liberar conta pela busca de `tenants` + `PUT /admin/tenants/:tenantId/products/SAVER`, motor em `platform_settings.saver_engine` com `expectedUpdatedAt`/409 e chave geral `extractionPaused`); plano de Afiliados nunca dá Saver; base `saver_contacts` da plataforma sem `tenantId`, só super admin com cursor keyset e auditoria; exportação CSV/vCard por stream auditada, `OPERATOR` só com liberação do `ADMIN`; job `SAVER_EXTRACTION_WORKER_ENABLED` no `http` e no `worker`, job só no worker; pausa 15 min em limite de taxa): [`docs/saver.md`](docs/saver.md). Tenant nunca recebe contato em JSON nem `contact.name`; rota nova do admin nunca devolve contato; constantes do motor só como padrão (ler o provider a cada tick); telefone nunca apagado; sem foto; nada apagado por job até a D5; pendências LGPD bloqueiam venda em escala.
- Aquecedor de Chip (números dos assinantes conversam só entre si; produto `WARMER`, planos `WARMER_LITE/PRO/MAX` 1/5/15, vagas = `warmer_numbers` + `warmer_extra_numbers`, ausente = 0, `warmer_numbers` editável por plano em `/admin/plan-entitlements`; super admin em `/admin/warmer/*`; sessão dedicada `ingestionMode WARMER` com vaga própria e socket leve; planejador único no banco + executor por dono da sessão; disjuntor volta sozinho, detector de restrição só volta por gente; audiência `WARMER_AUDIENCE` só valor inicial, depois flag "Só super admin" em `/admin/plan-entitlements`, fechada = 404 para conta sem o plano ativo (com plano ativo vê e usa); `WARMER_ENGINE_JOB_ENABLED` no `http` e no `worker`, motor só no worker, mais `enabled` em `/admin/warmer/settings`): [`docs/aquecedor-de-chip.md`](docs/aquecedor-de-chip.md). Nunca reenviar turno; `/warmer/*` sem contador, parceiro, texto ou nota; leitor de sessão de produto sempre com `PRODUCT_SESSION_WHERE`/`productSessions`; nunca "banido" nem promessa contra bloqueio; IA só da plataforma; termo mudou ⇒ versão muda nos dois lados.
- Gerador de ofertas (marketplaces, anti-SSRF, worker de envio e flag `OFFER_DISPATCH_WORKER_ENABLED`): [`docs/gerador-de-ofertas.md`](docs/gerador-de-ofertas.md). Worker só liga na Render. Link da oferta (gerador, vitrine, story) sempre do tenant: recriado pelo `TenantAffiliateLinkComposer` ou link curto oficial já dele, só via `ResolveAffiliateProductUseCase`; nunca devolver o link colado; sem credencial bloqueia.
- Gestor de Links (subdomínio público por Host, estratégias, limites por plano, job de membros e flag `LINK_ROTATION_MEMBER_SYNC_ENABLED`): [`docs/rodizio-de-links.md`](docs/rodizio-de-links.md). Hook público nunca intercepta host da API/painel.
- Página de Ofertas (vitrine pública por subdomínio, `storefront_enabled` só Profissional/Business, namespace único com o rodízio via `PublicSlugClaim`/`IPublicSlugRegistry`, nomes especiais, imagens sharp, limites 200/60): [`docs/pagina-de-ofertas.md`](docs/pagina-de-ofertas.md). Sem rota pública nova nem JS na página; extração só via `ResolveAffiliateProductUseCase`; imagem só do storage.
- Grupos de disparo e horário de postagem (limite pela união gerador ∪ monitoramento por sessão+JID, catálogo sem tabela própria, `weekdaysMask`, `scheduledAt` ignora janela): [`docs/grupos-de-disparo-e-horario.md`](docs/grupos-de-disparo-e-horario.md). Sem tabela de catálogo; padrão 127/0–1440 = comportamento antigo.
- Story de Oferta (arte 1080×1920 para Instagram, Business, `offer_story_enabled`, renderer satori/resvg/sharp, fontes em `api/assets`): [`docs/story-de-oferta.md`](docs/story-de-oferta.md). Extração só via `ResolveAffiliateProductUseCase`; arte não é salva.
- Afiliado Shein (sem API oficial; extensão captura `AT`+`memberId` com permissão opcional; endpoints internos fixos (`detailNew` + catálogo `seller/activity`); `marketplace_shein_enabled` só MAX, liberado em `/admin/plan-entitlements`; aviso de risco com aceite só de admin em `marketplace_risk_acceptances`): [`docs/afiliado-shein.md`](docs/afiliado-shein.md). Nunca ler página Shein nem contornar desafio anti-bot; ID vem do token; texto do aviso mudou ⇒ versão muda; aceites só inclusão.
- Caçador de Ofertas (Shein, MAX, `offer_hunter_enabled` + teto `offer_hunter_finds_per_day` numérico no admin, ausente = 0, guarda 24 execuções/dia; aceite próprio `scope OFFER_HUNTER` (ADMIN do tenant ou super admin; no aviso Shein do link super admin segue 403); audiência pela flag "Só super admin" em `/admin/plan-entitlements` (`platform_settings.feature_audience`, lida a cada pedido; `OFFER_HUNTER_AUDIENCE` só valor inicial); ranking reaproveitável ≤ 48 h fora do teto, "enviar todos" só super admin; job `OFFER_HUNTER_JOB_ENABLED` só worker/Render): [`docs/cacador-de-ofertas.md`](docs/cacador-de-ofertas.md). Link só via Resolve (`riskScope OFFER_HUNTER`), envio só via `EnqueueOffer` (`origin HUNTER`, fora de `offer_generations_per_day`); 1 grupo; sem header anti-bot nem catálogo em tabela; Shein só após os portões.
- Afiliado Kabum (Awin 17729; link `awin1.com/cread.php` montado no servidor com o Publisher ID do tenant, sem rede; produto pelo catálogo público `servicespub…/catalog/v2`, foto `images.kabum.com.br`; `marketplace_kabum_enabled` só MAX + flag "Só super admin": fora da audiência = "não suportado"/400 de provider inexistente, nunca 403; Resolve exige `caller` user/background): [`docs/afiliado-kabum.md`](docs/afiliado-kabum.md). `awin1.com` só com `awinmid=17729` e destino Kabum; `tidd.ly` fora; nunca ler a página da loja.
- Imagem das ofertas (foto oficial no monitoramento `useProductImage` + `offer_clean_image_enabled` PRO/MAX; marca d'água própria logo, texto ou logo + nome (`COMBINED` com `layout` CREST/TAG/PILL), `offer_watermarks`, `offer_watermark_enabled` MAX, rotas `/offer-watermark/*` com audiência = 404 e plano = 403; Telegram com marca sai como foto com legenda ≤ 1024): [`docs/imagem-das-ofertas.md`](docs/imagem-das-ofertas.md). Marca só no envio, nunca em `Offer.imageUrl`; falha nunca bloqueia; sem marca na vitrine/Story; `MEDIA_IMAGE_MODE_ENABLED` segue `false`; nunca editar a foto capturada.
- Pesquisa de marketplaces (Magalu e AliExpress planejados com portões F0 pendentes; Pichau e Netshoes só documentados, com o que falta): [`docs/marketplaces-pesquisa.md`](docs/marketplaces-pesquisa.md). Nunca contornar proteção (captcha, crawler, cookie de usuário); nunca requisitar `magazineluiza.com.br`; app AliExpress é do cliente; sem mudança na extensão.
- Proxy de leitura dos marketplaces (super admin, `platform_settings` key `proxy`, senha cifrada base64 AAD `platform:proxy`, cache 60 s, `undici.ProxyAgent`, fetch injetado por marketplace, fallback direto sempre; rotas `/admin/proxy-settings` só super admin; Shopee fora do padrão; imagens sempre diretas): [`docs/proxy-marketplaces.md`](docs/proxy-marketplaces.md). Proxy só troca IP de datacenter (permitido); nunca para furar captcha/WAF/desafio; nunca global no processo (não toca Baileys/SSE); nunca obrigatório; senha nunca em log/resposta/claro.
- Botões/listas/enquetes em mensagem enviada (estado do Baileys, nó `<biz>`, fallback texto/enquete, fases): [`docs/mensagens-interativas.md`](docs/mensagens-interativas.md). `relayMessage`/`<biz>` só em `engines/baileys/interactive/`; nada de fork.
- Prévia de link (oferta `imageMode` MEDIA × LINK_PREVIEW, foto 600 px, miniaturas, eco, recebimento sob `autoDownloadMedia`): [`docs/mensagens-previa-de-link.md`](docs/mensagens-previa-de-link.md). Prévia montada por nós com a foto armazenada; nunca buscar a página nem instalar `link-preview-js`; Baileys só no adapter.
- Provedores de IA (plataforma × chave do tenant, nunca os dois desligados): [`docs/ia-provedores.md`](docs/ia-provedores.md). Consumir só via `IAiTextGenerator`.
- Links de redirecionamento da plataforma (`/redirect/<slug>`, tabela `redirect_links` sem tenant, CRUD só super-admin, A/B no servidor, só `https`): [`docs/redirect-links.md`](docs/redirect-links.md). Nunca para o tenant; destino nunca `http`/credencial/loop.
- Conexão de sessão (assistente, `declaredPhone`, pareamento por código): [`docs/sessoes-conexao.md`](docs/sessoes-conexao.md). Termo de produto: sessão, nunca instância.
- Sessões Telegram (conta de usuário MTProto/GramJS, login por código ou QR, `telegram_sessions` por plano, roteador por engine): [`docs/sessoes-telegram.md`](docs/sessoes-telegram.md). `telegram` só em `engines/telegram/`; sem Bot API, sem número da plataforma; StringSession só cifrada.
- Plano mestre de lançamento (marcos, trilhas, rede de segurança do PulsoSocial): [`docs/plano-lancamento-hub-copysync.md`](docs/plano-lancamento-hub-copysync.md).
- Página de obrigado pós-compra (`/obrigado`, cadastrada na Cakto como página de obrigado / "Acessar meu produto"): [`docs/pagina-obrigado.md`](docs/pagina-obrigado.md). Estática: sem API, sem dado pessoal, query do checkout nunca exibida.
- Escala (lease de sessão, shard, worker × http, filas, servidores): [`docs/arquitetura-escala.md`](docs/arquitetura-escala.md). Nada de estado operacional novo em memória sem equivalente externo previsto lá. Socket só com lease (`ISessionLeaseGate`); `writeKeys` do Baileys sempre com `expectedVersion` (CAS). Engine só via `getActiveEngine()` (em `http` é remota; `all` sem Redis). `PROCESS_ROLE`/`WORKER_ADOPTION_ENABLED` só na Render, após o checklist do §5.1; teto no gate do lease.
- Ingestão do chat por entitlement (`chat_enabled`, flag `CHAT_INGEST_ENTITLEMENT_GATE_ENABLED`, só imagem de grupo monitorado sem chat, `chat_contacts.lid`): [`docs/chat-ingestao-por-entitlement.md`](docs/chat-ingestao-por-entitlement.md). Gate nos use cases/política, nunca no adapter.
- Gestão de escala dos workers (teto e limiares em `platform_settings.worker_scaling`, `GET`/`PUT /admin/workers/settings` super admin, refresh 30 s, `enforced` só com adoção, 409 por `expectedUpdatedAt`, auditoria): [`docs/workers-escala.md`](docs/workers-escala.md). `WORKER_MAX_*` só valor inicial: nunca ler em código novo; ler `workerScalingSettingsProvider().current()` a cada uso, nunca guardar o número; reduzir teto não derruba sessão. Escala de réplicas (`/admin/workers/scale`, `IWorkerScaler`, `worker_scale_events`): `WORKER_SCALER_ENABLED` default `false` e só liga após o T25; envs do escalador no `http` e no `worker`; sem retry de `scaleTo`; chave/id nunca em log/evento/resposta. Automático (`WorkerAutoscalerJob`, `worker`/`all`, só com `scalerMode = auto`): +1 pelo `ScaleWorkersUseCase`, nunca reduz, sustentado só pelas amostras do banco (janela recomeça após cada subida), recusa 1×/h por código via lease, sem adoção/intervalo ativo/teto não chama a Render; ocupação exige o coletor, aguardando não.
- Métricas de recursos (sampler no worker sob lease, `ops_metrics_samples` 7 dias, `GET /admin/ops/metrics` super admin, alerta só log): [`docs/ops-metricas.md`](docs/ops-metricas.md). Rota de métricas nunca chama a Render (só as de escala dos workers, cache 30 s/timeout 5 s); sem APM nem `/metrics` público; `OPS_METRICS_SAMPLER_ENABLED`/`RENDER_API_KEY` só na Render.
- Custos da infraestrutura (`/admin/costs` super admin, preços em USD em `platform_settings.infra_costs`, rateio por sessões contratadas com conectadas como 2ª leitura, margem só no painel pelo `PLAN_CATALOG`, P2: job horário `InfraCostSnapshotJob` só no `worker` com `INFRA_COST_SNAPSHOT_ENABLED`, custo por hora, projeção, cotação PTAX; P3: `GET /admin/costs/tenants` com cursor keyset assinado, IA da plataforma por cliente, fechamento mensal congelado em `infra_cost_months` pelo job, `GET /admin/costs/history` 12 meses, nome com `Blurred` flag `costs.tenantName`): [`docs/custos-infraestrutura.md`](docs/custos-infraestrutura.md). Preço de plano nunca no banco/API; nenhuma rota chama a Render; id da Render só em env; leitura lenta = 503 `INFRA_COST_READ_UNAVAILABLE`; cursor inválido = 400, nunca offset; mês fechado só o job grava.
- Uso dos recursos (`/admin/usage` super admin, ranking por contas que usaram, catálogo em `featureUsageCatalog.ts`, contrato em `contracts/feature-usage/`, orçamento de 2 s, uma leitura por processo com fila curta, auditoria `USAGE_METRICS_VIEWED` só na lista de contas; P2: agregado `feature_usage_daily` pelo `FeatureUsageRollupJob` com `FEATURE_USAGE_ROLLUP_ENABLED` só no `worker`, fresco < 45 min senão fonte viva ≤ 90 dias/503, contador fail-open (`chat_send` só `origin PANEL` aceito, Story por corte em `platform_settings`); P3: adoção por produto fonte + entitlement (`featureEligibility.ts`), recorrência `recurringDays` 2/3/5, retenção, visitas de 15 telas (`screenViewCatalog.ts`, `POST /usage/page-views` idempotente por dia, super admin não grava), aba Telas): [`docs/uso-dos-recursos.md`](docs/uso-dos-recursos.md). Sem soma de usos entre recursos; nunca ler conteúdo (só `meta.completed`); instruções em sequência; sem cache em memória; nome da conta só na lista com `usage.tenantName`; mudou o contrato, muda a fixture; nunca rodar a API local contra produção (grava o corte).
- Segurança do login (bloqueio 3/h por e-mail e 10/h por IP, Turnstile, código por e-mail só no login suspeito e após a senha certa, `LOGIN_GUARD_MODE`/`LOGIN_EMAIL_OTP`): [`docs/seguranca-login.md`](docs/seguranca-login.md). Erro sempre genérico; falha sem userId; IP só via `resolveClientIp` (`request.ip`, nunca `cf-connecting-ip`); tentativa reservada antes do bcrypt; site key do Turnstile vem da API; ticket/código nunca em storage.
- Recuperação de senha ("Esqueci minha senha": `/auth/password/*`, link de uso único 1 h, `password_reset_requests`, teto 3/h por e-mail e 10/h por IP, template `RESET_PASSWORD` da central): [`docs/recuperacao-de-senha.md`](docs/recuperacao-de-senha.md). Resposta sempre 202; e-mail sem `await`; só hash do token; token no corpo, nunca na URL da API; reset revoga refresh tokens; nunca reusar `UserInvite`/`SET_PASSWORD`.
- Login: compra, primeiro acesso, vídeo e botão flutuante de suporte (`features/platformLinks/links.ts`, slugs `comprar-login`/`suporte`, fachada do YouTube, `features/supportChat/`): [`docs/login-apresentacao.md`](docs/login-apresentacao.md). Compra/suporte só via `/redirect/<slug>`; iframe só após o clique; tela com ação fixa no canto inferior direito entra em `SUPPORT_CHAT_HIDDEN_PATHS`/`RAISED_PATHS`.
- Assinatura no painel (`/settings/subscription`, `GET /subscription`, hook tolerante a suspenso, redirect `TENANT_SUSPENDED`): [`docs/assinatura.md`](docs/assinatura.md). Sem preço, sem checkout próprio, sem chamada à central; `tenantAnyStatusHook` só nessa rota.
- Vitrine de planos no painel (`/plans`, catálogo de vitrine, o que não fazer): [`docs/planos.md`](docs/planos.md). Preço é texto de marketing em `features/plans/catalog.ts`; nunca no banco.
- Tutoriais (`/affiliates/tutorials`, vitrine de videoaulas YouTube, progresso só no navegador, retomada por `postMessage` sem script externo): [`docs/tutoriais.md`](docs/tutoriais.md). Aula nova = linha em `catalog.ts` + texto em `strings.ts`; `id` nunca muda; sem API nem `iframe_api`.
- Navegação por produtos no painel (menu em acordeão, `buildNavigation`, `strings.ts`, estado `navigation.expandedProducts`, sessão é do tenant e não do produto): [`docs/navegacao-produtos.md`](docs/navegacao-produtos.md). Rota nova sem item no modelo, rótulo fora de `strings.ts` e produto fora de `docs/produto-roadmap.md` não entram.

###

## agentbrowser e outras skills estao em .agents/skills

### ANALISAR USO
- https://developers.cloudflare.com/tunnel/
- Para proteger links e dominio contra crawlers.

## MODELO INSPIRACAO MERCADO LIVRE PARA BACKEND

pode usar o url: https://github.com/Afilimax/mercado-livre-provider
https://gist.github.com/JulioBorges/8291d6cf8a32ace8099ce66d9ff26bd1
https://github.com/gabrieldamasse-01/bot-de-automacao
https://botdoafiliado.com/blog/api-de-afiliados-do-mercado-livre/
https://github.com/Raskinkamar/geralink-afiliado-mercadolivre

Cupons: https://kit.otechlead.cloud/modulo-cupons

Obs: para entender como a copysync deve buscar no ML

## MODELO INSPIRACAO SHOPEE PARA BACKEND
https://github.com/congminh1254/shopee-sdk
https://github.com/nsiregar/shpee

## BANCO DE DADOS (SOMENTE LEITURA)

- ACESSO(SOMENTE LEITURA): postgresql://db_copysync_postgres_w398_user:kIYdm8peuBIDHFiZx1XY0IHf5lwH5UrZ@dpg-dbfnlc142hec73eo7ua0-a.oregon-postgres.render.com/db_copysync_postgres_w398

- NUNCA DEVE ALTERAR DADOS DO BANCO SEM AUTORIZACAO CLARA E PRÉVIA.

### USE MCP's
- Sempre que necessário use o MCP apropriado se facilitar e melhorar a execução das tarefas.

- APY KEY RENDER AGENT JUST READ ALWAYS
RENDER_API_KEY_AGENT=rnd_u3JKeoGLi9lcb0SReEtxUZcMa79v

### SUBAGENTS

- Use subagents o máximo possível.

### SEMPRE UTILIZE AS SKILLS COM SUB AGENTS

- use as skills disponiveis em .agents.
- Podes usar o agent browser para verificar se o visual do layout ficou certo.
- copywritten para bons textos.
- ui/ux max para melhores telas.
- Use sempre Tooltip Libraries para melhorar a acessibilidade de forma clean, e moderna.
- Sempre verifique se i18n está coberto em toda implementação verificada e implementada.
- Use agent browser para verificar se o resultado está coerente e profissional como solicitado.

### SEMPRE ATUALIZAR O PACKAGE JSON

- Sempre atualizar o package json e manifest, com a nova versão a cada alteração do projeto, sempre respeitando as normas internacinais de controle de versão.

### TODA NOVA FEATURE E TODA MANUTENÇÃO:

- Deve ser implementada como projeto white label, todos os termos, nomes de funções e etc, devem usar nomes claros dos recursos, evitando no nome do app.
- Deve obrigatóriamente ser compatível com o sistema i18n implantado no projeto.
- Deve obrigatóriamente ser compatível com os modos: sistema, claro e escuro.
- **Persistência contra reload**: estado de trabalho de toda tela (rascunho de formulário, passo e
  escolhas de assistente, filtros, item aberto) usa `usePersistedState` (`app/src/hooks/`), escopo
  `tab` por padrão (`device` quando precisa sobreviver a sair do navegador no celular), e é limpo ao concluir o fluxo. Dado do servidor é recarregado pelo id, nunca
  salvo. Ver [`docs/padrao-ui-painel.md`](docs/padrao-ui-painel.md), seção "Persistência".
- **Privacidade desde o planejamento**: toda tela que mostre dado sensível (nome, foto, número,
  texto de cliente/grupo/produto) nasce com flags de borrar em `app/src/features/privacy/privacyFlags.ts`
  (uma por tipo de dado) e aplica `Blurred`/`useBlur` nos pontos de exibição. Sem isso a tela não
  está pronta. Ver [`docs/padrao-ui-painel.md`](docs/padrao-ui-painel.md), seção "Privacidade".
- Deve obrigatóriamente ser documentado de forma adequado no projeto, para futuros processos terem conhecimento e saber o que fazer e o que não fazer.
- Deve obrigatóriamente sempre tentar economizar caracteres nos processos, para não travar os terminais e não extrapolar limites de prompts.

### Estrutura principal

- **API REST** em `api/`
  - **Fastify**
  - **TypeScript**
  - **Prisma ORM**
  - **PostgreSQL**
  - preparada para deploy na **Render**

- **Painel Admin** em `app/`
  - **React**
  - **Vite**
  - **Material-UI**
  - **Axios**

- **Scripts utilitários** em `scripts/`
  - **Python**

- **Extensão Chrome** em `extension/` — webpack + TypeScript; doc em [`docs/extensao-navegador.md`](docs/extensao-navegador.md); build de produção, chaves do CRX e publicação na Web Store em [`docs/extensao-publicacao-chrome-web-store.md`](docs/extensao-publicacao-chrome-web-store.md). Chave privada só em `extension/.keys/` (fora do git); trocar a chave troca o ID

### MCP (Cursor — desenvolvimento local)

Integração com Model Context Protocol (Postgres read-only, Stripe, GitHub, Render, Context7). Secrets no **macOS Keychain** — nunca no git.

- **Documentação completa:** [`.cursor/MCP_SETUP.md`](.cursor/MCP_SETUP.md)
- **Config do projeto:** [`.cursor/mcp.json`](.cursor/mcp.json)
- **Instalação dos scripts:** `.cursor/scripts/mcp/install-mcp-scripts.sh`
- **Abrir o IDE com MCP:** `cursor-waioprime` ou `cw` (após cadastrar secrets)

---

# 1. Visão de produto

A plataforma deve ser construída para permitir que o usuário final consiga:

- criar **chatbots**
- montar **automações**
- configurar **assistentes de IA**
- conectar fluxos usando **blocos visuais**
- operar sem necessidade de programação
- monitorar **conversas e desempenho em tempo real**
- identificar gargalos operacionais
- escalar com base em métricas e dados, não por achismo

## Direção funcional

A arquitetura deve suportar progressivamente:

- múltiplas sessões por tenant
- campanhas e envios automatizados
- atendimento humano + IA
- fluxos conversacionais por blocos
- automações orientadas a eventos
- integrações externas
- métricas por tenant, sessão, fluxo, campanha e operador
- observabilidade operacional e analítica

---

# 2. Objetivo arquitetural

A arquitetura inicial deve ser um **monólito modular por aplicação**, dentro de um monorepo.

## Regras

- não criar microserviços agora
- separar responsabilidades entre `api/`, `app/` e `scripts/`
- manter baixo acoplamento
- preparar extração futura de módulos se houver necessidade real
- preservar consistência entre backend e frontend

## Aplicações do monorepo

### `api/`
Responsável por:
- autenticação
- multi-tenancy
- sessões
- mensageria
- contatos
- campanhas
- automações
- flows
- assistentes
- métricas
- integrações

### `app/`
Responsável por:
- interface administrativa
- gestão de tenants
- gestão de sessões
- visualização de mensagens
- construtor visual de fluxos
- dashboards e métricas
- configuração de automações e assistentes

### `scripts/`
Responsável por:
- utilitários de manutenção
- migração/importação
- saneamento de dados
- apoio operacional
- tarefas específicas offline

---

# 3. Stack obrigatória

## Backend
- **Fastify**
- **TypeScript**
- **Prisma ORM**
- **PostgreSQL**

## Frontend
- **React**
- **Vite**
- **Material-UI**
- **Axios**

## Scripts
- **Python**

---

# 4. Estrutura do repositório

```txt
/
  api/
  app/
  scripts/
  AGENTS.md
  .github/
    copilot-instructions.md
````

---

# 5. Estrutura obrigatória da API

```txt
api/
  src/
    app/
      app.ts
      server.ts
      routes.ts

    modules/
      auth/
        domain/
        application/
        infrastructure/
        presentation/

      tenants/
        domain/
        application/
        infrastructure/
        presentation/

      users/
        domain/
        application/
        infrastructure/
        presentation/

      sessions/
        domain/
        application/
        infrastructure/
        presentation/

      messaging/
        domain/
        application/
        infrastructure/
          engines/
            baileys/
        presentation/

      contacts/
        domain/
        application/
        infrastructure/
        presentation/

      campaigns/
        domain/
        application/
        infrastructure/
        presentation/

      inbox/
        domain/
        application/
        infrastructure/
        presentation/

      integrations/
        domain/
        application/
        infrastructure/
        presentation/

      automation/
        domain/
        application/
        infrastructure/
        presentation/

      chatbots/
        domain/
        application/
        infrastructure/
        presentation/

      assistants/
        domain/
        application/
        infrastructure/
        presentation/

      flows/
        domain/
        application/
        infrastructure/
        presentation/

      metrics/
        domain/
        application/
        infrastructure/
        presentation/

    shared/
      config/
      core/
      database/
      errors/
      events/
      http/
      logger/
      types/
      utils/

  prisma/
    schema.prisma
    migrations/
    seed.ts
```

---

# 6. Estrutura recomendada do painel

```txt
app/
  src/
    app/
    pages/
    features/
      auth/
      tenants/
      sessions/
      messaging/
      contacts/
      campaigns/
      automation/
      chatbots/
      assistants/
      flows/
      metrics/
    components/
    services/
    hooks/
    contexts/
    routes/
    theme/
    utils/
    types/
```

## Regras do painel

* organizar por feature
* evitar lógica de negócio pesada em componentes
* separar serviços HTTP
* usar Axios centralizado
* usar Material-UI com consistência visual
* preparar a UI para dashboards, builders e métricas
* evitar acoplamento do painel à estrutura interna do banco
* **recursos de grupo só aparecem em conversa de grupo**: participantes, "Ver todos",
  download automático de mídia e "Sair do grupo" ficam sob `{isGroup && (…)}` em
  `ConversationDetailsPanel`. Conversa de contato não renderiza seção de grupo vazia
* dados sensíveis paginam no servidor: o front envia apenas o cursor assinado, nunca
  `limit`/`offset` — ver `api/src/shared/http/pagination/OpaqueCursor.ts`
* estilos globais injetados por código levam `data-app`, senão o `DomGuardian` os
  remove como injeção de extensão
* componentes de interface padronizados em [`docs/padrao-ui-painel.md`](docs/padrao-ui-painel.md):
  liga/desliga = `<Switch>` (estilo iOS vem do tema, nunca por tela); faixa min–max =
  `RangeSlider`; cooldown = `CooldownBar`. Caso coberto ali não ganha componente novo
* ícones: Lucide (`lucide-react`) sempre via `AppIcon` com token de tamanho (`inline` = 1.25em
  ao lado de texto; `sm`/`md`/`lg` isolado). Sem emoji como ícone de interface. Ver
  [`docs/padrao-icones.md`](docs/padrao-icones.md)
* contagem regressiva / cooldown com horário vindo da API: `CooldownBar` (`app/src/components/`)
  com o relógio `serverNow()` (`services/serverClock.ts`, alimentado pelo header `X-Server-Time`).
  Nunca `Date.now()` contra horário do servidor nem `setInterval` acumulando ticks
* upload de arquivo só por `chunkedUpload` (partes de 8 MiB, retomável) — ver
  `docs/chat-midias-anexos.md`

---

# 7. Estrutura recomendada de scripts

```txt
scripts/
  maintenance/
  imports/
  exports/
  diagnostics/
  migrations/
  helpers/
```

## Regras dos scripts

* scripts Python não devem conter regra central do produto
* scripts são auxiliares, não substituem a API
* scripts não podem virar fonte primária de fluxo operacional
* todo script deve ter objetivo claro e delimitado

---

# 8. Responsabilidade de cada camada da API

## Domain

Pode conter:

* entidades
* value objects
* enums
* contratos
* regras puras — quando a regra não pertence a uma entidade específica, fica em
  `domain/services/` como **função pura** (ex.: `chat/domain/services/diffRemoteState.ts`,
  que decide o que muda ao espelhar estado vindo de outro aparelho). Sem classe, sem
  estado, sem dependência: é o que permite testar a regra sem banco. O contrato do
  repositório importa os tipos desse módulo, nunca o contrário

Não pode conter:

* Fastify
* Prisma
* Baileys
* HTTP
* detalhes de banco

## Application

Pode conter:

* use cases
* DTOs
* interfaces
* orquestração de fluxo

Não pode conter:

* Fastify request/reply
* Prisma direto
* engine concreta

## Infrastructure

Pode conter:

* Prisma repositories
* adapters
* providers
* implementações externas
* mappers
* ffmpeg/ffprobe — só na infra do módulo `media`, via `spawn` com array, sem shell

## Presentation

Pode conter:

* controllers
* routes
* schemas de validação
* presenters
* handlers HTTP do Fastify

---

# 9. Regra central da mensageria

O sistema não pode depender diretamente do Baileys fora do adapter.

É proibido:

* rota Fastify chamar Baileys
* controller chamar Baileys
* use case usar tipo interno do Baileys
* domínio conhecer evento cru da lib

O Baileys deve ficar isolado em:

```txt
api/src/modules/messaging/infrastructure/engines/baileys/
```

Mídia enviada pelo painel é gravada `PENDING` com id externo pré-gerado **antes** do envio
(o eco é reconhecido por esse id) — ver `docs/chat-midias-anexos.md`.

---

# 10. Porta principal do motor

Criar uma interface principal, como `MessagingEngine`, representando apenas capacidades de produto.

## Capacidades essenciais

* iniciar sessão
* conectar
* desconectar
* obter status
* enviar texto
* enviar mídia
* receber mensagem
* receber QR
* receber pairing code
* logout
* reconectar

## Exemplo conceitual

```ts
export interface MessagingEngine {
  createSession(input: CreateSessionInput): Promise<void>;
  connectSession(sessionId: string): Promise<ConnectSessionResult>;
  disconnectSession(sessionId: string): Promise<void>;
  reconnectSession(sessionId: string): Promise<void>;
  logoutSession(sessionId: string): Promise<void>;
  getSessionStatus(sessionId: string): Promise<MessagingSessionStatus>;
  sendTextMessage(input: SendTextMessageInput): Promise<SendMessageResult>;
  sendMediaMessage(input: SendMediaMessageInput): Promise<SendMessageResult>;
}
```

---

# 11. Guia de adapters para troca futura de engine

## Regras

Toda engine futura deve ficar atrás da mesma porta principal.

### Adapters esperados

* `BaileysMessagingEngineAdapter`
* `WppConnectMessagingEngineAdapter`
* `WhatsmeowMessagingEngineAdapter`

### O adapter deve

* encapsular a lib
* traduzir eventos
* traduzir erros
* mapear payloads
* impedir vazamento de tipos internos

### O adapter não deve

* conter regra de negócio
* conter autorização
* conter resposta HTTP
* decidir fluxo de produto

### Factory

Criar `MessagingEngineFactory` para permitir troca por config.

---

# 12. Eventos internos padronizados

Criar contrato interno estável.

```ts
export type InternalMessagingEvent =
  | { type: 'SESSION_CREATED'; sessionId: string; tenantId: string }
  | { type: 'SESSION_CONNECTING'; sessionId: string; tenantId: string }
  | { type: 'SESSION_CONNECTED'; sessionId: string; tenantId: string }
  | { type: 'SESSION_DISCONNECTED'; sessionId: string; tenantId: string; reason?: string }
  | { type: 'SESSION_QR_UPDATED'; sessionId: string; tenantId: string; qrCode: string }
  | { type: 'SESSION_PAIRING_CODE_UPDATED'; sessionId: string; tenantId: string; pairingCode: string }
  | { type: 'MESSAGE_RECEIVED'; sessionId: string; tenantId: string; from: string; body: string; raw?: unknown }
  | { type: 'MESSAGE_SENT'; sessionId: string; tenantId: string; messageId: string }
  | { type: 'MESSAGE_DELIVERED'; sessionId: string; tenantId: string; messageId: string }
  | { type: 'MESSAGE_FAILED'; sessionId: string; tenantId: string; reason: string };
```

## Regras

* o restante do sistema só pode consumir eventos internos
* incluir `tenantId` e `sessionId` quando aplicável
* não depender de payload cru da engine

---

# 13. Tradução de erros

Nunca deixar erro cru da engine subir para a API.

## Traduzir para erros internos

* `SESSION_EXPIRED`
* `PAIRING_FAILED`
* `ENGINE_TEMPORARILY_UNAVAILABLE`
* `RECOVERABLE_CONNECTION_ERROR`
* `SESSION_NOT_FOUND`
* `SESSION_ALREADY_CONNECTED`
* `SESSION_NOT_CONNECTED`
* `MESSAGE_SEND_FAILED`
* `ENGINE_NOT_READY`
* `INVALID_SESSION_STATE`

## Erros de mídia e upload (`shared/errors/internal/MediaErrors.ts`)

* `MEDIA_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `MEDIA_PROCESSING_FAILED` (422),
  `MEDIA_PROCESSOR_UNAVAILABLE` (503)
* `UPLOAD_NOT_FOUND` (404), `UPLOAD_INCOMPLETE` (409), `UPLOAD_IN_PROGRESS` (409),
  `INSUFFICIENT_STORAGE` (507)

---

# 14. Regras específicas do Fastify

## Usar Fastify corretamente

* handlers finos
* validação por schema
* plugins bem separados
* decorators apenas quando realmente fizer sentido
* não transformar Fastify em Express disfarçado

* hook `onSend` **nunca é `async`**: só a assinatura síncrona `(req, reply, payload, done)`
  (`app/onSendHooks.ts`). Com `onSend` async, `reply.send()` devolve antes de escrever e
  `reply.sent`/`headersSent` ficam false: handler async que envia sem `return reply` (o
  formato das rotas do projeto) envia duas vezes, e hook que respondeu é seguido pelo handler.
  A 2ª escrita lança `ERR_HTTP_HEADERS_SENT` em promise → rejeição não tratada → processo cai.
  Incidente 2026-10-27: 2º hook async derrubou a API em loop em toda requisição
* hook async (`onRequest`/`preHandler`) que responde: `return reply.code(…).send(…)` ou lançar
  `AppError`. Nunca `send` + `return;`

## É proibido

* lógica de negócio no handler
* acesso direto ao Prisma em route handler
* montar arquivos gigantes de rotas
* ignorar tipagem do Fastify

## Direção

* rotas por módulo
* controllers/handlers específicos
* validação previsível
* respostas consistentes

---

# 15. Regras específicas do Prisma

## Regras

* Prisma só na infraestrutura
* use case não importa `@prisma/client`
* domain não depende de model Prisma
* controller/handler não acessa Prisma

## Repositórios por domínio

* `PrismaUserRepository`
* `PrismaTenantRepository`
* `PrismaSessionRepository`
* `PrismaMessageRepository`

## Não retornar model Prisma diretamente

Mapear sempre para estruturas internas.

## Multi-tenancy

Toda entidade tenant-aware deve ter `tenantId`.

---

# 16. Convenções de migrations

## Regras

* migrations versionadas e descritivas
* nunca editar migration já aplicada em produção
* usar evolução incremental
* não usar `db push` como fluxo principal
* revisar índices e unicidade em cada mudança relevante

## Exemplos de nomes

* `create-tenants-users-sessions`
* `add-session-auth-state`
* `create-messages-and-contacts`
* `add-flows-and-automation-foundation`
* `create-metrics-events`

---

# 17. Padrão de DTO / Presenter / Repository / Prisma Mapper

## DTO

* entrada e saída explícitas
* não usar entidade como payload HTTP
* não usar model Prisma como DTO

## Presenter

* pertence à presentation
* transforma saída do use case em resposta HTTP
* não contém regra de negócio

## Repository

* contrato de persistência
* implementação na infraestrutura
* não expor Prisma para application

## Prisma Mapper

* converte Prisma ↔ domínio / estrutura interna
* evita mapping espalhado
* exemplos:

  * `PrismaSessionMapper`
  * `PrismaMessageMapper`

---

# 18. Padrão de controllers / handlers

## Devem

* validar entrada
* chamar use case
* usar presenter
* traduzir erro para HTTP

## Não devem

* conter regra de negócio
* acessar Prisma
* acessar engine concreta

---

# 19. Padrão de use cases

## Devem

* representar uma ação de negócio
* ser pequenos e coesos
* depender de interfaces
* ter input/output explícitos

## Não devem

* depender de Fastify
* depender de Prisma direto
* depender de engine concreta

---

# 20. Autenticação e tenant context

## Recursos

* login
* access token
* refresh token
* middleware/auth hook
* tenant context

## Regras

* não consultar senha a cada request
* toda operação tenant-aware deve carregar contexto válido
* tokens devem permitir resolução consistente do contexto

---

# 21. Entidades iniciais esperadas

## Base inicial

* `Tenant`
* `User`
* `UserTenant`
* `Session`
* `SessionAuthState`
* `Message`
* `Contact`
* `Campaign`
* `CampaignMessage`
* `AuditLog`

## Evolução futura

* `Flow`
* `FlowNode`
* `FlowEdge`
* `Automation`
* `Assistant`
* `ConversationMetric`
* `ExecutionMetric`
* `EventLog`

---

# 22. Observabilidade, métricas e operação

A arquitetura deve permitir evolução para métricas em tempo real.

## Medições futuras

* volume de mensagens por tenant
* volume por sessão
* taxa de entrega
* falhas
* tempo de resposta
* gargalos
* throughput por fluxo
* desempenho de chatbot
* desempenho de assistente de IA
* conversões por automação
* métricas por bloco/fluxo

## Operação mínima

* `GET /health`
* logs estruturados
* tratamento global de erros
* config centralizada
* startup resiliente
* shutdown gracioso
* nenhum boot escreve em massa no banco sem flag (`api/.env` aponta para produção) —
  ex.: `MEDIA_PENDING_RECOVERY_ENABLED`, ligada só na Render
* migrations rodam no boot do container: `CMD pnpm start:migrate` no `api/Dockerfile`
  (`prisma migrate deploy` com retry → servidor). Nunca trocar o `CMD` por `node dist/app/server.js`
  nem depender de Pre-Deploy Command no painel da Render. Local: nunca rodar `start:migrate`/
  `prisma:deploy` fora da Render (`api/.env` = produção)

---

# 23. Branch / release

## Branches principais

* `main`
* `develop`
* `release/x.y.z`
* `feature/nome-da-feature`
* `fix/nome-do-fix`
* `hotfix/x.y.z`
* `chore/nome`

## Regras

* nunca desenvolver em `main`
* toda feature nasce de branch própria
* release recebe só estabilização
* hotfix sai de `main` e depois volta para `develop`

---

# 24. Convenções de commits

## Formato

```txt
type(scope): descrição curta
```

## Tipos

* `feat`
* `fix`
* `refactor`
* `perf`
* `chore`
* `docs`
* `test`
* `build`
* `ci`

## Exemplos

* `feat(auth): adiciona refresh token`
* `feat(sessions): cria conexão de sessão`
* `fix(metrics): corrige agregação por tenant`

---

# 25. Regras para o Copilot não quebrar a arquitetura

## Proibido

* chamar Prisma em handler/controller
* chamar Baileys fora do adapter
* usar model Prisma em domain
* misturar DTO com entidade
* devolver objeto cru do Prisma no HTTP
* quebrar multi-tenancy
* criar consulta tenant-aware sem `tenantId`
* criar service genérico faz-tudo
* espalhar mapping manual pelo projeto
* colocar lógica forte no componente React
* colocar chamadas Axios direto em qualquer componente sem organização

## Sempre fazer

* respeitar módulos
* usar interfaces quando necessário
* criar use cases explícitos
* criar presenter quando a resposta exigir
* usar repository por domínio
* usar mapper para Prisma ↔ domínio
* manter separação backend/frontend/scripts

---

# 26. Anti-padrões proibidos

## Backend

* microserviços prematuros
* handler gordo
* use case gigante
* repository genérico para tudo
* domínio acoplado a Prisma
* domínio acoplado a Fastify
* domínio acoplado ao Baileys

## Banco

* `db push` como fluxo principal
* editar migration aplicada
* consulta sem filtro de tenant
* salvar tudo em JSON sem necessidade

## Frontend

* componente gigante com regra demais
* chamada HTTP espalhada
* estado global desorganizado
* acoplamento visual com payload cru da API

## Operação

* depender de memória para persistência crítica
* depender de arquivo local para auth state
* ignorar restart/reconexão
* não ter healthcheck
* não ter logging

---

# 27. Convenções de nomenclatura

## Sufixos

* `UseCase`
* `Repository`
* `Adapter`
* `Controller`
* `Mapper`
* `Factory`
* `Presenter`

## Evitar

* `Helper`
* `Manager`
* `CommonService`
* `UtilsService`

---

# 28. Estratégia de construção por fases

## Fase 1 — Base

* Fastify + TypeScript
* Prisma + PostgreSQL
* config centralizada
* estrutura modular
* migrations iniciais
* healthcheck
* tratamento global de erros
* autenticação inicial
* tenant context

## Fase 2 — Sessões

* criação de sessão
* conexão
* persistência de estado
* status
* QR
* pairing code
* logout
* reconexão

## Fase 3 — Mensageria

* envio de texto
* envio de mídia
* recebimento
* persistência
* eventos internos

## Fase 4 — Painel Admin

* autenticação
* gestão de sessões
* listagem de mensagens
* base visual do painel
* integração com API

## Fase 5 — Flows, automações e IA

* base de flows por blocos
* automações
* assistentes
* execução orientada a eventos

## Fase 6 — Métricas e robustez

* retries
* reconexão automática
* auditoria
* coleta de métricas
* dashboards em tempo real

---

# 29. Ordem obrigatória de trabalho

1. propor estrutura inicial do monorepo
2. propor estrutura da `api/`
3. propor schema inicial do Prisma
4. definir contratos/interfaces centrais
5. definir eventos internos
6. definir erros internos
7. criar base da API
8. implementar autenticação e tenant context
9. implementar sessions
10. implementar messaging
11. criar base do app
12. preparar evolução para flows / automation / assistants / metrics

---

# 30. Regra final

Sempre priorizar:

* clareza
* modularidade
* baixo acoplamento
* multi-tenancy
* evolutividade
* estabilidade operacional
* simplicidade suficiente
* código pronto para produção incremental
* suporte futuro a chatbots, automações, assistentes de IA, builders em blocos e métricas em tempo real

---

# 31. Fluxo Git e Versionamento (OBRIGATÓRIO)

## 31.1 Estrutura de Branches

```
feature/* → develop → release/* → main (tag vX.Y.Z)
```

**Regras imutáveis:**

* `main`: apenas código em produção (protegida, nunca desenvolvimento direto)
* `develop`: integração contínua de features
* `feature/*`: desenvolvimento de novas funcionalidades
* `release/*`: preparação e estabilização de versão
* `hotfix/*`: correções urgentes em produção
* `fix/*`: correções pontuais em develop
* `chore/*`: tarefas de manutenção, infra, deps

## 31.2 Workflow de Desenvolvimento

### Feature Development

1. Criar branch: `feature/nome-descritivo` a partir de `develop`
2. Desenvolver: commits atômicos e descritivos
3. Build + verificação: `tsc --noEmit` na `api/` e `app/`
4. PR para develop: código revisado antes do merge
5. Merge: preservar histórico limpo

### Release Process

1. Criar release: `release/vX.Y.Z` a partir de `develop`
2. Estabilização: apenas bugfixes, sem features novas
3. Atualizar versão nos `package.json` de `api/` e `app/` → campo `"version": "X.Y.Z"`
4. Atualizar `CHANGELOG.md` com a seção `[X.Y.Z]`
5. QA final: smoke test completo
6. Merge em `main` via PR → criar TAG `vX.Y.Z`
7. Merge back: `main` → `develop` para sincronizar

### Hotfix

1. Criar hotfix: `hotfix/vX.Y.Z+1` a partir de `main`
2. Corrigir: mudança mínima e cirúrgica
3. Atualizar `package.json` + `CHANGELOG.md`
4. Merge em `main` → TAG `vX.Y.Z+1`
5. Merge back: `main` → `develop`

## 31.3 Versionamento Semântico

Seguir **SemVer** (X.Y.Z):

* **X (Major)**: quebra de compatibilidade, refactor arquitetural, mudança de contrato
* **Y (Minor)**: novas funcionalidades, backward-compatible
* **Z (Patch)**: correções de bugs, melhorias sem impacto funcional

**Versão vive em:**

* `api/package.json` → campo `"version"`
* `app/package.json` → campo `"version"`
* `api/CHANGELOG.md` → seção `[X.Y.Z]`
* TAG Git no `main` → `vX.Y.Z`

**NUNCA:**

* Usar nome de branch como versão (ex: branch `v0.11.0`)
* Versionar sem TAG no `main`
* Criar TAG fora do `main`
* Alterar `package.json` de versão sem atualizar o `CHANGELOG.md`

---

# 32. Documentação de Feature (OBRIGATÓRIO)

Toda `feature/*` significativa DEVE ser documentada no `CHANGELOG.md` antes do merge em `develop`.

## Template de entrada no CHANGELOG

```markdown
## [Unreleased]

### Added / Fixed / Changed / Removed

#### Módulo impactado (api/ ou app/)

- **`NomeDoArquivo.ts`** — descrição objetiva do que foi adicionado/corrigido e por quê
- **`OutroArquivo.tsx`** — idem
```

## Regras

* Toda entrada deve referenciar os arquivos afetados
* Descrever o problema e a solução, não apenas "foi ajustado"
* Entradas de `Added`, `Fixed`, `Changed` e `Removed` são separadas por tipo
* Cada feature deve ter escopo de módulo identificado (`auth`, `sessions`, `messaging`, `chat`, `contacts`, etc.)

---

# 33. Documentação de Release (OBRIGATÓRIO)

Toda `release/vX.Y.Z` DEVE ter sua seção própria no `CHANGELOG.md`.

## Template de seção de release

```markdown
## [X.Y.Z] — YYYY-MM-DD — Título descritivo da release

### Added

#### Backend — [descrição do conjunto de features]

- **`Arquivo.ts`** — o quê e por quê

#### Frontend — [descrição]

- **`Componente.tsx`** — o quê e por quê

### Fixed

- **`Arquivo.ts`** — bug corrigido e causa raiz

### Changed

- **`Arquivo.ts`** — o que mudou e impacto

### Breaking Changes (se houver)

- Descrever claramente qualquer mudança de contrato de API, schema Prisma ou evento interno
- Indicar migração necessária (ex: nova migration Prisma)
```

## Regras

* Seção criada junto com a branch `release/vX.Y.Z`
* Atualizada durante estabilização
* Congelada ao criar a TAG
* Somente features/fixes já em `develop` podem entrar
* Breaking changes documentados com plano de migração

---

# 34. Padrão de Commits

**Formato**: `tipo(escopo): descrição curta`

**Tipos:**

* `feat`: nova funcionalidade
* `fix`: correção de bug
* `refactor`: refatoração sem impacto funcional
* `chore`: tarefas de manutenção (deps, build, infra)
* `docs`: documentação
* `perf`: melhoria de performance
* `test`: testes
* `build`: configuração de build/CI
* `ci`: pipelines e deploy

**Escopos sugeridos:** `auth`, `sessions`, `messaging`, `chat`, `contacts`, `campaigns`, `flows`, `automation`, `assistants`, `metrics`, `app`, `api`, `prisma`, `baileys`

**Exemplos:**

```
feat(chat): adiciona funcionalidade Responder com preview de citação
fix(messaging): corrige crash ao responder mensagem de imagem no Baileys
refactor(sessions): extrai lógica de reconexão para ReconnectSessionUseCase
chore(deps): atualiza @whiskeysockets/baileys para versão X.Y.Z
fix(chat): corrige bloco de resposta sumindo após envio (substituição otimística)
```

**Proibido:**

* `update`, `ajustes`, `fix bug`, `correções diversas`, `WIP`, `teste`
* Commits gigantes que misturam features não relacionadas

---

# 35. Padrão de Pull Requests

**Título**: `[TIPO] Descrição clara do que foi feito`

**Descrição obrigatória:**

```markdown
## O quê

[Descrição do que foi implementado/corrigido]

## Por quê

[Motivo / problema resolvido / issue referenciada]

## Como

[Abordagem técnica resumida: camadas tocadas, padrões usados]

## Impacto

- Módulos: [listar: auth / sessions / messaging / chat / etc.]
- Arquivos principais: [listar]
- Breaking change: [Sim / Não]
- Migration Prisma necessária: [Sim / Não]
- Restart da API necessário: [Sim / Não]

## Checklist

- [ ] `tsc --noEmit` sem erros na `api/`
- [ ] `tsc --noEmit` sem erros na `app/`
- [ ] Smoke test manual passou
- [ ] CHANGELOG.md atualizado
- [ ] Multi-tenancy preservado (consultas tenant-aware têm `tenantId`)
- [ ] Nenhum model Prisma exposto fora da infra
- [ ] Nenhuma chamada Baileys fora do adapter
```

---

# 36. Proibições Absolutas de Versionamento e Processo

1. **Merge em `develop`** sem:
   - Build TypeScript passando (`tsc --noEmit`)
   - Smoke test validado
   - CHANGELOG.md atualizado

2. **Merge em `main`** sem:
   - TAG criada
   - Seção de release no CHANGELOG.md completa
   - QA final aprovado

3. **Criar TAG** fora do `main`

4. **Alterar contrato de API** (request/response HTTP, schema Prisma, evento interno) sem:
   - Atualizar emissor E consumidor
   - Documentar no CHANGELOG.md
   - Criar migration Prisma versionada (se banco impactado)

5. **Chamar Baileys fora do adapter** em `api/src/modules/messaging/infrastructure/engines/baileys/`

6. **Chamar Prisma fora da camada de infraestrutura**

7. **Alterar schema Prisma** sem:
   - Criar migration versionada e descritiva (`prisma migrate dev --name descricao`)
   - Jamais editar migration já aplicada em produção

8. **Criar consulta tenant-aware** sem filtro de `tenantId`

9. **Fazer deploy** de versão sem TAG e sem entrada correspondente no CHANGELOG.md

### SUPORTE CHOPEE:
- Ativar a API no painel de afiliado Shopee
- url: https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091