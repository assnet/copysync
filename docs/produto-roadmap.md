# CopySync — Produto, funcionalidades e planos

Fonte de verdade do **que** o CopySync entrega e **como** é vendido. Toda feature nova deve
caber em um item desta lista (ou propor um novo aqui antes de nascer no código). A arquitetura
que sustenta isso está em [`../AGENTS.md`](../AGENTS.md); o estado do rebranding em
[`rebranding-copysync.md`](rebranding-copysync.md).

Atualizado em 2026-10-13. Nomes de módulo/feature em código seguem o **recurso**, nunca a marca
(white label): ex. `offer-generator`, `group-monitoring`, `link-rotation`.

## Posicionamento

Ferramenta para **afiliados** (Shopee, Mercado Livre, Amazon) que vivem de publicar ofertas em
grupos de WhatsApp/Telegram. O produto escuta grupos de concorrentes, troca o link de afiliado
pelo do cliente, reescreve o texto com IA e reposta nos grupos dele, no horário que ele escolher.

## Funcionalidades

| # | Funcionalidade | O que faz | Módulo sugerido (`api/src/modules/`) | Status |
|---|---|---|---|---|
| 1 | 📱 Conexão WhatsApp | Conecta números do cliente à ferramenta (QR / pairing code) | `sessions`, `messaging` (Baileys) | ✅ existe |
| 2 | ✈️ Conexão Telegram | Conecta conta Telegram para monitorar e postar | `messaging` engine `telegram` ([doc](sessoes-telegram.md)) | 🟡 conexão e limite por plano (api 0.51.0 · app 0.64.0); falta monitorar/disparar por Telegram |
| 3 | 🔑 Credenciais de afiliado | Liga contas Shopee, Mercado Livre, Amazon, Shein e Kabum para gerar links | `integrations/affiliate-credentials` | ✅ (Shein: api 0.78.0 · app 0.95.0 · extensão 3.4.0, só MAX, [doc](afiliado-shein.md); smoke T16 pendente). Desde api 0.81.0 a credencial é obrigatória para gerar oferta, vitrine e story da loja. Kabum (Awin): api 0.105.0 · app 0.128.0, MAX, só super admin ([doc](afiliado-kabum.md)); Magalu e AliExpress planejadas, Pichau e Netshoes só pesquisadas ([doc](marketplaces-pesquisa.md)) |
| 4 | 👀 Monitoramento | Escuta grupos de concorrentes, troca o link pelo do cliente, reposta nos grupos dele | `automation/group-monitoring` (`docs/monitoramento-grupos.md`) | 🟡 WhatsApp, oferta montada e IA prontos; foto oficial no lugar da capturada (PRO/MAX) e marca d'água própria (MAX) em api 0.105.0, só super admin ([doc](imagem-das-ofertas.md)); falta Telegram |
| 5 | 📤 Grupos de disparo | Grupos do cliente que recebem as ofertas | `campaigns/broadcast-groups` | ✅ ([doc](grupos-de-disparo-e-horario.md)) |
| 6 | ⏰ Horário de postagem | Janela de horários em que as ofertas saem | `campaigns/posting-schedule` | ✅ ([doc](grupos-de-disparo-e-horario.md)) |
| 7 | 🤖 Reescrita com IA | Reescreve o texto de cada oferta automaticamente | `assistants` (`docs/ia-provedores.md`) | ✅ gerador e monitoramento (`textMode: AI`) |
| 8 | ⚡ Gerador de ofertas | Cola o link → monta oferta (foto, preço, texto) e dispara | `campaigns/offers` (`docs/gerador-de-ofertas.md`) | ✅ v2: cupom, público-alvo com IA, marcar todos; link sempre do tenant, recriado com a credencial dele a partir de qualquer link do produto (api 0.81.0 · app 0.100.0, `docs/gerador-de-ofertas.md`) |
| 9 | 🔄 Gestor de Links | Um link único que distribui pessoas entre os grupos | `link-rotation` ([doc](rodizio-de-links.md)) | ✅ |
| 10 | 📢 Disparo em massa | O que é postado num grupo é espelhado nos outros | `campaigns/broadcast-mirror` | ⏳ |
| 11 | 📸 Story de oferta | Gera stories de oferta prontos para Instagram | `offer-story` ([doc](story-de-oferta.md)) | ✅ MAX (link sempre do tenant, api 0.81.0) |
| 12 | 🛍️ Site de ofertas | Vitrine pública com as ofertas, para colocar na bio | `storefront` ([doc](pagina-de-ofertas.md)) | ✅ Página de Ofertas (PRO/MAX; link sempre do tenant, api 0.81.0) |
| 13 | 🎓 Conta | Aulas e suporte pelo WhatsApp | `tenants` (entitlements) + conteúdo externo | ⏳ |
| 14 | 👥 Menção a todos | Post em grupo de disparo menciona todos os participantes (menção estruturada; metadata do grupo em cache) | `campaigns/broadcast-mention-all` sobre `sendTextMessage.mentions` | ⏳ (envio com `mentions` ✅ existe) |
| 15 | 🌐 Domínio personalizado | Site de ofertas e Gestor de Links servidos no domínio do cliente (CNAME + TLS automático) | `storefront/custom-domain` | ⏳ |
| 16 | 🎧 Níveis de suporte | Suporte 24/7, prioritário ou exclusivo conforme o plano; só muda fila/SLA, nada no código além do entitlement | `tenants` (entitlement `support_tier`) | ⏳ |
| 17 | 🎯 Caçador de Ofertas | Procura sozinho, no catálogo de comissão da Shein, as ofertas com melhor retorno (comissão × chance de venda), refina com ou sem IA e envia só as melhores para 1 grupo, de tempos em tempos | `campaigns/hunter` ([`cacador-de-ofertas.md`](cacador-de-ofertas.md)) | ✅ prévia só super admin (job desligado até o smoke); MAX |
| 18 | 📇 Saver | Lê os membros dos grupos de WhatsApp do cliente, guarda cada contato uma vez na base da plataforma (vínculo com o grupo, data e hora da extração) e exporta CSV/vCard; tenant só vê contagens | `saver` ([doc](saver.md)) | 🟡 api 0.100.0 · app 0.123.0: API e painel prontos, visível só ao super admin (`SAVER_AUDIENCE`); falta smoke com sessão real e planos na central |
| 19 | 🔥 Aquecedor de Chip | Os números dos assinantes trocam mensagens automáticas só entre si, em ritmo humano e com rampa por dia, para criar histórico de uso em chips novos; pausa sozinho quando há sinal de restrição e avisa por e-mail | `warmer` ([doc](aquecedor-de-chip.md)) | 🟡 api 0.108.0 · app 0.131.0: API, motor e painel prontos; visível só ao super admin (`WARMER_AUDIENCE`) e com o motor desligado (`WARMER_ENGINE_JOB_ENABLED`); falta smoke com ≥ 3 números reais, deploy da central 1.111.0 e ofertas na Cakto |

