# Saver

O Saver lê os membros dos grupos de WhatsApp do cliente e salva cada contato uma única vez numa base da
plataforma, vinculado ao grupo e à data e hora da extração. Depois exporta CSV ou vCard. O tenant só vê contagens e
recebe o arquivo; ele nunca navega nos contatos. Produto `SAVER` do [acesso por produto](acesso-por-produto.md),
roadmap item 18. Plano e decisões: `.specs/features/saver/` (`context.md` resume as decisões do dono).

Estado (api 0.100.0 · app 0.123.0): **API e painel prontos** (`api/src/modules/saver/`; painel `/saver` Grupos, `/saver/settings`,
`/saver/plans` e, no admin, a área `/admin/saver/*` com quatro abas; a Base de contatos, que era a tela única de
`/admin/saver`, virou a aba `/admin/saver/contacts`). QA visual feito em banco descartável. Smoke com sessão real ainda não foi
feito: a taxa real de membros com nome e com número fica para o T28 (ação do dono).

api 0.109.0: área do super admin em `/api/admin/saver/*` (visão geral, contas, liberar conta, configuração do motor; a
base de contatos vira uma das sub-telas) e audiência por produto. Ver "Painel do super admin".

## Planos e limites

Planos `SAVER_LITE/PRO/MAX` (`tenants/domain/planPresets.ts`, `SAVER_PLAN_PRESETS`). Na central: slugs
`copysync-saver-{lite|pro|max}-{mensal|anual}` e permissão `SAVER_{TIER}` no snapshot.

| Chave | LITE | PRO | MAX |
| --- | --- | --- | --- |
| `saver_groups` (grupos salvos) | 10 | 50 | ilimitado |
| `saver_contacts` (contatos distintos do tenant) | 10.000 | 50.000 | ilimitado |
| `saver_group_scans_per_day` (leituras em 24 h corridas) | 20 | 100 | 500 |
| `saver_auto_refresh_enabled` (atualização diária) | não | sim | sim |
| `whatsapp_sessions` / `telegram_sessions` (compartilhadas) | 1 / 0 | 1 / 0 | 2 / 0 |

- Leituras/dia e atualização diária: valores propostos no design, **adotados em 2026-11-17**. O teto de 500 no MAX
  protege o número do cliente; não é limite comercial. A execução diária em si é P2 (T29).
- Chave `saver_*` **ausente = 0/desligado**; ilimitado = JSON `null` explícito no preset. O Saver lê por
  `IEntitlementSnapshotReader.readAll` + `saverLimits.ts`, nunca pela regra "ausente = ilimitado" do resto do projeto.
- Contatos distintos: vínculo já existente não consome; contato da base que ganha o primeiro vínculo deste tenant
  consome. Ao estourar → 403 `PLAN_LIMIT_REACHED`.
- **Plano de Afiliados nunca dá Saver**: o produto exige linha `SAVER` ativa (cobrança ou concessão manual
  `PUT /admin/tenants/:tenantId/products/SAVER`). As compartilhadas só são gravadas pelo merge do acesso por produto.
- Compra: o botão "Assinar <plano>" da vitrine abre `/redirect/saver-<lite|pro|max>-<mensal|anual>` (`saverCheckoutPath`).
  Os 6 links nascem na migration `20261117130000_add_saver_checkout_redirect_links` (só `INSERT … ON CONFLICT (slug) DO
  NOTHING`: slug existente não é tocado) apontando para os checkouts Cakto, já ligados ao webhook da central. Trocar destino =
  Plataforma → Links de redirecionamento, sem deploy.
