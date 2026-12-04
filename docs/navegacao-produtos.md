# Navegação por produtos (menu do painel)

Desde app 0.61.0 o menu lateral deixa de ser lista plana e passa a agrupar telas por **produto**.
Cada produto é um acordeão com seus itens; produto "em breve" aparece desabilitado, sem filhos,
para o cliente já ver o que vem. Catálogo e status dos produtos: seção "Produtos (menu)" de
[`produto-roadmap.md`](produto-roadmap.md). Nomes em código seguem o recurso (white label), nunca a marca.

## Estrutura

Fora dos produtos: **Dashboard** (`/dashboard`) no topo; seção **Plataforma** só super admin
(`/admin/ai`, `/admin/link-domains`, `/admin/workers`, `/admin/saver` e `/admin/warmer` com abas por sub-rota, `/admin/redirect-links` — [`redirect-links.md`](redirect-links.md)); bloco inferior **Privacidade**
(ação: abre o diálogo, não é rota), **Configurações** (`/settings/*`, `matchPrefix`).

Filhos de Configurações ficam no `SettingsLayout` (`features/settings/components/`), não em `model.ts`:
Sessões (`/settings/sessions`), Assinatura (`/settings/subscription`, [`assinatura.md`](assinatura.md)),
Conta, IA e Extensão. Assinatura é do tenant (um `planSlug`), por isso fica aqui e não num produto.

| Produto | `status` | Filhos | Rota | Selo |
|---|---|---|---|---|
| Afiliados | `available` | Gerador de ofertas | `/offers` | |
| | | Monitoramento | `/monitoring` | |
| | | Grupos de disparo | `/broadcast-groups` | |
| | | Gestor de Links | `/link-rotation` | |
| | | Página de Ofertas | `/storefront` | PRO |
| | | Story de Oferta | `/offer-story` | MAX |
| | | Caçador de Ofertas (só com `offerHunterVisible`) | `/offer-hunter` | MAX |
| | | Credenciais de afiliado | `/affiliates/credentials` | |
| | | Tutoriais | `/affiliates/tutorials` | |
| | | Planos | `/affiliates/plans` | |
| CRM & Automação | `soon` | Chat (só super admin) | `/chat` | |
| Gestor de Grupos | `soon` | — | — | |
| Saver | `available` só com audiência (`/saver/access`); sem o produto = cadeado | Grupos, Configurações, Planos; Saver (seção Plataforma, super admin) | `/saver`, `/saver/settings`, `/saver/plans`, `/admin/saver/*` | |
| Aquecedor de Chip | `available` só com audiência (`/warmer/access`); sem o produto = cadeado | Números, Planos; Aquecedor (seção Plataforma, super admin) | `/warmer`, `/warmer/plans`, `/admin/warmer/*` | |
| Lotar Grupos | `soon` | — | — | |

Produto `soon` sem filho visível fica desabilitado (sem acordeão, `aria-disabled`, selo "Em breve").
Produto `soon` com filho visível para o usuário atual (CRM para super admin) abre normalmente.
Caçador de Ofertas: visibilidade vem da API (`GET /offer-hunts/access` → `useOfferHunterAccess` →
`buildNavigation({ offerHunterVisible })`, mesma consulta do guard `OfferHunterRoute`). Selo MAX; item com selo que não cabe
numa linha quebra em 2 (`ProductNavItem`), nunca encurtar o nome. Sem `superAdminOnly`: abrir ao público é desligar "Só super admin" em `/admin/plan-entitlements` ([`cacador-de-ofertas.md`](cacador-de-ofertas.md)).

**Produto travado** ([`acesso-por-produto.md`](acesso-por-produto.md)): `buildNavigation({ products })` recebe os produtos
do tenant (`useProductAccess`, vindo de `GET /tenants`). Produto `available` sem acesso ganha `locked: true` e fica só com
o item Planos; o acordeão mostra cadeado (`AppIcon` + `Tooltip`). Rotas do produto ficam sob `<ProductRoute product=…>`
(sem acesso → vitrine do produto). Enquanto os tenants não carregam, menu e guards mostram carregamento. Saver e
Aquecedor seguem `saverVisible`/`warmerVisible` (`GET /saver/access` e `GET /warmer/access`, audiência "Só super admin", [`saver.md`](saver.md),
[`aquecedor-de-chip.md`](aquecedor-de-chip.md)): invisível = o produto **some** do menu, sem cadeado nem "em breve". `WarmerRoute`
usa a mesma consulta; a vitrine `/warmer/plans` fica dentro dele e fora do `ProductRoute`.

## Onde fica cada coisa

