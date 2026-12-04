# Aquecedor de Chip — Especificação

**Status**: Implementado em 2026-12-03 (api 0.108.0 · app 0.131.0, branch `feature/chip-warmer`); falta o smoke com números reais (T41), o deploy e a venda. Corrigido para bater com o código; referência de uso: `docs/aquecedor-de-chip.md`
**Roadmap**: `docs/produto-roadmap.md:51` (`Aquecedor de Chip | em breve | a definir`) — a T1 preenche o item antes de qualquer código.
**Depende de**: `product-access` (em `feature/rebranding-app`), `session-lease`/`worker-role` (job por dono da sessão).
**Molde**: produto Saver (`.specs/features/saver/`, `docs/saver.md`).

## Problema

Número novo de WhatsApp que começa a disparar ofertas sem histórico de conversa é restringido com facilidade. Quem
vende por grupos quer "amaciar" o chip antes. Os concorrentes (ProtectZap, RevProtect) fazem isso com troca
automática de mensagens entre os números dos próprios clientes. O CopySync já mantém as sessões conectadas no
servidor, então pode oferecer o mesmo como produto à parte, com plano por quantidade de números, sem o cliente
configurar nada, e com o motor inteiro sob controle do super admin.

## Objetivos

- [ ] Cliente habilita um número em menos de 1 minuto e não configura mais nada.
- [ ] Todo número ativo envia para e recebe de todos os outros ao longo do tempo (cobertura medida no painel).
- [ ] Ritmo humano: lido, digitando, pausas e horários variáveis; volume cresce por fase.
- [ ] Número com sinal de risco para sozinho (disjuntor) antes de piorar.
- [ ] Sessão só de aquecimento custa menos CPU/RAM que sessão completa (medido no smoke).
- [ ] Nada do aquecedor aparece no chat, no monitoramento ou nas métricas dos outros produtos.
- [ ] Módulo invisível para quem não é super admin até a flag de audiência ser aberta.

## O que foi verificado

| Fato | Evidência |
| --- | --- |
| Produto novo entra em `PRODUCTS` sem migration (`tenant_products.product` é `String`); fora de `LEGACY_PRODUCTS` = sempre exigido, falha de leitura = 503 | `tenants/domain/services/resolveProductAccess.ts:10-16`; `shared/http/hooks/productGate.ts:21-41` |
| Planos de produto novo: slugs + preset + `NEW_PRODUCT_FAMILIES` com regex da oferta | `tenants/domain/planPresets.ts:10`; `planCatalog.ts:31-33` |
| Audiência "Só super admin" por chave, valor inicial por env, gravada em `platform_settings.feature_audience` | `tenants/domain/featureAudience.ts:11-14`; `infrastructure/featureAudience.ts:16` |
| Menu já tem o produto como "em breve" e o rótulo | `app/src/features/navigation/model.ts:194`; `strings.ts:25` |
| Job no worker só alcança sessão cujo lease é dele; o bus de eventos é por processo | `docs/arquitetura-escala.md` §3.3–3.4; `PrismaOfferDispatchRepository.claimDue` |
| Porta do engine já tem `sendTextMessage`, `sendPresence` (digitando), `markMessagesRead`, `sendMediaMessage` | `messaging/domain/contracts/IMessagingEngine.ts:262-285` |
| `OutboundMediaKind` = `image \| video \| voice \| document`: **não há figurinha** no envio | `IMessagingEngine.ts:146` |
| Não existe perfil por sessão; o doc de escala já propõe `Session.ingestionMode` | `prisma/schema.prisma:398`; `docs/arquitetura-escala.md` §7 |
| Limite de sessão conta `engine + deletedAt null`, sem distinguir finalidade | `PrismaSessionRepository.ts:35` |
| Mensagem 1:1 recebida vira contato/conversa/mensagem no chat do destinatário; o eco do envio entra pelo history sync do remetente. Sem filtro por sessão ou par | `IngestIncomingMessageUseCase`; `IngestHistorySyncUseCase`; adapter `:609` |
| 401 e 403 caem no mesmo caminho (`LOGGED_OUT`); 429 vira `EngineRateLimitedError`. Não há sinal próprio de "banido" | `BaileysErrorTranslator.ts:69-174` |
| IA só pela porta `IAiTextGenerator`, que exige `tenantId` e pode usar a chave do tenant | `assistants/domain/contracts/IAiTextGenerator.ts:5-24` |
| E-mail só por template aceito pela central; já existe `SESSION_DISCONNECTED` | `integrations/infrastructure/email/hubEmailMapping.ts:4-26` |
| O evento de billing não traz quantidade/adicional | busca em `integrations/billing/*.ts` (sem `quantity`/`addon`) |
| Existe `tenant_entitlements` (chave por tenant) | `prisma/schema.prisma:1523` |
| Não há lib de i18n: texto em `strings.ts` por feature | `docs/padrao-ui-painel.md`; `features/saver/strings.ts` |