## Produtos (menu)

Desde app 0.61.0 o painel agrupa as telas por produto ([`navegacao-produtos.md`](navegacao-produtos.md)).
Produto novo nasce aqui antes de entrar no menu. Números referem-se à tabela acima.

| Produto | Status | Funcionalidades |
|---|---|---|
| Afiliados | disponível | 3, 4, 8, 9, 11, 12, 17 |
| CRM & Automação | em breve | chat/atendimento, fluxos por blocos, assistentes de IA (`/chat` já existe, só super admin; ingestão por entitlement `chat_enabled`, ver `chat-ingestao-por-entitlement.md`) |
| Gestor de Grupos | em breve | 5, 10, 14 |
| Saver | disponível só para super admin (audiência) | 18 — planos próprios `SAVER_LITE`/`SAVER_PRO`/`SAVER_MAX` (seção "Planos do Saver"); tagline "Exporte os contatos dos seus grupos" |
| Aquecedor de Chip | disponível só para super admin (audiência) | 19 — planos próprios `WARMER_LITE`/`WARMER_PRO`/`WARMER_MAX` (seção "Planos do Aquecedor") |
| Lotar Grupos | em breve | a definir (entrada de novos membros nos grupos do cliente) |

## Ferramentas operacionais da plataforma

Não são produto nem item de plano: só o super-admin usa, fora do menu dos tenants (seção Plataforma).