| Peça | Arquivo | Nota |
|---|---|---|
| Textos (rótulos, selos, aria) | `app/src/features/navigation/strings.ts` | padrão i18n do painel; rótulos de produtos e itens de produto ficam aqui. Item da seção Plataforma usa o `navLabel` do `strings.ts` da própria feature (ex.: `infraCostsStrings.navLabel`, `featureUsageStrings.navLabel`); os itens do Aquecedor usam `warmerStrings.menu` |
| Modelo | `app/src/features/navigation/model.ts` | `buildNavigation({ isSuperAdmin })` → seções e `NavProduct[]`; `findActiveEntry(path)`; tipo `NavProduct` com `status: 'available' \| 'soon'` |
| Estado | `app/src/features/navigation/useNavigationState.ts` | produtos expandidos em `usePersistedState('navigation.expandedProducts', …, { scope: 'browser' })` |
| Acordeão (sidebar aberta) | `app/src/app/nav/ProductNavItem.tsx` | cabeçalho do produto + filhos |
| Sidebar recolhida | `app/src/app/nav/CollapsedProductNavItem.tsx` | ícone do produto; popover à direita com `MenuList` (setas, Home/End, Esc) |
| Item de 1º nível | `app/src/app/nav/NavLinkItem.tsx` | Dashboard, Plataforma e bloco inferior; selo inline; `aria-label` quando recolhido |
| Estilos compartilhados | `app/src/app/nav/navStyles.ts` | alturas, gap, chip "Em breve", anel de foco, `REDUCED_MOTION_QUERY` |
| Ícones dos módulos | `app/src/features/navigation/icons.ts` | `MODULE_ICONS` (reexportado por `pages/modules`); `model.ts` nunca importa de `pages/` |
| Layout | `app/src/app/AppLayout.tsx` | só consome o modelo; não declara item |

## Como adicionar

**Item em um produto existente** (ex.: tela nova do Afiliados):
1. Garantir que a funcionalidade está em `produto-roadmap.md` e a rota em `routes/AppRoutes.tsx`.
2. Rótulo (e selo de plano, se houver) em `navigation/strings.ts`.
3. Entrada no array `children` do produto em `model.ts` (`path`, `label`, `icon` Lucide via `AppIcon`,
   `badge?`, `superAdminOnly?`, `matchPrefix?`).
4. Se a rota tem gate de plano, o selo vem de `plansStrings.badge*`, não de texto novo.

**Produto novo**:
1. Registrar antes na seção "Produtos (menu)" de `produto-roadmap.md` (nome, status, funcionalidades).
2. Nome e descrição curta em `strings.ts`; ícone Lucide próprio.
3. `NavProduct` em `buildNavigation` com `id` estável (kebab-case do recurso, ex. `group-manager`),
   `status: 'soon'` até ter a primeira tela, `children: []`.
4. O `id` é a chave persistida de expandido/recolhido: trocar o `id` reseta a preferência do usuário.

## Comportamento

- **Desktop, sidebar aberta**: produto é acordeão (`ProductNavItem`). Clique no cabeçalho
  expande/recolhe; filho ativo mantém o produto aberto e destacado. Vários produtos podem ficar
  abertos; o estado é por produto.
- **Desktop, sidebar recolhida**: só ícones. Produto disponível abre popover à direita com os
  filhos (clique, Enter ou →); setas ↑↓ navegam, Esc fecha. Produto `soon` fica atenuado, mostra
  tooltip "Em breve · tagline" e não abre popover. Ponto no ícone = contém a tela atual.
- **Mobile (drawer temporário)**: mesmo acordeão da sidebar aberta; navegar fecha o drawer.
- Rota ativa resolve por `findActiveEntry(pathname)`: match exato, ou por prefixo quando
  `matchPrefix`. Ao carregar a página numa rota de filho, o produto pai abre mesmo que estivesse
  recolhido na preferência.

## Acessibilidade

- Cabeçalho do produto é `button` com rótulo estático, `aria-expanded` e `aria-controls` só quando
  expandido (filhos desmontados quando recolhido). Ids levam `idPrefix` (`desktop`/`mobile`): os dois
  drawers ficam montados ao mesmo tempo (`keepMounted`).
- `<nav aria-label>` com `tabIndex={-1}` na área rolável (Chrome não deve parar nela no Tab).
  Todo botão só-ícone (recolhido, hambúrguer, tema) tem `aria-label`.
- `document.title` = "Seção · nome do produto" a partir do link ativo.
- Item ativo leva `aria-current="page"`; produto recolhido com filho ativo ganha o texto
  "Contém a tela atual" no `aria-label`.
- Alvo de toque mínimo 44 px em cabeçalho e filhos; foco visível pelo anel do tema.
- Animação do acordeão e do popover respeita `prefers-reduced-motion` (`REDUCED_MOTION` do estilo
  da feature): sem transição quando reduzido.
- Selo de plano e "Em breve" são texto (não só cor), sempre inline à direita numa linha; rótulos
  `noWrap` com drawer de 272 px (nunca truncar nome de produto). Títulos de seção e chips em
  `text.secondary` (contraste ≥ 4.5:1 nos dois temas; `text.disabled` não passa).

## Planos e configurações por produto