**Resolvido na execução**: o id externo é o mesmo nos dois lados (com reserva por par + texto se não for);
`IAiTextGenerator` não permite forçar a IA da plataforma, então nasceu `IPlatformAiTextGenerator`; a sincronização de preset
preserva a chave por conta fora do preset.

**Ainda não verificado (smoke)**: quanto de RAM o perfil leve economiza; "digitando" e nome do perfil em sessão dedicada;
frequência do código 463 em contato novo.

## Fora de escopo

| Item | Motivo |
| --- | --- |
| Garantia contra bloqueio / "certificação" de número | Não existe; texto de venda e termo dizem isso |
| Mensagem para número de fora do conjunto | O produto é troca só entre assinantes |
| Telegram | Aquecimento é dor do WhatsApp |
| Configuração do motor pelo cliente | Decisão do dono: só escolhe a sessão |
| Proxy por número | `docs/proxy-marketplaces.md` proíbe proxy no Baileys |
| Cobrança de número extra pela central | A central não manda quantidade; v1 manual pelo super admin |
| Status, grupos, salvar contato, Cloud API, API/webhooks/MCP, A/B, White Label | `context.md`, "Ideias adiadas" |

---

## Histórias

### P1: Produto, planos e audiência ⭐ MVP

**História**: como dono da plataforma, quero o Aquecedor como produto próprio, com planos por quantidade de números
e visível só ao super admin, para testar com números reais antes de vender.

1. WHEN o tenant não tem linha ativa de `WARMER` THEN as rotas `/warmer/*` SHALL responder 403 `PRODUCT_UNAVAILABLE` em qualquer modo do gate; com a audiência fechada vale antes o 404 do item 5 (WARM-01).
2. WHEN chega evento de billing com oferta `copysync-warmer-{lite|pro|max}-{mensal|anual}` ou permissão `WARMER_{TIER}` THEN o sistema SHALL ativar `WARMER` com o plano certo, sem tocar no plano de Afiliados (WARM-02).
3. WHEN o preset é aplicado THEN `warmer_numbers` SHALL ser 1/5/15 e `whatsapp_sessions`/`telegram_sessions` SHALL ser 0 explícito (WARM-02).
4. WHEN `warmer_numbers` está ausente THEN o limite SHALL ser 0; vagas = `warmer_numbers` + `warmer_extra_numbers`; conta sem o produto ativo tem 0 vagas, também para o super admin (WARM-03).
5. WHEN a audiência `warmer` está em "Só super admin" e o usuário não é super admin THEN `GET /warmer/access` SHALL devolver `visible: false`, as demais rotas SHALL responder 404 e o menu SHALL omitir o produto (WARM-04).
6. WHEN `WARMER_ENGINE_JOB_ENABLED` é falso, o processo não é `worker`/`all`, ou a chave geral do motor está desligada THEN nenhuma mensagem SHALL ser planejada nem enviada (WARM-05).
7. WHEN o super admin grava números extras de um tenant THEN o sistema SHALL gravar `warmer_extra_numbers` em `tenant_entitlements` e auditar (WARM-06).
8. WHEN o usuário abre `/warmer/plans` THEN SHALL ver os três planos com preço mensal, o anual como parcela de 12x e valor à vista do checkout e o número extra a R$ 24,90 (WARM-07).