| Ferramenta | O que faz | Módulo | Status |
|---|---|---|---|
| Links de redirecionamento | Links curtos da plataforma (`/redirect/<slug>`) para suporte, loja, vídeos e Web Store, com divisão A/B e cliques | `redirect-links` ([doc](redirect-links.md)) | ✅ api 0.67.0 · app 0.85.0 |
| Gestão de workers | Teto de sessões por worker e limiares de alerta pelo painel, sem redeploy (`/admin/workers/settings`); capacidade contratada × instalada (`/admin/workers/capacity`); escala manual de réplicas (`/admin/workers/scale`, desligada por env até o smoke real); subida automática de +1 réplica com `scalerMode = auto` (nunca reduz) | `sessions` ([doc](workers-escala.md)) | 🟡 P4 api 0.85.0 · app 0.104.0 |
| Custos da infraestrutura | Custo mensal por serviço da Render, workspace, sessão e plano, com margem bruta de infraestrutura contra a vitrine (`/admin/costs`); preços editáveis em USD, valores em USD e BRL (`/admin/costs/prices`) | `metrics` ([doc](custos-infraestrutura.md)) | 🟡 P3 api 0.90.0 · app 0.110.0 (P2: custo proporcional ao tempo, projeção, sessão-hora, cotação PTAX; P3: custo por cliente, IA da plataforma, fechamento mensal e histórico) |
| Uso dos recursos | Ranking dos recursos por contas que usaram e por volume, tendência, quebra por plano e contas que mais usam (`/admin/usage`), só super admin | `metrics` ([doc](uso-dos-recursos.md)) | 🟡 P1 api 0.102.0 · app 0.125.0 (só dado existente; P2 agregado diário e P3 adoção/visitas a fazer) |

Sessão (número conectado, item 1) é do tenant: a mesma sessão serve mais de um produto; limite segue
por plano (união entre os produtos ativos). Cada produto tem plano próprio e acesso próprio por tenant
([`acesso-por-produto.md`](acesso-por-produto.md)): `AFFILIATES`, `CHAT` (acompanha Afiliados), `SAVER` e `WARMER`.

## Planos (rascunho 2026-10-13)

Esta tabela é o conjunto de planos do produto **Afiliados**. Cada produto do menu (CRM & Automação,
Gestor de Grupos, Saver, Aquecedor de Chip, Lotar Grupos) terá o seu próprio conjunto de planos, definido quando
o produto nascer; não existe plano global.

Limites são **entitlements por tenant**: devem viver em dado (`Tenant.planSlug` + `TenantEntitlement`,
ver `arquitetura-central-billing.md`), nunca hardcoded em use case. Enforcement no `application` layer, com erro interno
`PLAN_LIMIT_REACHED` (a criar em `shared/errors`). Preço "de/por" é só marketing; o sistema
guarda o plano, não o preço.

| Limite | 🟢 LITE — R$ 97/mês (de 161,90) | 🔵 PRO — R$ 167/mês (de 278,90) ⭐ | 🟣 MAX — R$ 247/mês (de 411,90) |
|---|---|---|---|
| Conexões WhatsApp | 1 | 1 | 2 |
| Conexões Telegram | — | 1 | 2 |
| Grupos monitorados — WhatsApp / Telegram | 1 / — | 2 / 2 | 6 / 6 |
| Grupos de disparo — WhatsApp / Telegram | 5 / — | 10 / 10 | 40 / 40 |
| Disparo em massa | ✅ | ✅ | ✅ |
| Agendamento de horários | ✅ | ✅ | ✅ |
| Gestor de Links — WhatsApp (links · grupos por link) | 1 · 3 | 1 · 5 | 2 · 10 |
| Gestor de Links — Telegram (links · grupos por link) | — | 1 · 5 | 2 · 10 |
| Menção a todos os participantes | — | ✅ | ✅ |
| Marketplaces (Shopee, Amazon, ML) | ✅ | ✅ | ✅ |
| Etiquetas do Mercado Livre vinculadas (principal incluída) | 1 | 2 | 10 |
| Marketplace Shein (sessão pela extensão, aviso de risco) | — | — | ✅ |
| Marketplace Kabum (Awin) — só super admin por ora | — | — | ✅ |
| Marketplaces Magalu e AliExpress — planejados | — | — | ✅ |
| Foto oficial do produto no monitoramento — só super admin por ora | — | ✅ | ✅ |
| Marca d'água própria (logo ou texto) — só super admin por ora | — | — | ✅ (exclusivo) |
| Caçador de Ofertas Shein (ofertas garimpadas por dia, 1 grupo de destino) | — | — | 10/dia (exclusivo) |
| Gerador de ofertas | ✅ | ✅ | ✅ |
| Envio "digitando…" antes da oferta | ✅ | ✅ | ✅ |
| Monitorar numa sessão e disparar em outra do mesmo canal (sessão cruzada) | — | — | ✅ (exclusivo) |
| Site pra bio | — | ✅ | ✅ |
| Domínio personalizado | — | ✅ | ✅ |
| Template Instagram | — | — | ✅ (exclusivo) |
| Suporte | 24/7 | prioritário 24/7 | exclusivo 24/7 |
| Aulas em vídeo | ✅ | ✅ | ✅ |

