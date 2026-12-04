# Aquecedor de Chip

Os números de WhatsApp dos assinantes trocam mensagens automáticas **só entre si**, em ritmo humano e com volume que
cresce por dia, para criar histórico de uso em chips novos. O cliente só escolhe quais sessões entram; motor, conteúdo e
detalhe de cada troca são do super admin. Produto `WARMER` do [acesso por produto](acesso-por-produto.md), roadmap item 19.
Decisões do dono: `.specs/features/chip-warmer/context.md`.

Estado (api 0.108.3 · app 0.133.0): **API e painel prontos**, testados com engine simulada e Postgres descartável.
**Nada rodou com número real**: os itens do [roteiro de smoke](#roteiro-de-smoke) ainda são hipótese. Nasce visível só ao
super admin e com o motor desligado.

Termo de produto: **sessão**; a sessão ligada no aquecimento é um **número**. Na tela é "possível restrição", nunca "banido":
o WhatsApp não confirma bloqueio.

## Planos e vagas

| Chave | LITE | PRO | MAX |
| --- | --- | --- | --- |
| `warmer_numbers` (números aquecendo) | 1 | 5 | 15 |
| `whatsapp_sessions` / `telegram_sessions` (compartilhadas) | 0 / 0 | 0 / 0 | 0 / 0 |

- `warmer_numbers` é editável por plano em `/admin/plan-entitlements` (inteiro 1–500, sem ilimitado; ver [`acesso-por-produto.md`](acesso-por-produto.md)). Reduzir pausa os ativos além do limite (`pauseExcess`), sem apagar. A vitrine acompanha sozinha: lê o preset gravado por `GET /warmer/plans` (seção Vitrine); `features/warmer/plans/catalog.ts` (1/5/15) é só o padrão enquanto carrega ou se a leitura falhar.
- Vagas = `warmer_numbers` (preset) + `warmer_extra_numbers` (por conta, 0–500, só super admin). Ausente,
  `null` ou inválido = **0**; nunca ilimitado. Conta **sem o produto ativo = 0 vagas**, também para o super admin: não há
  modo piloto como no Saver.
- **Liberar conta** (`/admin/warmer/numbers`, botão de mesmo nome): libera, troca o plano, dá números extras ou suspende. Usa
  `PUT /admin/tenants/:tenantId/products/WARMER` + `extra-numbers`. A liberação grava `source = ADMIN`, sem prazo: a cobrança não
  corta depois, só alguém suspendendo. Por isso, não trocar por aqui o plano de conta que paga.
- O extra fica fora dos presets de propósito: a sincronização do plano só grava as chaves do preset, e assim ele sobrevive à
  renovação. É cobrança manual (R$ 24,90/mês); a central não vende quantidade.
- Sessões 0 explícitas no preset: no merge entre produtos vale o maior, então quem tem Afiliados não perde sessão.

Duas formas de ocupar vaga (contagem única em `warmerSlots.ts`, também usada em `GET /subscription`):

| | Sessão de uso (`FULL`) | Sessão dedicada (`ingestionMode = WARMER`) |
| --- | --- | --- |
| Conta em `whatsapp_sessions` | sim | não |
| Ocupa vaga do aquecedor | ao ser habilitada | já ao ser **criada**, conectada ou não |
| Libera a vaga | remover do aquecimento | só **excluindo a sessão** |
| Outros produtos | continua servindo | não aparece nem aceita o id direto |

Pausar não libera vaga. Limite estourado = **403** `PLAN_LIMIT_REACHED` (`meta.key`, `meta.limit`). Retomar compara com os
números **ativos**, não com as vagas usadas. Plano que cai pausa os mais novos (`PLAN_LIMIT`) e devolve sozinho quando
volta a caber. O mesmo telefone só entra uma vez na plataforma inteira (índice único parcial): 409
`WARMER_NUMBER_ALREADY_ENROLLED`, sem dizer quem.

Termo: um `ADMIN` aceita antes da 1ª habilitação (`warmer_term_acceptances`, só inclusão). Texto no painel
(`features/warmer/strings.ts`), versão em `WARMER_TERM_VERSION` (API) e `term.version` (painel). **Mudou o texto, muda a
versão nos dois lados.**

### Ofertas na Cakto

| Plano | Mensal | Anual: 12x no cartão | Anual: à vista | Id mensal | Id anual |
| --- | --- | --- | --- | --- | --- |
| LITE | R$ 29,90 | 12x R$ 19,90 | R$ 192,67 | `3smabkn` | `337bmv9` |
| PRO | R$ 119,00 | 12x R$ 89,90 | R$ 870,40 | `jqth5za` | `dc5npkr` |
| MAX | R$ 299,00 | 12x R$ 223,50 | R$ 2.163,90 | `o7ztfta` | `qaik7b7` |

Vale o preço do checkout; o total anual que o dono passou antes era o parcelado em 12x. Os seis links de compra nascem na migration
`20261204090600`; trocar destino = `/admin/redirect-links`, sem deploy. Id novo de oferta também muda na central.

## Estados do número

A API resolve a precedência (`numberState.ts`); o painel só exibe.

| Estado | O que é | O que tira dele |
| --- | --- | --- |
| `WARMING` | ativo e conversando (inclui a conversa de teste) | — |
| `WAITING` | motor desligado para todos | super admin ligar `enabled` |
| `PROTECTED` | disjuntor aberto | o prazo (6 h; 12 h em limite de taxa) ou "rearmar" do super admin |
| `DISCONNECTED` | sessão caída | reconectar |
| `PHONE_CHANGED` | sessão pareada com outro telefone | remover e habilitar de novo ("Usar o número atual") |
| `RESTRICTED` | detector viu possível restrição | **só gente**: "Retomar" (`ADMIN` da conta ou super admin); volta com uma conversa de teste |
| `PAUSED` · `USER` | pausado pelo cliente | cliente ou super admin |
| `PAUSED` · `PROTECTION` | nota de saúde ficou crítica | cliente ou super admin |
| `PAUSED` · `PLAN_LIMIT` | fora do limite | manutenção, quando couber; ou o cliente, com vaga |
| `PAUSED` · `ADMIN` | pausado pelo suporte | só super admin |

`PAUSE` do super admin também toma o lugar de `USER`, `PROTECTION` e `PLAN_LIMIT`, para o cliente não desfazer. A trava e
o disjuntor são do **chip**, não da sessão: remover, excluir a sessão ou criar outra com o mesmo telefone não os limpa; quem saiu
restrito volta em conversa de teste e quem saiu pausado pelo suporte volta pausado.

## Motor

Nada de estado em memória: tudo é linha em `warmer_*`. Código em `api/src/modules/warmer/`, montagem em
`warmerEngineContainer.ts`.

1. **Planejador** (uma réplica por vez): lê os números aptos de **todos os workers** (ativos, sessão conectada com lease
   vivo, telefone igual, sem conversa em andamento, descanso vencido, disjuntor não aberto, produto ativo, abaixo do teto do
   dia), forma pares e grava a conversa inteira. Só o 1º turno nasce `DUE`. Até 10 conversas por ciclo.
2. **Executor** (em cada worker): pega turno vencido cuja sessão remetente tem lease **deste** processo
   (`FOR UPDATE SKIP LOCKED`), marca a anterior como lida, mostra "digitando" e envia. Até 10 turnos ao mesmo tempo por
   processo, um por número.
3. **Listener** (em cada worker): recebimento, recibo, recusa e queda das sessões locais. O recebimento agenda a leitura e o
   turno seguinte; no último, fecha `DONE` e os dois descansam.
4. **Manutenção** (uma réplica por vez): turnos presos, prazos, detector, disjuntores, limite do plano, nota, avisos, retenção.

Regras que seguram o motor:

- **Envio tentado nunca é repetido**, nem sem saber se saiu. Worker que morre no meio: a manutenção fecha o turno como
  `SEND_STUCK` após 180 s (ou como enviado, se já chegou). Turno ainda não entregue à engine volta à fila na parada.
- **"Chegou"** = recebida pela sessão do destinatário **ou** recibo de entregue **ou** recibo de lido. O primeiro sinal grava
  `deliveredAt`; `receivedAt` só vem do destinatário. O recibo sozinho não serve: depende do aparelho estar ativo.
- Recebimento casa pelo id externo; sem id igual, pelo turno em aberto do par com o mesmo texto.
- Entre habilitar ou retomar e a 1ª conversa há 2 min (`WARMER_ENTRY_REST_MS`): o chat relê a lista de supressão a cada 60 s.
- Trava sempre na mesma ordem: vagas da conta → números por id → conversa → mensagens → diário (`warmerTx.ts`).

### Ritmo, rampa e estratégias

Padrões em `domain/services/engineSettings.ts`. São ponto de partida, **não medida validada**; o super admin muda em
`/admin/warmer/settings` sem deploy (os workers releem em até 30 s). Desde a api 0.108.3 os padrões são a configuração
que o dono salvou em produção em 2026-12-04 (subida de 30 dias); configuração já salva não muda com o padrão. Teste de
regra usa a rampa e a janela fixas de `engineSettingsFixture.ts`, nunca os padrões: mudar o padrão não pode quebrar teste.

- Janela 06:00–23:30, todos os dias, `America/Sao_Paulo`. Fora dela nada é planejado, lido nem enviado.
- Conversa de 2 a 8 turnos; lido em 4–90 s; resposta em 8–240 s; digitando a 3–7 caracteres/s (1 a 25 s, renovado a cada
  8 s); descanso de 12–90 min entre conversas. Tudo sorteado.
- O dia do aquecimento só soma no **1º envio** do dia: dia desconectado não avança a fase.

| Fase | Dias ativos | Mensagens/dia | Contatos novos/dia | Mídia |
| --- | --- | --- | --- | --- |
| 1 | 1–5 | 6–12 | 2 | 0 % |
| 2 | 6–12 | 12–25 | 3 | 2 % |
| 3 | 13–21 | 25–45 | 6 | 3 % |
| 4 | 22–30 | 35–60 | 9 | 4 % |
| 5 (manutenção) | 31 em diante | 40–75 | 4 | 6 % |

O teto do dia é sorteado uma vez por número + dia (semente fixa, sem coluna). Nota abaixo de 60 corta o teto pela metade.

| Estratégia | Como escolhe o par |
| --- | --- |
| `COVERAGE` (padrão) | par nunca feito primeiro, depois o mais antigo |
| `RING` | A→B→C→…→A; cada conversa **iniciada** pelo número (`dialoguesInitiated`) anda uma posição do anel de todos os ativos |
| `AFFINITY` | até 5 contatos frequentes, com peso pelo histórico, e 20 % de chance de um novo |

Todas respeitam 2 conversas por par por dia e a cota de contatos novos dos dois lados. Par da mesma conta é permitido por padrão
(`allowSameTenantPairs`).

### Disjuntor × detector de restrição

| | Disjuntor | Detector |
| --- | --- | --- |
| Trata | falha passageira | suspeita de restrição do número |
| Volta | sozinho, com uma conversa de teste | só por decisão humana |
| Efeito | `breakerState = OPEN`; número segue `ACTIVE` | `PAUSED/RESTRICTION` + evento com evidência |
| Dispara | 3 falhas seguidas; limite de taxa; entrega < 60 % (mínimo de 5 envios); conversa de teste que falhou | tabela abaixo |

Conversa de teste só fecha o disjuntor se terminar `DONE`. Se não andar, reabre, desde que os dois lados estivessem no ar.

| Sinal | Quando | Onde é visto |
| --- | --- | --- |
| `SESSION_FORBIDDEN` | WhatsApp derruba a sessão (401/403) sem pedido na plataforma | queda da sessão |
| `SEND_REJECTED` | 3 recusas seguidas em 24 h que apontam para a conta | executor e recusa depois do envio |
| `RATE_LIMIT_REPEATED` | 2 limites de taxa no dia | executor |
| `UNDELIVERED_OUTBOUND` | em 3 h, ≥ 3 enviadas sem chegar a ≥ 2 parceiros que recebem de outros | manutenção |
| `UNREACHABLE_INBOUND` | ≥ 2 parceiros saudáveis não conseguem entregar para ele, com a sessão dele conectada | manutenção |

- **Falha com um parceiro só não acusa ninguém** (mínimo 2, travado na validação). Destinatário fora do ar, ou que caiu ou
  reconectou depois do envio, não gera "sem entrega".
- Logout, desconexão ou exclusão pedidos no painel não são restrição.
- **Recusa depois do envio**: o Baileys resolve o envio antes da resposta do servidor. A recusa chega em `messages.update`
  (ou no eco) e vira `MESSAGE_FAILED` com `reason` `ACCOUNT_RESTRICTED` (código 463) ou `REJECTED` (o resto). Dessas,
  só o 463 alimenta `SEND_REJECTED`, junto com texto recusado no próprio envio (`MESSAGE_SEND_FAILED`, `FORBIDDEN`). O resto,
  tempo esgotado e falha de mídia contam só no disjuntor.
- Evidência só com contagens, ids e códigos: nunca texto nem telefone.

**Disjuntor geral**: com ≥ 8 números, se mais de 25 % abriram disjuntor ou foram restritos na última hora, a manutenção grava
`enabled: false`, loga `error` e audita `WARMER_GLOBAL_BREAKER_TRIPPED`. Religar é manual e zera a contagem.

**Nota de saúde** (0–100, 7 dias, interna): entrega 50, falhas 33, respostas 15, leitura 2; limite de taxa tira 10 cada (até
30) e queda 4 cada (até 20). Sem 10 tentativas e sem evento ruim, fica vazia e não afeta nada. Abaixo de 30 pausa
(`PROTECTION`), só no momento em que **cai** para crítica.

## Conteúdo, IA e mídia

- **Roteiros** (`warmer_scripts`, 25 semeados): turnos alternados com variantes na mesma ordem; a variante sorteada vale para a
  conversa toda. Não repete o que um dos dois usou em 24 h nem os 5 últimos do par. Sem exclusão: desligar.
- **IA da plataforma** (`IPlatformAiTextGenerator`, [`ia-provedores.md`](ia-provedores.md)): 30 % das conversas, até 200 por dia,
  uma chamada por conversa, 12 s. Erro, orçamento ou texto reprovado = roteiro. Nunca a chave nem a cota do cliente.
- `sanitizeDialogue` recusa link, telefone, e-mail e texto longo, na IA e no roteiro.
- **Mídia** (`warmer_media_assets`, desligada por padrão): foto (regravada em JPEG, sem metadados), nota de voz OGG/Opus pronta
  e figurinha WebP 512×512. Nunca na 1ª fala nem duas seguidas. Fica no storage comum de mídia.

## Isolamento e perfil leve

- **Chat** (`IChatIngestSuppression`, [`chat-ingestao-por-entitlement.md`](chat-ingestao-por-entitlement.md)): sessão dedicada é
  ignorada por inteiro; sessão de uso ignora só o 1:1 com outro número habilitado, mesmo pausado. Falha de leitura = **não**
  suprime.
- **Outros produtos**: todo leitor de sessão de produto usa `PRODUCT_SESSION_WHERE` (API) e `productSessions()` (painel).
- **Módulo independente**: `warmer` não importa `chat`, `campaigns`, `automation`, `saver`, `link-rotation` nem `storefront`
  (`warmerIndependence.test.ts`).
- **Perfil leve** (`engines/baileys/socketProfile.ts`, lido a cada abertura de socket): sem histórico, grupos, listas, canais,
  status, contatos, presença, reação nem download de mídia. Erro ou demora de 2 s ao ler o perfil = sessão completa. O socket
  leve busca o nome do perfil ao conectar: sem nome, a lib descarta a presença e o "digitando" não aparece.
- Sessão dedicada conta no teto do worker: ocupa socket de verdade.

## Avisos por e-mail

`NotifyWarmerUseCase` → `HubWarmerNotifier` → central. No máximo 1 por número, tipo e público a cada 24 h; a vaga é reservada
antes do envio (e-mail que falha não vira rajada). Nunca leva telefone: nome de sessão ou de conta que seja um número sai como
"final 1234". Desligados por padrão (`notifications.enabled`).

| Template da central | Para | Quando |
| --- | --- | --- |
| `WARMER_NUMBER_PAUSED` | `ADMIN` da conta | disjuntor abriu ou nota crítica |
| `WARMER_NUMBER_DISCONNECTED` | `ADMIN` da conta | sessão caída há mais de 30 min (conferido a cada 15 min), uma vez por queda |
| `WARMER_RESTRICTION_DETECTED` | `ADMIN` da conta | detector |
| `WARMER_RESTRICTION_ALERT` | super admins, ou `notifications.platformEmails` | detector; traz conta e sinal |

Variáveis em `hubEmailMapping.ts`, **iguais** às da central: variável fora da lista, link sem `https` ou valor com `<` = 400 lá.

## Painel

- **Cliente** (`features/warmer/`): `/warmer` (liga/desliga, vagas, estado, evolução por fases) e `/warmer/plans`. `ADMIN`
  gerencia; `OPERATOR` só vê. **Sem** contador, parceiro, texto ou nota. Sessão Telegram não aparece. Sessão dedicada
  recém-conectada entra sozinha (evento, leitura da tela ou manutenção).
- **Evolução do número** (`journey.ts` puro + `PhaseJourney`): trilha com um trecho por fase de subida, largura proporcional
  aos dias, e a manutenção como marco final. Vem de `overview.plan.phases` (só `phase`, `fromDay`, `untilDay`). Textos: "Dia 8
  de 30 até a manutenção", "Fase 2 de 5", "A fase 3 começa em 5 dias."; na manutenção, "Em manutenção" e o dia. Só o estado
  `WARMING` fica quente e animado; os demais ficam frios, sem movimento, e avisam que a contagem dos dias para (o dia só
  anda no 1º envio do dia). Plano ausente ou inválido (API antiga) = só "Dia · Fase", sem trilha.
- **Cabeçalho** (`SlotsSummary`): uma marca por vaga (aquecendo / ocupada sem aquecer / livre, com legenda em texto; acima
  de 20 vagas só o texto) e uma frase do andamento da conta, feita **só** com o estado dos números.
- Visual em `warmerStyle.ts`: escala de calor por tema, só `transform`/`opacity`, tudo parado com `prefers-reduced-motion`.
  Cor nunca é o único sinal (chip com ícone e texto, `role="progressbar"` com `aria-valuetext`).
- **Super admin** (`features/warmerAdmin/`, `/admin/warmer/{map,overview,numbers,exchanges,settings,content}`; a raiz abre o
  mapa). Mapa = roda e matriz da mesma resposta, 24 h/7/30 dias, até 60 números. Cobertura = pares em que **os dois** lados
  enviaram ÷ pares possíveis.
- Privacidade: `warmer.sessionName`, `warmer.phone`, `warmerAdmin.tenantName`, `warmerAdmin.phone`, `warmerAdmin.messageText`,
  `warmerAdmin.platformEmails`, `warmerAdmin.userName` (quem resolveu a restrição).
- **Vitrine** (`/warmer/plans`, app 0.133.0; `features/warmer/plans/` + kit `components/planShowcase/`, o mesmo de
  `/affiliates/plans`, ver [`planos.md`](planos.md)): herói com o selo de 7 dias, o desenho "computador desligado → nuvem →
  número aquecendo" e o seletor Mensal/Anual; cartões (PRO "Mais escolhido", plano atual "Seu plano"); cartão da garantia ao
  lado de "Antes de assinar"; diferenciais; 3 passos; número extra; 5 perguntas; faixa de confiança.
  - Quantidade de números: a gravada em `plan_entitlement_presets`, por `GET /warmer/plans` → `{ plans: [{ planSlug,
    numbers }] }` (preset ausente, nulo ou inválido = 0; número extra é da conta e não entra). `ListWarmerPlanLimitsUseCase`
    lê pelo `IPlanPresetReader` de `tenants` e aplica `readWarmerPlanNumbers`. Guarda: só `authHook` + a regra de
    `/warmer/access` (membro da conta e audiência; fora dela, 404); **fora do gate de produto** (exceção em
    `UNGATED_PRODUCT_ROUTE_EXCEPTIONS`); nunca devolver preço nem dado de conta. Painel: `useWarmerPlanCatalog`
    (`useShowcaseLimits` do kit + `withWarmerPlanLimits`); carregando ou em falha vale `catalog.ts`, sem esqueleto nem
    erro. Texto com quantidade é função em `strings.ts` (zero, um, vários).
  - Preço só em `catalog.ts`. Sem preço "de" riscado: não existe preço anterior. Economia do anual sai de
    `warmerAnnualSavings` (mensal − parcela em 12x; percentual arredondado **para baixo**); o seletor mostra o maior
    ("até −33%"). No anual ficam sempre visíveis "cobrado anualmente" e "12x de … no cartão ou … à vista".
  - Assinar abre `/redirect/warmer-<plano>-<mensal|anual>` em nova aba; só `ADMIN` da conta ou super admin vê o botão.
  - Garantia: texto único em `components/planShowcase/strings.ts` (`guarantee`, `trust.guarantee`), igual ao de Afiliados.
    Os textos do Aquecedor (`plans/strings.ts`) **não** usam a palavra "garantia": o teste do catálogo barra, para ela nunca
    virar promessa contra bloqueio.
  - O que a vitrine pode dizer: funciona com o **computador** desligado e sem aba nem WhatsApp Web abertos (a sessão fica nos
    servidores); "conectado na nuvem 24 h". **Não** dizer "celular desligado" (o aparelho principal precisa seguir com a
    conta ativa) nem "aquece 24 h" (as conversas só acontecem dentro da janela do motor). "Cerca de 30 dias" na pergunta
    "Quanto tempo leva?" vem dos padrões das fases: mudou a rampa de forma relevante, revisar o texto.
  - "Antes de assinar" (não impede bloqueios; número visível aos outros assinantes) fica aberto na página, nunca dentro de
    Tooltip ou de pergunta recolhida.
  - Estado salvo na aba: `warmerPlans.period` e `warmerPlans.faq` (pergunta aberta). Sem dado sensível, sem flag de borrar.

## Rotas

Cliente (`/warmer`, gate `WARMER`): `GET /access` (sem gate), `GET /overview` (vagas, termo, sessões e `plan.phases`), `POST /term-acceptances`, `POST /numbers`,
`PATCH|DELETE /numbers/:id`, `POST /numbers/:id/resume-after-restriction`, `POST /dedicated-sessions`. Conectar a dedicada usa as
rotas comuns de `/sessions`.

Super admin (`/admin/warmer`, 403 para os demais): `GET /overview`, `/map`, `/numbers`, `/numbers/:id`, `/exchanges`,
`/exchanges/:id`, `/restrictions`; `POST /numbers/:id/actions` (`PAUSE|RESUME|REMOVE|REARM|RESUME_AFTER_RESTRICTION`);
`GET|PUT /settings` (409 por `expectedUpdatedAt`), `/tenants/:tenantId/extra-numbers`; `GET /tenants?search=` (contas para liberar, até 20); `GET|POST|PATCH` em `/scripts` e `/media`.
Listas por cursor assinado, 50 por página; cursor inválido = 400 `WARMER_CURSOR_INVALID`.

Erros em `shared/errors/internal/WarmerErrors.ts`. A audiência roda **antes** do gate de produto: fechada, conta
sem o produto ativo = 404 `WARMER_UNAVAILABLE`, sem revelar que o módulo existe; conta com o plano ativo usa normalmente.

## Tabelas

`warmer_numbers`, `warmer_pairs` (criada quando o par conversa), `warmer_dialogues`, `warmer_messages`, `warmer_number_daily`,
`warmer_scripts`, `warmer_media_assets`, `warmer_term_acceptances`, `warmer_notifications`, `warmer_restriction_events`, mais a
coluna `sessions.ingestionMode`. Configuração em `platform_settings.warmer_engine`; audiência em `feature_audience.warmer`;
extras em `tenant_entitlements`.

- Retenção de 30 dias: apaga conversas encerradas e as mensagens delas, em lotes. Diário, pares e restrições ficam. Menos de
  30 dias encurta também o mapa de 30 dias.
- Travas no banco (índices parciais, SQL cru): telefone único entre os não removidos, um envio por número, uma conversa por
  lado, uma restrição aberta por número.
- Seis migrations, `20261204090000` a `20261204090600`, aditivas. As duas primeiras travam `sessions`/`tenants` por um instante e
  tentam de novo sozinhas por até ~50 s cada. Migration que falha bloqueia todo boot seguinte (P3009): fazer o deploy com pouco tráfego. Não há migration de links de compra: cadastro no painel.

## Jobs, flags e custo em repouso

| Parte | Intervalo | Onde | Lease |
| --- | --- | --- | --- |
| Executor | 5 s | todo worker | não (claim por dono da sessão) |
| Planejador | 1 min | um por vez | `warmer-planner` |
| Manutenção: presos, sessões excluídas, prazos, detector, disjuntor geral | 1 min | um por vez | `warmer-maintenance` |
| Manutenção: plano, nota (por hora), avisos, retenção | 15 min | um por vez | `warmer-housekeeping` |
| Releitura da configuração | 30 s | todo worker | não |

O lease não é solto ao terminar, e sim encurtado até a próxima vez: a frequência não multiplica com o número de workers.

| Situação | Custo |
| --- | --- |
| `WARMER_ENGINE_JOB_ENABLED=false` ou processo `http` | nenhum job nem listener. Resta a supressão do chat: 1 leitura por minuto por processo, só com mensagem chegando |
| Env ligada, `enabled: false` ou fora da janela | configuração, manutenção e listener; planejador e executor não consultam nada |
| Motor aberto | + 1 leitura a cada 5 s por worker e 1 ciclo do planejador por minuto |

| Chave | O que faz |
| --- | --- |
| `WARMER_ENGINE_JOB_ENABLED` (padrão `false`) | Sobe o motor no `worker`/`all`. **Ligar também no `http`**: lá não roda nada, só informa `engine.jobsEnabled` ao painel. Só na Render |
| `enabled` (configuração do motor) | Chave geral; ligar e desligar sem deploy, vale em até 30 s |
| `WARMER_AUDIENCE` (padrão `super_admin`) | Só valor inicial; depois manda a flag "Só super admin" em `/admin/plan-entitlements`. Não ler em código novo |
| `notifications.enabled` | E-mails |

Audiência fechada ("Só super admin") = super admin **e contas com o plano do Aquecedor ativo**, liberado em "Liberar conta" ou
comprado (decisão do dono, 2026-12-03). Ela só esconde a vitrine de quem não tem o plano. Suspender o plano esconde a tela.
Fechar a audiência **não para** números já habilitados: para parar, usar `enabled: false`.

## Limites conhecidos

- **Sem garantia contra bloqueio.** Muitos números no mesmo IP conversando só entre si é um padrão que o WhatsApp pode
  detectar. A defesa é volume baixo, rampa, disjuntores e termo sem promessa.
- **Desvincular o aparelho pelo celular** chega igual a uma derrubada do WhatsApp (401/403 no mesmo caminho) e vira "possível
  restrição". O cliente reconecta e clica em Retomar.
- **Código 463** também aparece quando falta o token de privacidade do contato, sem a conta estar restringida. Por isso um só não
  basta; a frequência em contato novo é item do smoke.
- **Duas sessões próprias habilitadas** que também conversam de verdade ficam fora do chat do painel enquanto habilitadas.
  Nada na mensagem distingue a automática da digitada.
- Em sessão de uso, as conversas aparecem no WhatsApp do celular do cliente. Os outros assinantes veem o número e o nome do
  perfil dele (está no termo).
- **Custo da IA fora de `/admin/costs`**: sem conta, não há linha em `ai_usage_logs`. Sai no log `platform ai usage`
  (`purpose: warmer.dialogue`).
- Conta que perde o produto tem os números pausados, mas a sessão dedicada **continua conectada** (P2).
- P2/P3: nota para o cliente, promover dedicada a completa, número extra pela central, status, grupos.

## O que não fazer

- Tratar chave `warmer_*` ausente como ilimitada, ou pôr `warmer_extra_numbers` em preset.
- Reenviar turno que falhou ou ficou preso; agendar turno com `setTimeout`; guardar ritmo em memória.
- Planejar por worker ou mandar um worker pedir números a outro: o banco é o diretório único.
- Mandar mensagem para número fora do conjunto, ou texto com link, telefone, oferta ou marca.
- Devolver contador, parceiro, texto ou nota em `/warmer/*`. De `plan.phases` só sai a faixa de dias: nunca `messagesPerDay`,
  `newPartnersPerDay` nem `mediaPercent`. Nem frase na tela que prometa proteção contra bloqueio.
- Acusar restrição por falha com um só parceiro, baixar `minDistinctPeers` de 2 ou retomar `RESTRICTED` por job.
- Escrever "banido" ou prometer proteção contra bloqueio em tela, e-mail ou venda.
- Suprimir no adapter; suprimir quando a leitura falha; baixar a espera de 2 min para perto dos 60 s do cache.
- Listar sessão de produto sem `PRODUCT_SESSION_WHERE`/`productSessions`; usar esse filtro em adoção, lease ou teto de worker.
- Importar `chat`, `campaigns`, `automation`, `saver`, `link-rotation` ou `storefront` no módulo.
- Usar a IA ou a chave do cliente; usar proxy nas sessões; usar `SESSION_DISCONNECTED` (o texto fala de ofertas).
- Ligar `WARMER_ENGINE_JOB_ENABLED` fora da Render (`api/.env` aponta para produção e o motor envia mensagem real).
- Guardar preço no banco; abrir a audiência antes de a central liberar a compra (checklist).

## Checklist de deploy

Os passos 1–5 bastam para o piloto do super admin. Os demais só são necessários para avisar e vender.

**Piloto**

1. CopySync: deploy da api 0.108.0 (`http` antes dos `worker`; as migrations rodam no boot) e do app 0.131.0. Sem
   número habilitado, nada muda para os clientes. Só criar sessão dedicada com **todos** os workers na versão nova: o antigo
   não conhece o perfil leve e a abriria como completa.
2. `WARMER_ENGINE_JOB_ENABLED=true` no `http` **e** em todo `worker`. Conferir no log do worker `Warmer engine started`.
3. `/admin/warmer/numbers` → **Liberar conta**: plano PRO ou MAX na conta de teste.
4. `/admin/warmer/settings`: revisar e ligar `enabled`. A visão geral deve mostrar motor ligado e jobs ligados.
5. Fazer o [smoke](#roteiro-de-smoke).

**Avisos** (central `pulsosocial_api` 1.111.0, branch `hub/copysync-warmer`, `docs/releases/1.111.0.md` de lá)

6. Conferir a versão em produção da central (`GET /`): se já passou de 1.110.1, renumerar antes de mesclar. Fazer o deploy; três
   migrations rodam no boot.
7. No `worker`: `EMAIL_SENDER=hub`, `HUB_API_URL`, `HUB_APPLICATION_KEY`, `HUB_M2M_SECRET` e `PANEL_URL` (https). O aviso sai do
   worker, não do `http`.
8. Conferir o limite diário de e-mails da aplicação `copysync` na central e ligar `notifications.enabled`.

**Venda**. Regra: **só abrir a audiência (passo 14) com a central publicada, o seed aplicado e as ofertas no webhook** (passos 6, 9 e
10). Antes disso a compra é cobrada na Cakto e **não libera o produto**. Os links `/redirect/warmer-*` são públicos desde o deploy
da api: não divulgar antes.

9. Shell da Render da central, pasta `api`. Os ids das seis ofertas já estão no seed:

    ```sh
    pnpm seed:application-copysync-warmer           # simulação: seis "create"
    pnpm seed:application-copysync-warmer --apply   # grava; repetir não cria nada
    ```

10. Só depois do passo 9: incluir as seis [ofertas](#ofertas-na-cakto) no webhook único da copysync na Cakto. Oferta sem plano na
    central é ignorada.
11. Abrir os seis `/redirect/warmer-{lite|pro|max}-{mensal|anual}` e conferir plano e preço no checkout.
12. `PRODUCT_ACCESS_GATE_MODE=enforce`, com a janela em `log` antes ([`acesso-por-produto.md`](acesso-por-produto.md)). Sem isso, quem
    compra só o Aquecedor usa Afiliados.
13. Termo revisado pelo jurídico. Se o texto mudar, mudar a versão nos dois lados. Smoke aprovado.
14. Desligar "Só super admin" do Aquecedor em `/admin/plan-entitlements`.
15. Comprar um plano de ponta a ponta e conferir `tenant_products` e as vagas da conta.

**Parar**: `enabled: false` (até 30 s). Depois, se preciso, a env. Números e histórico ficam.

## Roteiro de smoke

Com **≥ 3 números reais**, de preferência em 2 workers: A sessão de uso, B e C dedicadas. Anotar o resultado aqui.

| # | Fazer | Esperado |
| --- | --- | --- |
| 1 | Criar B e C em "Conectar número só para aquecer" | Entram sozinhas ao conectar; `whatsapp_sessions` não muda; fora de ofertas, monitoramento, chat e Saver |
| 2 | Ligar A; aceitar o termo | Nenhuma conversa antes de 2 min |
| 3 | Olhar os celulares durante uma conversa | Lido, pausa, **"digitando" visível** (conferir em A, B e C), texto coerente |
| 4 | Conferir o **nome do perfil** de B e C no celular de A | Nome correto. Sem nome, o "digitando" não aparece: procurar `Push name sync failed` no log |
| 5 | Esperar 24 h de janela | Cada número enviou e recebeu dos outros dois; cobertura 100 % no mapa |
| 6 | Abrir o chat da conta de A | Nenhuma conversa entre os números; mensagem de pessoa real continua entrando |
| 7 | Aba Trocas, na 1ª mensagem de cada par novo | Nenhum **463** (`ACCOUNT_RESTRICTED`). Se houver com a conta saudável, anotar a frequência antes de vender |
| 8 | Aba Números | Workers donos diferentes no par; conversa entre eles chega ao fim |
| 9 | Reiniciar um worker no meio de uma conversa | Nenhuma mensagem duplicada no celular |
| 10 | Desconectar B pelo painel | "Desconectado", **sem** restrição; a conversa em andamento encerra no prazo (10 a 30 min) |
| 11 | Desvincular C pelo celular | "Possível restrição" (limite conhecido); reconectar, retomar e concluir a conversa de teste |
| 12 | Bloquear A nos celulares de B e C | Após ≥ 3 mensagens sem chegar em 3 h, com B e C conversando entre si, A vira "possível restrição"; com avisos ligados, dois e-mails. Para não esperar horas, baixar o descanso e subir as conversas por par durante o teste |
| 13 | `/admin/ops/metrics`: memória do worker só com N dedicadas e depois só com N completas | Anotar a **diferença por sessão**. Não há meta prometida |
| 14 | Ligar a mídia com 1 foto, 1 voz e 1 figurinha (`mediaPercent` alto na fase 1) | Chegam como foto, nota de voz e figurinha |
| 15 | `enabled: false` | Envios param em até 30 s; os números mostram "Aguardando" |