**Teste independente**: conceder `WARMER_PRO` por `PUT /admin/tenants/:id/products/WARMER`; com usuário comum a tela não existe; com super admin aparece com 5 vagas.

### P1: Habilitar números ⭐ MVP

**História**: como cliente, quero escolher quais sessões entram no aquecimento e ver só o estado de cada uma.

1. WHEN abre `/warmer` THEN SHALL ver as sessões WhatsApp do tenant, cada uma com liga/desliga, estado, dia/fase e o total de vagas usadas (WARM-10, WARM-16).
2. WHEN liga uma sessão conectada e há vaga THEN o número SHALL entrar como `ACTIVE` no dia 1 (WARM-11).
3. WHEN não há vaga THEN SHALL responder 403 `PLAN_LIMIT_REACHED` (padrão do projeto, com `meta.key` e `meta.limit`) e a tela SHALL levar aos planos (WARM-11).
4. WHEN é a primeira habilitação do tenant, ou a versão do termo mudou THEN SHALL exigir aceite de um `ADMIN`; aceite é só inclusão, com versão, usuário e data (WARM-12).
5. WHEN escolhe "Conectar número só para aquecer" THEN SHALL criar sessão com perfil leve, contando em `warmer_numbers` e não em `whatsapp_sessions`, e inscrevê-la ao conectar; a vaga é da sessão desde a criação e só volta ao excluí-la (WARM-13).
6. WHEN pausa, retoma ou remove THEN o estado SHALL mudar na hora; remover libera a vaga e conversas em andamento são encerradas (WARM-14).
7. WHEN o telefone já está ativo por outro tenant THEN SHALL responder 409 `WARMER_NUMBER_ALREADY_ENROLLED` sem revelar quem (WARM-15).
8. WHEN a sessão não está conectada THEN o liga/desliga SHALL ficar indisponível com o motivo; sessão Telegram não aparece na lista e a API a recusa (WARM-11).
8b. WHEN a sessão de um número é pareada com outro telefone THEN o motor SHALL parar de usá-lo e a tela SHALL oferecer trocar pelo número atual (WARM-11).
9. WHEN o plano cai ou o produto é desligado THEN os números além do limite SHALL ficar `PAUSED` com motivo `PLAN_LIMIT` (os mais novos primeiro); nada é apagado, e voltam sozinhos quando couber (WARM-17).
10. WHEN o cliente consulta um número THEN a resposta SHALL trazer só estado, motivo, dia e fase: nunca contadores, parceiros, texto ou nota (WARM-16).

**Teste independente**: com `WARMER_LITE`, ligar a 1ª sessão funciona; a 2ª devolve 403; pausar não libera vaga, remover libera.

### P1: Motor de troca ⭐ MVP

**História**: como dono, quero que os números ativos conversem entre si em cadeia, com ritmo humano, até todos terem trocado com todos.

1. WHEN há ≥ 2 números elegíveis THEN o planejador SHALL criar conversas (2 a N turnos) entre pares, segundo a estratégia configurada (WARM-20).
2. WHEN a estratégia é `RING` THEN SHALL formar A→B→C→…→A com todos os ativos e andar uma posição a cada conversa iniciada pelo número (`dialoguesInitiated`), passando por todos os outros em N−1 conversas; `COVERAGE` prioriza o par mais antigo/nunca feito; `AFFINITY` mantém poucos contatos frequentes e abre contato novo aos poucos (WARM-21).
3. WHEN um turno vence THEN só o worker dono da sessão remetente SHALL executá-lo, uma única vez, sem repetir envio após falha (WARM-22).
4. WHEN vai responder THEN o número SHALL marcar a mensagem anterior como lida, esperar, mostrar "digitando" por tempo proporcional ao texto e só então enviar; todos os tempos sorteados em faixas (WARM-23).
5. WHEN está fora da janela de horário/dias configurada THEN nada SHALL ser planejado; turno vencido fora da janela espera a próxima (WARM-23).
6. WHEN o número atinge o teto diário de mensagens ou de contatos novos da sua fase THEN SHALL parar até o dia seguinte (WARM-24).
7. WHEN o destinatário recebe THEN o worker dono dele SHALL confirmar o recebimento; entrega e leitura SHALL ser registradas pelos eventos do remetente. "Chegou" = o primeiro entre recebida, entregue e lida (WARM-25).
8. WHEN não há entrega ou resposta no prazo THEN a conversa SHALL ser encerrada como `ABORTED` com o motivo; pesa na nota pela falta de entrega e, se era conversa de teste com os dois lados no ar, reabre o disjuntor (WARM-26).
9. WHEN há menos de 2 elegíveis THEN o motor SHALL ficar ocioso sem erro; par do mesmo tenant só se a configuração permitir (WARM-27).
10. WHEN o worker cai no meio de um turno THEN o turno SHALL ser fechado como falho pela manutenção, nunca reenviado (WARM-22).