Cada produto tem **seu próprio conjunto de planos** e suas configurações, como itens do próprio
submenu. A vitrine que existe hoje é a do Afiliados (`/affiliates/plans`, `PlansPage`); `/plans`
redireciona mantendo `?feature=`. Produto novo nasce com `/<produto>/plans` próprio: não há
"Planos" global no bloco inferior. Credenciais de afiliado seguem a mesma regra
(`/affiliates/credentials`; `/settings/affiliate-credentials` redireciona). Caminhos canônicos
só em `features/navigation/model.ts` (`AFFILIATE_PLANS_PATH`, `AFFILIATE_CREDENTIALS_PATH`).

## Persistência

`navigation.expandedProducts` (`usePersistedState`, escopo `browser`): preferência duradoura, como o
menu recolhido. Valor: ids dos produtos expandidos. Não é limpo ao navegar. Rota ativa nunca é
persistida: vem da URL. Ver seção "Persistência" de [`padrao-ui-painel.md`](padrao-ui-painel.md).

## Decisão: sessão é do tenant, não do produto

Registrada em 2026-11-03; plano por produto implementado em 2026-11-17 ([`acesso-por-produto.md`](acesso-por-produto.md)):

- Cada produto tem **plano próprio**; permissões e configurações por produto seguem por produto (ex.: Saver).
- **Sessão (número de WhatsApp conectado) pertence ao tenant.** A mesma sessão pode servir mais
  de um produto (número usado no Afiliados também atende CRM & Automação) e o usuário pode
  dedicar uma sessão por produto, se preferir. Limites de sessão seguem por tenant/plano
  (`whatsapp_sessions`), nunca por produto: com vários produtos vale a união (maior limite entre os planos ativos).
- **Exceção**: a sessão só de aquecimento (`ingestionMode = WARMER`) serve apenas ao Aquecedor, fica fora de
  `whatsapp_sessions` e dos seletores dos outros produtos ([`sessoes-conexao.md`](sessoes-conexao.md)).
- Consequência para o menu: Configurações → Sessões fica fora dos produtos, no bloco inferior.

## Próximos passos

- Permissões por produto e por usuário do tenant; produto sem permissão some do menu.
- Configurações por produto (ex.: `/affiliates/settings`) como filho do próprio produto.

## O que não fazer

- Rota nova sem item em `model.ts`, nem item em `model.ts` sem rota em `AppRoutes.tsx`.
- Rótulo, selo ou aria hardcoded (fora de `navigation/strings.ts` ou, em item de Plataforma, do `strings.ts` da feature); `AppLayout.tsx` não declara item.
- Produto novo que não exista em `produto-roadmap.md` (seção "Produtos (menu)").
- Marca em nome de chave, id, função ou evento (`copysync*`); nomes descrevem o recurso.
- Esconder tela por plano no menu: o selo informa, a rota e o backend aplicam o gate.
- Persistir rota ativa ou dado do servidor em `navigation.*`; só preferência de interface.
- Acordeão/popover próprio em outra tela: o padrão de navegação vive só em `app/src/app/nav/`.

## Área do Saver no admin (`/admin/saver/*`)

Item **Saver** da seção Plataforma (era "Base de contatos"; `matchPrefix` em `/admin/saver`). Mesmo molde do
Aquecedor: `pages/admin/AdminSaverPage.tsx` desenha cabeçalho e abas, cada aba é uma sub-rota em chunk próprio e lê
só os próprios dados. Rotas em `features/saverAdmin/paths.ts`.

| Aba | Rota | O que tem |
|---|---|---|
| Visão geral | `/admin/saver/overview` | faixa do motor (tarefas desligadas no ambiente > pausa geral > funcionando), indicadores, extrações de 14 dias (gráfico + tabela), contas por plano, pausas por limite, exportações |
| Contas | `/admin/saver/accounts` | lista por cursor, uso × limite, origem (suporte × cobrança) e "Liberar conta" (`?release=1` = conta ativa do super admin; `?release=<id>` = a conta) |
| Base de contatos | `/admin/saver/contacts` | a tela que antes era `/admin/saver` inteira, com as mesmas chaves de `usePersistedState` |
| Configurações | `/admin/saver/settings` | motor de extração (`saver_engine`), pausa geral e o cartão que aponta para "Recursos por plano" |

- `/admin/saver` redireciona para a visão geral. Quem tinha o endereço salvo para ver contatos acha a aba em um
  clique (e o indicador "Contatos na base" tem o atalho "Abrir a base").
- "Liberar conta" usa a moldura `features/productRelease/ReleaseDialogShell.tsx`, a mesma do Aquecedor: ela escolhe
  a conta e trata carregando/erro/inexistente; o formulário é de cada produto. Produto novo com liberação manual
  reusa a moldura, não copia o diálogo.
- `useCursorList` e `useWarmerResource` (`features/warmerAdmin/hooks/`) aceitam o leitor de erros do produto; sem
  ele valem as mensagens do Aquecedor.
- Não fazer: aba nova sem linha em `SAVER_ADMIN_TABS`; rótulo fora de `features/saverAdmin/strings/`; nome de conta
  sem `saverAdmin.tenantNames`; decidir audiência ou limite de plano nesta área (isso é de `/admin/plan-entitlements`);
  usar "Liberar conta" para trocar o plano de quem paga (a cobrança deixa de cortar).