- Preço: só vitrine (`features/saver/plans/catalog.ts`), nunca no banco. Valores em
  [`produto-roadmap.md`](produto-roadmap.md#planos-do-saver-decisões-de-2026-11-10-2026-11-11-e-2026-11-17).

## Vitrine de planos (app 0.134.0)

`/saver/plans` usa o kit das vitrines (`app/src/components/planShowcase/`, ver [`planos.md`](planos.md)): herói com o selo
de 7 dias, cartões LITE/PRO/MAX, garantia + "Antes de assinar", diferenciais, 3 passos, perguntas e faixa de confiança.

- Arquivos: `features/saver/plans/` (`SaverPlansHero`, `SaverPlanCard`, `SaverPlanGuide`, `saverPlansStyle.ts`,
  `catalog.ts`, `strings.ts`) e `pages/SaverPlansPage.tsx`. Preço e textos vêm do catálogo; o plano atual vem de
  `GET /subscription` só para marcar o cartão.
- **Limites gravados**: os cartões mostram o que está em `plan_entitlement_presets` (o que o super admin edita em
  `/admin/plan-entitlements` e a conta recebe ao assinar), lido por `GET /saver/plans` → `{ plans: [{ planSlug, groups,
  contacts, groupScansPerDay, autoRefreshEnabled, whatsappSessions }] }` (`null` = ilimitado; chave sem preset = 0;
  `whatsappSessions` `null` = preset sem número, a vitrine usa o do catálogo). `ListSaverPlanLimitsUseCase` usa a mesma
  leitura do detalhe da conta no admin (`ISaverAdminReader.planPresets` + `readSaverLimits`).
  - Guarda: só `authHook` + a regra de `/saver/access` (membro da conta e audiência); fora dela, 403 `SAVER_UNAVAILABLE`.
    Fica **fora do gate de produto** (quem não tem o plano precisa ver; exceção em `UNGATED_PRODUCT_ROUTE_EXCEPTIONS`).
    Nunca devolver preço nem dado de conta por ela.
  - Painel: `useSaverPlanCatalog` (`useShowcaseLimits` do kit + `withSaverPlanLimits`). Enquanto carrega ou se a leitura
    falhar, valem os limites de `catalog.ts`, sem esqueleto nem erro; plano com resposta fora do contrato fica com o
    catálogo. Texto que cita quantidade é função em `strings.ts` (singular, zero, milhar, milhão, ilimitado): nunca
    escrever número de limite fixo em texto. MAX que deixa de ser ilimitado troca o "Ideal para" por `fitWhenLimited`.
  - `catalog.ts` continua sendo o padrão e segue travado contra `SAVER_PLAN_PRESETS` pelo teste ao lado.
- Identidade: verde-azulado → azul (`saverPlansStyle.ts`), com 4,5:1 para texto nos dois temas. Não usar o calor do
  Aquecedor, nem `primary`/`secondary` de Afiliados, nem o verde `success` (é o do "Seu plano").
- Economia do anual: `saverAnnualSavings`/`saverMaxAnnualDiscountPercent` calculam do catálogo (pela parcela em 12x,
  percentual arredondado para baixo). Não existe preço "de": nunca passar `strike` ao `ShowcasePrice`.
- Textos só em `plans/strings.ts`; `catalog.test.ts` trava o que não pode ser dito. A vitrine **não promete**: número ou
  nome de cada membro (número oculto fica só com identificador e fora do vCard); proteção do número contra restrição
  (só descreve o ritmo e diz que a decisão é do WhatsApp); celular desligado (só o computador; a conta do celular segue
  ativa); lista navegável no painel (o cliente recebe arquivo e contagens).
- "Antes de assinar" traz uma linha de uso responsável (dados de pessoas, LGPD, o Saver não envia mensagens). É texto de
  vitrine, não o aviso com aceite versionado da D4 (T31), que segue pendente.
- **Atualização diária**: o cartão lista "Atualização diária dos grupos salvos" no PRO/MAX porque é o entitlement
  `saver_auto_refresh_enabled` do plano, mas a execução diária é a T29 (P2), ainda não implementada. Não dar mais destaque
  a ela (herói, diferenciais, perguntas) enquanto a T29 não entrar.
- Mudou limite no preset do código (`SAVER_PLAN_PRESETS`) → `catalog.ts` e o teste ao lado. Mudou a promessa de garantia → só no `strings.ts` do kit.

## Audiência "Só super admin"

- Chave `saver` em `platform_settings.feature_audience`, lida a cada pedido. Valor inicial: env `SAVER_AUDIENCE`
  (`super_admin` padrão | `entitled`); depois só a flag "Só super admin" em `/admin/plan-entitlements` manda (linha
  "Saver" sem colunas de plano). Não ler a env em código novo.
- **Ligada = super admin e contas com o produto `SAVER` ativo** (liberado à mão em "Liberar conta" ou comprado). Mesma
  regra do Aquecedor (decisão do dono, 2026-12-04): sem ela, a conta que o super admin libera não enxergava o módulo.
  Para as demais contas o item nem aparece. Desligada = todo membro vê o item e o cadeado vem do produto.
- `saverAudienceHook` roda **depois** do gate de produto em `/saver/*` (ordem `authHook` → `tenantHook` → gate →
  audiência; diferente do Aquecedor, onde a audiência vem antes e responde 404). Conta sem o produto continua como
  sempre: 403 `PRODUCT_UNAVAILABLE` do gate. O hook confere o produto de novo por conta própria (não depende da ordem):
  audiência ligada e conta sem produto → 403 `SAVER_UNAVAILABLE`.
- `GET /saver/access` (só `authHook`) diz ao painel se o item aparece, sem 403. Sempre exige membro válido da conta do
  `X-Tenant-Id` (produto ativo de outra conta não abre o item a quem não é dela). Aberta: não olha o produto. Ligada:
  além de membro, produto `SAVER` ativo (falha de leitura do produto = invisível).
- Super admin passa o gate de produto e a audiência (piloto no próprio tenant sem plano).
- Fechar a audiência **não tira** o Saver de quem já tem o produto. Para tirar: desligar o produto da conta.
- Piloto (SAVER-47): super admin em tenant **sem** o produto `SAVER` usa os limites do preset `SAVER_MAX` (`effectiveSaverLimits`/`isSaverPilot` em `domain/services/saverLimits.ts`, via `loadSaverLimits`) no resumo (`pilot: true`), no pedido, na config e no teto de contatos do job (item `requestedBySuperAdmin`). Tenant com o produto usa os entitlements, mesmo para super admin. Não estender o piloto a ADMIN nem criar cache de limites.

## Permissões

`saver/domain/services/saverPermissions.ts` (`canSaver`), checado no use case. `ADMIN`/`SUPER_ADMIN`: ver, extrair,
exportar, configurar. `OPERATOR`: ver e extrair; exportar só com liberação.

**Liberação de exportar**: tabela `saver_export_grants`, FK composta para `user_tenants` com cascade (sair do tenant
apaga a liberação). Só `ADMIN` liga/desliga (`GET /saver/permissions`, `PUT /saver/permissions/:userId`); alvo tem de
ser `OPERATOR` do mesmo tenant. `AuditLog SAVER_PERMISSION_CHANGED` só com ids. Sem RBAC geral.

## Rotas

`/saver/*` (`authHook`, `tenantHook`, gate `SAVER`, audiência): `GET /overview` (limites, uso, permissões efetivas,
config, `queueRunning` = flag do job ligada **e** leituras não pausadas pelo super admin), `GET /sessions/:sessionId/groups`, `POST /extractions` (1–50 grupos),
`GET /extractions/:id`, `POST /extractions/:id/cancel`, `GET /groups`, `DELETE /groups/:id` (remoção lógica),
`GET|PUT /permissions…`, `POST /exports`, `GET|PUT /config`. Nenhuma rota de tenant devolve nome, telefone ou LID em JSON.

## Grupos da sessão: membros e comunidades

`GET /sessions/:sessionId/groups` devolve por grupo `memberCount` (null = desconhecido), `kind` e `selectable` +
`unselectableReason`. Vem de `ParticipatingGroupInfo` (contrato do engine), na mesma chamada `groupFetchAllParticipating`
já em cache: `memberCount = size ?? participants.length`; `kind` por `isCommunity` (`COMMUNITY`, comunidade "pai") e
`isCommunityAnnounce` (`COMMUNITY_ANNOUNCE`, grupo de avisos), senão `GROUP`. Tipos do Baileys só no adapter.

- Comunidade "pai" não tem conversa nem membros próprios (o WhatsApp devolve só a administração dela): `selectable:
  false`, `unselectableReason: COMMUNITY_PARENT` (regra em `domain/services/saverGroupKind.ts`). `POST /extractions`
  com ela → 400 `VALIDATION_ERROR` antes de gravar. Para ler os membros da comunidade, use o grupo de avisos: ele
  reúne todos os membros.
- Painel: "N membros" (pt-BR, `—` se desconhecido), selo com Tooltip para comunidade/avisos, total de membros dos
  marcados ao lado do limite por pedido, botão de copiar nome (copia o nome real mesmo com `saver.groupNames`
  borrado; Tooltip e `aria-label` não mostram o nome nesse caso).

## Base de contatos da plataforma

- `saver_contacts` **não tem `tenantId`**: um contato por pessoa, `phone` e `lid` únicos no banco. O tenant chega aos
  contatos só por `saver_group_memberships`/`saver_groups` filtrando `tenantId` (repositórios separados:
  `ISaverMembershipRepository` × `IPlatformSaverContactRepository`).
- O vínculo guarda o nome **como lido no grupo do tenant**, `isAdmin`, primeira e última extração e a extração que
  leu. A exportação do tenant usa esse nome, nunca `contact.name` (que pode vir de outro tenant).
- Telefone é o dado principal: leitura só preenche campo vazio; nunca apaga nem troca telefone guardado. Fusão só
  quando a mesma leitura traz LID e telefone que estavam em contatos distintos; nunca por nome.
- **Só super admin**: `/admin/saver/*` (`authHook` + `saverSuperAdminHook`, fora do gate de produto):
  `GET /contacts` (busca, tenant, período; **cursor keyset assinado**, escopo = hash dos filtros; inválido = 400,
  nunca offset), `GET /contacts/:id` (vínculos: tenant, grupo, data e hora), `POST /exports` (CSV por stream).
  Toda consulta grava `SAVER_PLATFORM_VIEWED`; exportação grava `SAVER_PLATFORM_EXPORTED` com filtros e contagem.
- **Filtro por país e DDD** (`ddi`, `ddd`), igual na lista, na exportação e nos indicadores: é o começo do telefone
  (`phone` guarda só dígitos com DDI, então `phone LIKE '<ddi><ddd>%'`). `ddi` precisa ser um código de país inteiro
  (1 a 3 dígitos: `5` e `551` são recusados); `ddd` tem 2 dígitos e só vale com `ddi = 55`. Fora disso, 400. Contato só
  com LID nunca casa quando há DDI. Os dois entram no escopo do cursor assinado (cursor de outro DDI/DDD = 400) e na
  auditoria (não são dado pessoal). Índice `saver_contacts_phone_pattern_idx` (`text_pattern_ops`, migration
  `20261117140000`): o índice único de `phone` não atende prefixo fora da collation C. O padrão entra no SQL como
  literal conferido (`^\d{1,5}$`), porque `LIKE` com parâmetro não usa índice no plano genérico.
- **Indicadores** `GET /admin/saver/contacts/summary` (mesmos filtros, sem cursor) →
  `{ total, filtered, withPhone, lidOnly, topDdi[≤5], topDdd[≤8], ddiBase, dddBase }`. `total` = base inteira;
  `filtered` = casa com os filtros, partido em `withPhone`/`lidOnly`. Os rankings ignoram o próprio filtro de DDI/DDD
  (a tela destaca a barra filtrada sem as outras sumirem); `topDdd` só vem com `ddi = 55` e só com DDD em uso;
  `ddiBase`/`dddBase` são o total de cada ranking (base das porcentagens) e somam só o que o ranking soma:
  telefone sem DDI reconhecido (ex.: começando por 0) fica fora de `ddiBase` e DDD inexistente fora de `dddBase`;
  os dois seguem contando em `withPhone`. Uma contagem por prefixo de 4 dígitos (`GROUP BY LEFT(phone, 4)`) dobrada por
  `domain/services/phoneRegions.ts`: DDI tem 1 a 3 dígitos e os códigos não são prefixo um do outro, então a função
  conhece os de 1 e 2 dígitos e o resto tem 3. `SET LOCAL statement_timeout` de 3 s na mesma transação das duas
  contagens; estourou = 503 `SAVER_SUMMARY_UNAVAILABLE`.
  **Auditado** como a lista: `SAVER_PLATFORM_VIEWED` com `kind: 'summary'`, filtros (nunca o texto da busca) e
  `count`. Com `search`, a contagem responde se um nome ou LID existe na base, então é consulta a dado pessoal.
- **Custo conhecido** (medido em 2026-11-17: produção tem cerca de 2 mil contatos): o resumo conta a base inteira a
  cada chamada (`COUNT(*)` + agrupamento por prefixo) e o índice `saver_contacts_phone_pattern_idx` é criado sem
  `CONCURRENTLY` (o migrate roda em transação; trava escrita na tabela durante a criação). Aceitável neste tamanho.
  Rever quando a base passar de ~500 mil contatos: contador agregado ou cache para o resumo, e índice novo criado
  à mão com `CONCURRENTLY` antes do deploy.
- Painel (`features/saverAdmin/`): faixa de indicadores com as barras de país/DDD (clicar filtra, clicar na ativa
  remove), filtros País (DDI) com "Outro código…" e DDD (só com o Brasil), telefone com DDI/DDD destacados, selo
  "Só LID", lista em cartões abaixo de `md` e rodapé "Mostrando X de Y" (Y = `filtered`). Os indicadores carregam à
  parte (`usePlatformContactsSummary`): se falharem, aviso discreto com "Tentar de novo" e a lista segue, com o
  rodapé só na quantidade exibida. A contagem fica guardada com os filtros a que responde: durante a troca de
  filtro a tela mostra o resumo anterior inteiro (esmaecido) e o rodapé só usa o total quando ele é dos filtros da
  lista. Campos de filtro alteram o estado por atualização funcional (o DDI digitado é aplicado por timer de 400 ms
  e não pode desfazer outra escolha) e toda escrita passa por `updateFilters` da página, que aplica
  `normalizePlatformFilters` (DDD só com `ddi = 55`, num lugar só); a leitura do salvo passa por
  `readPlatformFilters` (`deserialize`), que aplica a mesma regra e descarta forma ou DDI inválidos. Barras ficam desabilitadas enquanto o resumo na
  tela é de outros filtros. Código de país começando por 0 é recusado no painel e na API. Nomes de país e região de
  DDD ficam em `strings.ts`.
- Não fazer: `substring(phone, 1, 2)` para achar o DDI; `limit`/`offset` vindo do painel; borrar os indicadores
  como se fossem contato; tirar a auditoria do resumo; devolver contato no resumo; `trim` em `ddi`/`ddd` (o schema
  da rota já exige só dígitos); aceitar DDD com outro país; salvar lista ou
  indicadores no navegador (só os filtros, `usePersistedState` versão 1).

## Painel do super admin

`/api/admin/saver/*`: `authHook` + `saverSuperAdminHook`, fora do gate de produto e da audiência; o use case confere o
super admin de novo. **Nenhuma rota daqui
devolve contato**: só contas, contagens e configuração. Por isso estas não gravam `SAVER_PLATFORM_VIEWED` (a auditoria
de consulta é da base de contatos, que segue igual).

| Rota | O que faz |
| --- | --- |
| `GET /overview` | Motor (`workerEnabled` = flag deste ambiente, `extractionPaused`, `queueRunning`), contas por plano/situação/origem, grupos salvos e removidos, contatos na base, fila (`ready`/`waiting`/`running`/`failedLast24h`), sessões em pausa agora por motivo, extrações de 14 dias por dia e estado, exportações de 14 dias por dia (auditoria `SAVER_EXPORTED` × `SAVER_PLATFORM_EXPORTED`) |
| `GET /accounts` | Contas com linha `SAVER`: plano, situação, origem (`ADMIN` × `BILLING`), uso × limite de grupos e leituras em 24 h (`usage.contacts.used` vem sempre `null`: a lista não conta contatos), sessões, última extração. Filtros `plan`, `status`, `search`; página fixa de 25 por cursor keyset assinado |
| `GET /accounts/:tenantId` | Qualquer conta (com ou sem o produto, mesmo suspensa): o mesmo + contatos distintos da conta (`usage.contacts.used`; `null` com `contactsUnavailable: true` se a contagem passar de 3 s, sem 503), `planLimits` (limites de LITE, PRO e MAX pelo preset gravado), `affiliatePlanSlug`, fila da conta, sessões em pausa, 10 últimas extrações. Sem linha `SAVER` → `product: null` |
| `GET /tenants/search?search=` | Busca para liberar: qualquer conta por nome ou slug, ≥ 2 letras, até 20, com `productActive` e `planSlug` do Saver |
| `GET` · `PUT /settings` | Configuração do motor (abaixo) |

- **Liberar conta**: a busca só acha a conta; a concessão é a rota genérica `PUT /admin/tenants/:tenantId/products/SAVER`
  (`{ status, planSlug }`, [`acesso-por-produto.md`](acesso-por-produto.md)). A busca é a mesma do Aquecedor:
  `SearchTenantsByProductUseCase` + `PrismaTenantProductSearch` em `tenants`, presa ao produto no container de cada
  módulo. `modules/saver` e `modules/warmer` não se importam.
- **Dias** das séries em `America/Sao_Paulo`, sempre 14 itens (zeros preenchidos), do mais antigo para hoje.
- **Uso × limite** das contas: contado como o tenant vê (`countActive`, `countDistinctContacts`, `countScansSince`);
  limite pelo snapshot `saver_*` da conta (`readSaverLimits`: ausente = 0, `null` = ilimitado). Produto inativo ou
  ausente mostra o que a conta tem de fato (normalmente 0). `sessions` = WhatsApp não excluídas, fora as de aquecimento.
- **Lista de contas** só traz quem tem linha `SAVER`. A conta piloto do super admin (sem linha) aparece na busca e no
  detalhe, não na lista.
- **Cursor** (`platformSaverContactCursor.ts`): escopo = hash de `plan`/`status`/`search`. Adulterado ou de outro filtro
  = 400 `SAVER_CURSOR_INVALID`. O schema descarta `limit`/`offset` vindos do painel.
- **Orçamento de tempo**: cada leitura roda numa transação com `SET LOCAL statement_timeout = '3s'`; estourou = 503
  `SAVER_OVERVIEW_UNAVAILABLE` (o painel oferece "tentar de novo").
- **Custo conhecido, sem índice novo** (não medido em produção; a base tinha cerca de 2 mil contatos em 2026-11-17,
  então pedidos e itens são poucos): a visão geral faz contagem na tabela inteira de `saver_groups`, de `saver_contacts` (o mesmo
  `COUNT` já aceito nos indicadores) e dos itens pendentes ou falhos em 24 h; as séries leem `saver_extractions` (uma
  linha por pedido) pela data e `audit_logs` pelo índice de `action`. A lista faz 5 subconsultas por conta, nos
  índices por `tenantId`, em 25 contas, todas de custo pequeno (não crescem com os contatos da conta). Rever junto
  com o resumo da base (~500 mil contatos): índice em `saver_extractions("createdAt")`.
- `PrismaSaverAdminReader` nunca lê `saver_contacts`: o total vem de `IPlatformSaverContactRepository.countAll()`
  (trava estática `saverTenantIsolation.test.ts`).
- **Contatos por conta só no detalhe** (2026-12-04). O `COUNT(DISTINCT contactId)` estava na lista e crescia com a
  conta: medido em banco descartável, 25 contas com 100 mil vínculos cada levavam 2,4 a 2,9 s (≈ 100 ms por 100 mil
  vínculos), ou seja, 503 **permanente** da página na Render. Agora a lista não lê `saver_group_memberships` (teste:
  responde com a tabela travada) e o detalhe conta uma conta só, em transação própria com os mesmos 3 s; estourou =
  `usage.contacts.used: null` + `contactsUnavailable: true`, e o resto da conta responde. Uma conta sozinha só passa
  dos 3 s com milhões de vínculos; aí o caminho é contador agregado por conta. Testes:
  `PrismaSaverAdminReader.int.test.ts` (tempo máximo vira 503, `SET LOCAL` não fica no pool, conta de 120 mil vínculos).
- **Limites dos planos no diálogo** (`planLimits` do detalhe): lidos de `plan_entitlement_presets`, o mesmo que a
  concessão aplica e que `/admin/plan-entitlements` edita. Chave ausente no preset = 0. O painel não usa o catálogo
  da vitrine (`features/saver/plans/catalog.ts`) para limite, só para o nome do plano.

### Painel (`/admin/saver/*`, app 0.135.0)

Item **Saver** da seção Plataforma (era "Base de contatos"). Quatro abas por sub-rota, cada uma lê os próprios dados
(`pages/admin/AdminSaverPage.tsx`, `features/saverAdmin/`; detalhes de navegação em
[`navegacao-produtos.md`](navegacao-produtos.md)):

| Aba | Rota | Conteúdo |
| --- | --- | --- |
| Visão geral | `/admin/saver/overview` | faixa do motor, indicadores, contas por plano e origem, pausas, extrações e exportações de 14 dias |
| Contas | `/admin/saver/accounts` | lista por cursor, uso × limite de grupos e leituras (contatos só em "Gerenciar"), "Liberar conta" (`?release=1` = conta ativa do super admin; senão o id) |
| Base de contatos | `/admin/saver/contacts` | a tela antiga de `/admin/saver`, sem mudança de regra: mesmas rotas `/contacts*`, mesma auditoria `SAVER_PLATFORM_*`, mesmas chaves de `usePersistedState` |
| Configurações | `/admin/saver/settings` | chave geral, motor e atalho para a audiência em `/admin/plan-entitlements` |

- `/admin/saver` redireciona para a visão geral.
- Privacidade: tela `saverAdmin` em `privacyFlags.ts`; nome e endereço das contas usam `saverAdmin.tenantNames` em
  todas as abas (lista, busca e campo do diálogo).
- **Liberar conta × cobrança** (conferido em `writeBillingProductRow` e `decideReconcile`): a concessão grava
  `source = ADMIN`. Conta **sem** assinatura do Saver: o plano fica até alguém suspender, a cobrança nunca corta.
  Conta **com** assinatura ativa na central: a conferência (1×/h) e a renovação religam o produto suspenso pelo
  suporte e devolvem o plano da assinatura, mantendo `source = ADMIN`; daí em diante o cancelamento não corta mais.
  O diálogo avisa os dois casos. Não vender a ideia de "suspender" cliente pagante por esta tela: cancela-se a
  assinatura (ou bloqueia-se a conta).
- A moldura do diálogo (`features/productRelease/`) e os hooks de lista/recurso são os mesmos do Aquecedor.

### Configuração do motor

`platform_settings` chave `saver_engine` (`domain/services/saverEngineSettings.ts`). Nunca gravada = padrões =
comportamento de antes (teste: os padrões batem com as constantes de `ProcessNextSaverItemUseCase.ts`).

| Campo | Padrão | Faixa | Efeito |
| --- | --- | --- | --- |
| `extractionPaused` | `false` | — | Chave geral: o motor não pega leitura nova em nenhuma sessão |
| `scanGapSeconds` `[mín, máx]` | `[3, 5]` | 2–600 s, mín ≤ máx | Intervalo sorteado entre leituras da mesma sessão |
| `pauseMinutes` | 15 | 5–1440 | Pausa da sessão no limite de taxa ou engine indisponível |
| `maxAttempts` | 3 | 1–10 | Tentativas até `FAILED` |
| `backoffBaseSeconds` | 30 | 10–3600 | Espera = base · 2ⁿ |
| `itemMaxAgeHours` | 24 | 1–168 | Item adiado mais velho que isto vira `FAILED` |
| `contactsAlertThreshold` | 500.000 | 1.000–100.000.000 | Contatos de uma conta que disparam o aviso em log |

- `PUT /settings` `{ settings (completa), expectedUpdatedAt }`: validação com `meta.field` (400
  `SAVER_SETTINGS_INVALID`; campo desconhecido ou faltando também), concorrência otimista por `updatedAt` (409
  `SAVER_SETTINGS_CONFLICT`), auditoria `SAVER_SETTINGS_UPDATED` com a diferença campo a campo (migration
  `20261204100000_add_audit_action_saver_settings`, só valor novo no enum).
- Leitura: `RefreshingSaverEngineSettingsProvider` (memória do processo, relê a cada 30 s, falha mantém o último valor
  bom; é só cache de leitura do banco). Ligado e desligado junto com o job, então só existe no `worker`. O passo lê
  `current()` a cada tick; antes da primeira leitura boa o tick não extrai (não dá para saber se a chave geral está
  ligada). No `http`, `GET /settings`, a visão geral e o `queueRunning` do tenant leem o banco direto.
- **Chave geral** (`extractionPaused`): nada é cancelado, nenhuma sessão cai, pedidos novos seguem aceitos e ficam
  `QUEUED`; a manutenção 1×/h continua. O tenant vê "fila parada". Ao desligar, o motor retoma em até 30 s.
  Atenção: pausa longa não envelhece item sozinha, mas item que for adiado depois de `itemMaxAgeHours` falha.
- Pisos de 2 s e 5 min protegem o número do cliente. Ficaram fixos (não configuráveis): tick de 2 s, trava do item
  60 s, volta de sessão desconectada 60 s, conflito 5 s, manutenção 1×/h.
- Campo novo em `saver_engine`: a leitura é tudo ou nada (`parseSaverEngineSettings`: linha com campo faltando ou
  sobrando = padrões inteiros, **inclusive `extractionPaused: false`**). Ao criar um campo, a leitura tem de aceitar a
  linha antiga (valor padrão para o campo ausente), senão o deploy desfaz em silêncio a pausa geral e os ajustes.
- Boot do `worker`: sem a primeira leitura boa o tick não extrai; a leitura é tentada de novo a cada 30 s (prazo de
  5 s por tentativa) e a falha gera um `warn` por sequência (`saver settings refresh failed`). Banco fora no boot =
  extração volta sozinha até 30 s depois de o banco voltar.
- Não fazer: ler as constantes `SAVER_PAUSE_MS`, `SAVER_MAX_ATTEMPTS` etc. em código novo (são só o padrão); guardar
  `current()` em variável; baixar os pisos; usar a chave geral para "derrubar" extração em curso (ela não faz isso).

## Exportação do tenant

`POST /saver/exports` `{ format: CSV|VCARD, groupIds | "all", options }` → `ExportSavedContactsUseCase`.

- Permissão, validação e `COUNT` antes do primeiro byte; nada a exportar → 422.
- Stream (`Readable.from` de gerador keyset em lotes de 1.000), sempre: o MAX não tem teto de contatos.
- CSV: `Nome,Telefone,LID,Extraído em` (+ `Grupo` com uma linha por grupo); fórmulas neutralizadas; datas em
  `America/Sao_Paulo`. vCard pula quem não tem telefone. Opções: prefixo no nome, remover administradores.
- `AuditLog SAVER_EXPORTED` com formato, filtros e quantidade; nunca nome ou número.

## Extração (job)

- Pedido grava `saver_extractions` + itens `QUEUED` numa transação; valida `saver_groups` e leituras/dia; ignora grupo
  já pendente (índice único parcial).
- `SaverExtractionJob` (tick 2 s, sem sobreposição) pega só sessões com lease vivo **deste processo** e sem
  `deletedAt`; claim de 1 item por `FOR UPDATE SKIP LOCKED`. Ritmo: 1 grupo a cada 3–5 s por sessão (padrão;
  intervalo, pausas e tentativas são da "Configuração do motor"), guardado em
  `saver_session_states` (banco, não memória). `engine.getGroupMembers` não busca foto nem usa `groupMetadataCache`.
- Antes de ler, sem produto `SAVER` ativo → itens do tenant cancelados.
- Manutenção 1×/h sob o lease `saver-maintenance`: `CloseOrphanSaverExtractionsUseCase`. Nenhum job apaga contato.
- Flag `SAVER_EXTRACTION_WORKER_ENABLED` (padrão `false`; `.env` aponta para produção). **Ligar no `http` e no
  `worker`**: o job só sobe no `worker` (`jobs.has('saverExtraction')`), mas `queueRunning` do resumo, servido pelo
  `http`, lê a mesma flag. Desligada = aviso "fila parada" no painel.

## Erros e pausas

Tempos e tentativas abaixo são os padrões da "Configuração do motor".

| Caso | Tratamento |
| --- | --- |
| Limite de taxa (`ENGINE_RATE_LIMITED`, 429) | sessão pausada 15 min (`pausedUntil`); item volta sem contar tentativa |
| Engine indisponível | pausa de 15 min; conta tentativa (3ª = `FAILED`), senão grupo inacessível pausaria para sempre |
| Sessão desconectada | item volta em 60 s, sem contar tentativa |
| Grupo inexistente/sem acesso | `FAILED`; extração termina `PARTIAL` |
| Outros | backoff 30 s · 2ⁿ, `FAILED` na 3ª |
| Sessão Telegram | `ENGINE_OPERATION_UNSUPPORTED` (só WhatsApp) |

## Sessão excluída e grupo removido

- Exclusão de sessão é **lógica** (`sessions.deletedAt`): FK não dispara. A manutenção cancela itens pendentes dessa
  sessão e fecha a extração (`PARTIAL` se algo foi concluído, senão `CANCELLED`). Grupos e contatos ficam exportáveis.
- Grupo é único por `(tenantId, groupJid)`: reler por outra sessão atualiza o mesmo registro.
- Remover grupo = `removedAt`: sai da lista e do limite, cancela pendentes; vínculos e contatos ficam. Extrair de novo
  reativa.

## LID

Membro com número oculto vem só com LID (sem sufixo, só dígitos). Fica guardado, entra no CSV (coluna LID) e fica
fora do vCard. Só-telefone e só-LID da mesma pessoa viram dois contatos até uma leitura trazer o par. O par LID de
participante de grupo mora aqui, não no chat ([`chat-ingestao-por-entitlement.md`](chat-ingestao-por-entitlement.md)).

## Número oculto: o que conseguimos recuperar e o que não

O WhatsApp só entrega o telefone dos membros de grupo de comunidade/avisos para quem é **admin** do grupo. Sessão
que lê como membro comum recebe só LID (produção, 2026-11-17: 4/957, 3/219 com número, todos admins). É limite da
plataforma, não erro de leitura.

Recuperamos, sempre sem consulta nova ao WhatsApp:

| Fonte | Onde | O que rende |
| --- | --- | --- |
| Mapa local LID→telefone da sessão | `engines/baileys/group/resolveLocalLidPhones.ts`, chamado em `getGroupMembers`; usa `lidMapping.getPNsForLIDs` (só cache + key store `lid-mapping`, persistido em `session_auth_keys`), blocos de 500 | Telefone de quem a sessão já viu: postou em grupo, conversou 1:1, veio no histórico. Pouco (≈ 5 % num grupo de 219), de graça |
| Contatos do próprio tenant | `ISaverKnownContactReader` → `PrismaSaverKnownContactReader` (lê `chat_contacts` por `tenantId`), `enrichWithKnownContacts` antes do `mergeGroupRead` | Telefone do só-LID com par visto em conversa 1:1 do tenant; nome para quem veio sem nome (casa por LID ou telefone) |
| Sessão admin | Painel: selo "Você é admin", aviso "Números ocultos: esta sessão não é admin", filtro "Sou admin" (`selfIsAdmin` na listagem = `canInvite` do engine) | Ler com a sessão do número que é admin traz todos os números. É a única forma de recuperar a maioria |

Regras: falha em qualquer fonte = membro segue sem telefone, a leitura nunca cai. O nome vindo de `chat_contacts`
(`tenantName`) entra **só no vínculo do tenant**; nunca em `saver_contacts.name` (SAVER-46). O telefone descoberto
vai para a base como qualquer telefone lido. Nome que é só número não conta como nome. `groupMetadata` quase nunca
traz nome: coluna Nome vazia no CSV é falta de nome na origem, não erro.

Continua impossível: número de quem nunca interagiu com a sessão nem com o tenant, em grupo onde a sessão não é
admin. Enriquecimento passivo (aprender par/nome quando o membro posta) é a T30, ainda não implementada.

**Proibido** (risco de banimento do número do cliente): USync, `onWhatsApp`, `fetchStatus`, `profilePictureUrl` ou
qualquer IQ por membro; `getLIDForPN`/`getLIDsForPNs` em lote (dispara USync quando falta no mapa); abrir conversa
ou enviar mensagem para descobrir número; usar contato ou nome de outro tenant.

## Pendências jurídicas (bloqueio de venda em escala)

Com a base sendo da plataforma, a CopySync vira controladora de dado pessoal de terceiros. Antes de vender em escala,
o dono decide com apoio jurídico: termos avisando o tenant de que a plataforma guarda os contatos, base legal, canal de
exclusão a pedido do titular e regra de retenção.

- **D4** aviso de uso responsável com aceite versionado (T31): só começa quando o dono avisar.
- **D5** retenção/expurgo (T32): sem regra, nada é apagado sozinho; `tenant_products.inactiveSince` já existe.

## O que não fazer

- Tratar chave `saver_*` ausente como ilimitada; omitir `telegram_sessions: 0` do preset.
- Criar rota de tenant com nome, telefone ou LID em JSON; ler `saver_contacts` em caminho de tenant sem passar pelo
  vínculo com `tenantId`; usar `contact.name` em arquivo de tenant.
- Expor a base a quem não é `SUPER_ADMIN`; consultar a base sem `AuditLog`.
- Registrar nome, número ou LID em log ou auditoria (só ids, filtros e contagens).
- Apagar ou sobrescrever telefone guardado; fundir contato por nome ou heurística; duplicar contato.
- Liberar comunidade "pai" para leitura ou buscar `groupMetadata` por grupo só para contar membros na listagem.
- Consultar o WhatsApp por membro para revelar número oculto (lista em "Número oculto").
- Buscar foto de perfil; alterar `getGroupParticipants`, `groupMetadataCache` ou eventos do adapter.
- Importar `chat`, `campaigns`, `automation`, `link-rotation` ou `storefront` em `modules/saver`.
- Extrair em rota HTTP ou em job singleton de cluster; guardar ritmo em memória.
- Ligar `SAVER_EXTRACTION_WORKER_ENABLED` fora da Render; ler `SAVER_AUDIENCE` em código novo.
- Enviar mensagem a membros extraídos; criar RBAC geral; guardar preço no banco.
- Devolver contato em rota nova de `/admin/saver` fora de `/contacts*`; ler `saver_contacts` em `PrismaSaverAdminReader`.
- Contar contatos por conta na lista de contas (`listAccounts`) ou tirar limite de plano do catálogo da vitrine no admin.
- Aceitar `limit`/`offset` na lista de contas; criar outra busca de contas por produto (usar a de `tenants`).
- Importar `warmer` em `modules/saver` (ou o contrário): o que é comum mora em `tenants` ou `shared`.
- Esconder o Saver de conta com o produto ativo por causa da audiência; estender o piloto além do super admin.