**Teste independente**: 3 sessões reais; em 1 dia todas enviam para e recebem das outras duas, com intervalos variados e "digitando" visível no celular.

### P1: Proteção e saúde ⭐ MVP

1. WHEN um número soma falhas de envio seguidas, recebe limite de taxa, cai por logout/proibido (só com o detector desligado) ou tem entrega abaixo do limiar THEN o disjuntor SHALL abrir: sem envios até o prazo; depois meia-abertura com uma conversa de teste (WARM-30).
2. WHEN a parcela de números com disjuntor aberto na última hora passa do limiar THEN o motor inteiro SHALL pausar, registrar `error` e exigir religar manual (WARM-31).
3. WHEN o dia fecha (e a cada hora) THEN SHALL calcular a nota 0–100 por número a partir de entrega, leitura, resposta, falhas, limites de taxa e desconexões; nota baixa reduz o teto diário, nota crítica pausa (WARM-32).
4. WHEN o número pausa por proteção ou fica desconectado além do prazo THEN SHALL enviar e-mail aos `ADMIN` do tenant, no máximo 1 por número e tipo a cada 24 h, sem bloquear o motor (WARM-70).
5. WHEN o detector de restrição vê um dos sinais abaixo THEN SHALL pausar o número com motivo `RESTRICTION`, encerrar as conversas dele, registrar o evento com a evidência e **não** retomar sozinho (WARM-33):
   - sessão derrubada com "deslogado"/"proibido" enquanto aquecia, sem pedido na plataforma (desvincular pelo celular chega igual e conta);
   - mensagens enviadas a ≥ 2 parceiros diferentes sem entrega, enquanto esses parceiros seguem recebendo de outros;
   - ≥ 2 parceiros saudáveis sem conseguir entregar para ele, com a sessão dele conectada;
   - limite de taxa repetido no mesmo dia;
   - recusa de envio não transitória repetida, no próprio envio ou depois dele (código 463; as outras recusas contam só no disjuntor).
6. WHEN a falta de entrega envolve só um par THEN o detector SHALL não culpar nenhum dos dois (fica com o disjuntor comum) (WARM-33).
7. WHEN há restrição detectada THEN SHALL enviar e-mail aos `ADMIN` do tenant e aos super admins, com o número, o sinal e o horário; o do super admin traz também a conta (WARM-70, WARM-71).
8. WHEN o `ADMIN` do tenant ou o super admin retoma um número com restrição THEN SHALL voltar em meia-abertura (uma conversa de teste) e fechar o evento (WARM-33).

**Teste independente**: com 3 números, bloquear um deles nos outros dois celulares → em um ciclo o número para, aparece "Possível restrição" para o cliente e chegam os dois e-mails.

### P1: Conteúdo