Reescrita com IA (`ai_rewrite_enabled`) passou a PRO/MAX em 2026-11-10 (LITE `false`; gerador e monitoramento,
trava no `OfferTextComposer`) e aparece na vitrine. Ficam como entitlement interno: limite diário do gerador (`offer_generations_per_day`,
decisão 2026-11-04: LITE 5, PRO 20, MAX ilimitado = `null` explícito no preset).

Versão anterior (Básico/Plus/Pro, R$ 99/169/299) fica substituída por esta. Telegram no
PRO e MAX repete os mesmos limites de grupos do WhatsApp ("monitora 2 + 10 de
envio" por canal).

**Limites por canal** (`tenants/domain/channelLimits.ts`): o canal de uma sessão é a engine
(`baileys` = WhatsApp, `telegram`); o de um grupo é a engine da **sessão dona** (monitorado: sessão do
monitor; disparo: `BroadcastGroup.sessionId`; gerador: sessão do grupo). Chaves: `whatsapp_sessions` /
`telegram_sessions`, `monitored_groups` / `telegram_monitored_groups`, `broadcast_groups` /
`telegram_broadcast_groups` (as sem prefixo são do WhatsApp; não renomear). Presets Telegram: LITE 0/0,
PRO 2/10, MAX 6/40. Gestor de Links (canal = engine da sessão do rodízio): `link_rotations` /
`telegram_link_rotations` e `link_rotation_groups` / `telegram_link_rotation_groups` (Telegram LITE 0/0,
PRO 1/5, MAX 2/10). Cada canal conta e corta sozinho; `PLAN_LIMIT_REACHED` (403) leva `meta.key` do canal.
`cross_session_dispatch` só é exigido com **2+ sessões do mesmo canal**; WhatsApp + Telegram juntos
sempre podem. Nada de chave literal em use case: `channelLimitKey(kind, engine)` / `limitKeyOfChannel`.

**Etiquetas do Mercado Livre** (`mercado_livre_affiliate_tags`, api 0.80.0): LITE 1, PRO 2, MAX 10, principal incluída;
ausente/`null` = **1** (não é ilimitado; `identifierLimitOf`). Não é por canal. Link com etiqueta da conta não
vinculada: com vaga `AFFILIATE_IDENTIFIER_NOT_LINKED` (422), sem vaga `PLAN_LIMIT_REACHED` (403, `meta.key` da chave).
Regra completa: [`integracoes-credenciais-afiliado.md`](integracoes-credenciais-afiliado.md).

### Carga por plano (entrada do estudo de arquitetura)

Base para [`arquitetura-escala.md`](arquitetura-escala.md). Estimativas, não medições.

| Por tenant | LITE | PRO | MAX |
|---|---|---|---|
| Sessões WhatsApp (Baileys) | 1 | 1 | 2 |
| Sessões Telegram (engine leve, Bot API/MTProto) | 0 | 1 | 2 |
| Mensagens de entrada/dia (grupos-fonte × ~150 msg) | ~150 | ~300 | ~900 |
| Posts de saída/dia (ofertas × grupos de disparo; ~20 ofertas/dia) | ~100 | ~200 | ~800 |
| Metadata de grupo em cache | 6 | 12 | 46 |

Mix de referência para 1.000 tenants (50% / 35% / 15%): **1.150 sessões WhatsApp**,
650 Telegram, ~350 mil msgs de entrada/dia, ~300 mil posts/dia (~3,5/s médio, picos 10×
nas janelas agendadas). O gargalo é o **envio em rajada nas janelas de horário**, não a
escuta: fila por sessão com rate limit é obrigatória (item 3.6 do doc de escala).

Chaves de entitlement sugeridas (snake_case, estáveis):
`whatsapp_sessions`, `telegram_sessions`, `monitored_groups`, `broadcast_groups`,
`telegram_monitored_groups`, `telegram_broadcast_groups`,
`offer_generations_per_day` (`null` = ilimitado), `link_rotations`, `link_rotation_groups`,
`telegram_link_rotations`, `telegram_link_rotation_groups`, `ai_rewrite_enabled`,
`offer_story_enabled`, `marketplace_shein_enabled` (MAX; super admin libera por plano em `/admin/plan-entitlements`), `marketplace_kabum_enabled`/`marketplace_magalu_enabled`/`marketplace_aliexpress_enabled` (MAX), `offer_clean_image_enabled` (PRO/MAX), `offer_watermark_enabled` (MAX) — as cinco com flag "Só super admin" ligada de início, `offer_hunter_enabled` (MAX; editável no mesmo admin), `offer_hunter_finds_per_day` (MAX 10; ausente = 0; número editável no mesmo admin), `storefront_enabled`, `enrich_link_only_enabled` (PRO/MAX), `capture_outside_window_enabled` (MAX), `mention_all_enabled`, `custom_domain_enabled`,
`support_tier` (`standard | priority | exclusive`).

Billing: via API central, ver [`arquitetura-central-billing.md`](arquitetura-central-billing.md) (reaproveitar
API central para checkout/assinatura; tenant guarda `billingCustomerId`).

## Planos do Saver (decisões de 2026-11-10, 2026-11-11 e 2026-11-17)

Conjunto próprio do produto Saver (não soma com Afiliados). Slugs na central: `copysync-saver-{lite|pro|max}-{mensal|anual}`.
Chave `saver_*` ausente = **zero/desligado** (nunca ilimitado); ilimitado = JSON `null` explícito no preset.

| Limite | 🟢 SAVER_LITE | 🔵 SAVER_PRO | 🟣 SAVER_MAX |
|---|---|---|---|
| Preço mensal (por mês) | R$ 29,90 | R$ 39,90 | R$ 49,90 |
| Preço anual na Cakto (12x no cartão · à vista) | 12× R$ 23,90 (R$ 286,80) · R$ 231,38 | 12× R$ 32,90 (R$ 394,80) · R$ 318,45 | 12× R$ 39,90 (R$ 478,80) · R$ 386,30 |
| Grupos salvos (`saver_groups`) | 10 | 50 | ilimitado |
| Contatos distintos (`saver_contacts`) | 10.000 | 50.000 | ilimitado |
| Leituras de grupo em 24 h (`saver_group_scans_per_day`) | 20 | 100 | 500 (proteção do número) |
| Atualização diária (`saver_auto_refresh_enabled`) | — | ✅ | ✅ |
| Conexões WhatsApp / Telegram | 1 / 0 | 1 / 0 | 2 / 0 |

Preço é só vitrine (`features/saver/plans/catalog.ts`), nunca no banco. A base de contatos é da plataforma: só o super
admin consulta; o tenant exporta o arquivo dos próprios grupos. Permissões: `ADMIN` tudo; `OPERATOR` vê e extrai, exporta
só se um `ADMIN` liberar. Adiados: aviso de uso responsável (D4), retenção/expurgo (D5). **Bloqueio de venda em escala**:
termos de uso avisando o tenant de que a plataforma guarda os contatos e base legal (LGPD), decisão do dono com apoio
jurídico. Registro completo: `.specs/features/saver/context.md`.

## Planos do Aquecedor (decisões de 2026-12-03)

Conjunto próprio do produto Aquecedor de Chip. Slugs na central: `copysync-warmer-{lite|pro|max}-{mensal|anual}`;
permissões `WARMER_{LITE|PRO|MAX}`. Chave `warmer_*` ausente = **zero** (nunca ilimitado).

| Limite | 🟢 WARMER_LITE | 🔵 WARMER_PRO | 🟣 WARMER_MAX |
|---|---|---|---|
| Preço mensal | R$ 29,90 | R$ 119,00 | R$ 299,00 |
| Preço anual, cobrado de uma vez (equivalente por mês na vitrine) | R$ 238,90 (R$ 19,91) | R$ 1.074,00 (R$ 89,50) | R$ 2.682,00 (R$ 223,50) |
| Números aquecendo (`warmer_numbers`) | 1 | 5 | 15 |
| Conexões WhatsApp / Telegram para os outros produtos | 0 / 0 | 0 / 0 | 0 / 0 |

- **Número extra**: R$ 24,90/mês por número, em qualquer plano. Na v1 o super admin grava `warmer_extra_numbers` no
  tenant (nunca no preset, para sobreviver à renovação); vagas = `warmer_numbers` + `warmer_extra_numbers`.
- **Vaga**: sessão conectada só para aquecer conta em `warmer_numbers`, fora de `whatsapp_sessions`. Sessão já usada em
  Afiliados também pode entrar: segue contando lá e ocupa 1 vaga aqui. Só WhatsApp.
- **Cliente vê**, por número: liga/desliga, vagas, estado, dia e fase. Contadores, pares, nota de saúde, configuração do
  motor e conteúdo são só do super admin.
- Preço é só vitrine, nunca no banco; a vitrine anual mostra o equivalente mensal com o aviso "cobrado anualmente".
- **Audiência inicial**: só super admin, pela flag em `/admin/plan-entitlements` (valor inicial `WARMER_AUDIENCE`). Com ela
  fechada, o produto some do menu e as rotas respondem 404.

**Bloqueiam a venda** (ordem em [`aquecedor-de-chip.md`](aquecedor-de-chip.md#checklist-de-deploy)): deploy da central 1.111.0
(código pronto na branch `hub/copysync-warmer`), ofertas na Cakto e seed com os seis ids; links `/redirect/warmer-*` com as URLs
de pagamento e `WARMER_CHECKOUT_ENABLED`; termo de uso com revisão jurídica (o número do cliente fica visível a outros
assinantes; sem garantia contra bloqueio); `PRODUCT_ACCESS_GATE_MODE=enforce`; smoke com números reais.
Adiados: cobrança do número extra pela central, nota de saúde para o cliente, promover sessão dedicada a completa.
Registro completo: `.specs/features/chip-warmer/context.md`.

## Ordem sugerida de entrega

1. **Credenciais de afiliado** + **Gerador de ofertas** — valor imediato, sem depender de monitoramento.
2. **Grupos de disparo** + **Horário de postagem** + **Disparo em massa** — base de distribuição.
3. **Monitoramento** com troca de link — núcleo do produto, depende de 1 e 2.
4. **Reescrita com IA** — plug no pipeline de 3.
5. **Gestor de Links**, **Story**, **Site de ofertas**, **Domínio personalizado** — diferenciais PRO/MAX (Story só MAX).
5b. **Menção a todos** — depende de `cachedGroupMetadata` com TTL (doc de escala, seção 7).
6. **Telegram** — segundo engine atrás de `MessagingEngine`.
7. **Planos e limites** — pode entrar cedo como tabela, com enforcement crescendo por feature.
8. **Saver** — depois do acesso por produto (`product-access`); produto próprio com planos `SAVER_*`.
9. **Aquecedor de Chip** — depois do acesso por produto: produto e planos `WARMER_*`, sessão dedicada, motor (planejador e
   executor), painel do super admin e tela do cliente (feitos na api 0.108.0 · app 0.131.0); faltam smoke real, central e venda.

## Copy de referência (tela de login e marketing)

- Promessa: *"Suas ofertas de afiliado publicadas no automático."*
- Como: monitora grupos, troca o link pelo seu, reescreve com IA, dispara nos seus grupos.
- Provas: WhatsApp + Telegram · Shopee, Mercado Livre e Amazon · horário programado · Gestor de Links.