1. WHEN uma conversa é planejada THEN o texto SHALL vir do banco de roteiros da plataforma (com variações) ou da IA, na proporção configurada (WARM-40, WARM-41).
2. WHEN usa IA THEN SHALL gerar a conversa inteira em uma chamada, pela IA da plataforma, dentro do orçamento diário; falha, estouro ou texto reprovado cai no roteiro (WARM-41).
3. WHEN o texto contém link, telefone, e-mail ou passa do tamanho THEN SHALL ser descartado (WARM-41).
4. WHEN mídia está ligada e a fase permite THEN parte dos turnos SHALL ser imagem, nota de voz ou figurinha do acervo da plataforma (WARM-42).

### P1: Leveza e isolamento ⭐ MVP

1. WHEN a sessão é dedicada THEN o socket SHALL abrir sem histórico, ignorar grupos/listas/canais/status e não registrar contatos, conversas, presença nem reações; mídia recebida não é baixada (WARM-50).
2. WHEN chega ou sai mensagem entre dois números ativos THEN o chat SHALL ignorá-la nos dois tenants: sem contato, conversa, mensagem, não lida nem aviso (WARM-51).
3. WHEN a sessão é dedicada THEN qualquer mensagem recebida SHALL ser ignorada pelo chat, e a sessão SHALL ficar fora dos seletores de Afiliados, Chat e Saver (WARM-51, WARM-53).
4. WHEN o módulo é compilado THEN SHALL não importar `chat`, `campaigns`, `automation`, `saver`, `link-rotation` nem `storefront` (WARM-52).

### P1: Painel do super admin ⭐ MVP

1. WHEN abre `/admin/warmer` THEN SHALL ver números ativos, conversas e mensagens do dia, taxa de entrega, disjuntores abertos, cobertura de pares e tendência (WARM-60).
2. WHEN abre Números THEN SHALL ver conta, telefone, estado, fase, nota, enviadas/recebidas do dia e disjuntor, paginado por cursor; pode pausar, retomar, remover e rearmar o disjuntor, com auditoria; a pausa dele também trava número já pausado pelo cliente (WARM-61).
3. WHEN abre Trocas THEN SHALL ver conversas e mensagens (remetente, destinatário, tipo, texto, horários, estado, erro) com filtros e cursor (WARM-62).
4. WHEN grava as configurações THEN SHALL validar, exigir confirmação com o que mudou, recusar com 409 se outro gravou antes e auditar (WARM-63).
5. WHEN a tela mostra conta, telefone ou texto THEN SHALL ter flag de borrar própria (WARM-64).
6. WHEN conversas encerradas passam do prazo de retenção THEN a manutenção SHALL apagá-las com as mensagens; totais diários, pares e restrições ficam (WARM-65).
7. WHEN abre o Mapa (aba inicial) THEN SHALL ver cada número como um ponto colorido pelo estado e cada par como uma ligação cuja espessura é o volume, separando o que foi de A para B do que foi de B para A, para a janela escolhida (24 h, 7 dias, 30 dias) (WARM-66).
8. WHEN troca para a visão em matriz THEN SHALL ver linhas = quem envia, colunas = quem recebe, célula mais forte = mais mensagens, célula vazia = par que ainda não conversou; a cobertura (%) aparece no topo, contando só par em que os dois lados enviaram (WARM-66).
9. WHEN passa o cursor ou toca em um número THEN SHALL destacar só as ligações dele e mostrar enviadas, recebidas, falhas, fase e nota; o clique abre o detalhe do número (WARM-66).
10. WHEN há mais números do que cabem (teto de 60) THEN SHALL mostrar os mais ativos e permitir focar em um número para ver só os parceiros dele (WARM-66).
11. WHEN um número está com restrição detectada THEN o mapa SHALL marcá-lo e a lista de Números SHALL mostrar o sinal, a evidência e o horário (WARM-33, WARM-61).

### P1: Central de billing e e-mail ⭐ MVP

**História**: como dono, quero cadastrar na central, por um comando, tudo que o produto precisa, para a venda e os avisos funcionarem de ponta a ponta.

1. WHEN o seed roda THEN a central SHALL ter as permissões `WARMER_LITE/PRO/MAX`, os seis planos `copysync-warmer-{lite|pro|max}-{mensal|anual}` com os preços de `context.md` e os templates de e-mail do módulo (WARM-81).
2. WHEN o seed roda de novo THEN SHALL não duplicar nem sobrescrever o que o dono mudou depois (ids de oferta da Cakto) (WARM-81).
3. WHEN roda sem a confirmação explícita THEN SHALL só listar o que faria (WARM-81).
4. WHEN o CopySync pede um template do módulo THEN a central SHALL aceitar só as variáveis da lista, igual à do CopySync (WARM-81).

### P2

Nota e totais para o cliente · promover sessão dedicada a completa · arquivar a conversa no celular · número extra pela
central · desconectar dedicada de produto inativo após carência · métricas de uso e custo por número · diagnóstico gratuito.

### P3

Status, grupos de aquecimento, salvar contato nos dois lados (pesquisa de API antes).

---

## Casos de borda

- Sessão compartilhada com Afiliados: a conversa aparece no WhatsApp do celular do cliente (inevitável); o termo avisa.
- Pessoa real escreve para número dedicado: ignorado no servidor; o celular do cliente recebe normalmente.
- Remetente chega como LID sem telefone: sem confirmação de recebimento; vale a entrega vista pelo remetente.
- Dois números do mesmo tenant no mesmo celular (contas diferentes): tratados como números distintos.
- Sessão removida ou excluída com conversa em andamento: conversa `ABORTED`, sem novo turno.
- Conjunto pequeno (2–3 números): teto de repetição por par por dia evita conversa em laço.
- Relógio: fases e tetos por dia de `America/Sao_Paulo`.
- Configuração inválida gravada: nunca; a leitura cai nos padrões se o JSON não validar.
- Reduzir tetos nas configurações não aborta conversa em andamento.

---

## Rastreabilidade

| ID | História | Status |
| --- | --- | --- |
| WARM-01..07 | Produto, planos e audiência | ✅ código · ⏳ smoke |
| WARM-10..17 | Habilitar números | ✅ código · ⏳ smoke |
| WARM-20..27 | Motor de troca | ✅ código · ⏳ smoke |
| WARM-30..33 | Proteção, saúde e detector de restrição | ✅ código · ⏳ smoke |
| WARM-40..42 | Conteúdo | ✅ código · ⏳ smoke |
| WARM-50..53 | Leveza e isolamento | ✅ código · ⏳ smoke |
| WARM-60..66 | Painel do super admin e mapa de trocas | ✅ código · ⏳ smoke |
| WARM-70..71 | E-mail ao cliente e ao super admin | ✅ código · ⏳ smoke |
| WARM-80 | Documentação, versões | ✅ |
| WARM-81 | Seed na central (permissões, planos, templates) | ✅ código na central (`hub/copysync-warmer`, 1.111.0) · ⏳ deploy, seed `--apply` e ofertas no webhook |

**Cobertura**: 45 requisitos, 45 mapeados em `tasks.md`, 0 sem tarefa.

## Critérios de sucesso

- [ ] 3 números reais: cada um enviou para e recebeu dos outros dois em 24 h, sem linha nova no chat de nenhum tenant.
- [ ] Sessão dedicada usa menos memória que uma completa (comparar em `/admin/ops/metrics`; registrar o número, sem meta prometida).
- [ ] Números em workers diferentes conversam entre si (conferir `ownerWorkerId` distinto no par).
- [ ] Bloquear um número nos parceiros dispara o detector: pausa, "Possível restrição" na tela do cliente e dois e-mails.
- [ ] O mapa mostra, sem explicação, quem ainda não conversou com quem.
- [x] Seed da central rodado em banco descartável duas vezes sem duplicar (release 1.111.0 da central).
- [ ] Evento de compra `copysync-warmer-pro-mensal` ativa o produto no CopySync (compra real; a resolução do plano tem teste unitário).
- [ ] Derrubar uma sessão para os envios dela em ≤ 1 ciclo do planejador: pelo painel, sem restrição; pelo celular, "Possível restrição".
- [ ] Usuário comum não vê menu nem recebe dado do módulo com a audiência fechada.
- [ ] `full` gate verde; teste de independência do módulo verde.
