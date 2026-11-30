# Imagem das ofertas: foto oficial e marca d'água própria

Dois recursos independentes das lojas, api 0.105.0 · app 0.128.0, **visíveis só para super admin** (audiência) até a
liberação. Specs: `.specs/features/affiliate-marketplaces-expansion/` (IMG-01..15, tasks F5). Envio e prévia:
[`mensagens-previa-de-link.md`](mensagens-previa-de-link.md); monitoramento:
[`monitoramento-grupos.md`](monitoramento-grupos.md).

## Foto oficial do produto (remove marca de terceiros)

- Chave `offer_clean_image_enabled`: LITE `false`, PRO/MAX `true`; editável em `/admin/plan-entitlements`, rótulo
  "Foto oficial do produto"; flag "Só super admin" com valor inicial ligado.
- Opção por monitoramento `GroupMonitorConfig.useProductImage` (padrão `false`). Só o monitoramento tem foto
  capturada; gerador, caçador e mensagem só com link já usam a foto oficial.
- Efetiva = opção **e** chave `=== true`, montada pelo chamador em `ProcessPendingCapturedOffersUseCase`. Nos 3 pontos
  de `buildMonitorText`:
  1. texto ORIGINAL com foto: tenta a foto do produto (`productImageOnly`); sem ela → capturada;
  2. sem título/preço do produto: `product.imageUrl` (no storage); vazia → capturada;
  3. TEMPLATE/AI: a foto do produto já lida, sem segunda leitura; vazia → capturada.
- A oferta nunca deixa de sair por isso: loja sem foto, fora do ar ou erro → foto capturada.
- Escrita: `useProductImage = true` só com plano e, com a flag ligada, super admin; fora disso o valor é ignorado na
  escrita (o salvo fica) e omitido na leitura. `PUT` sem o campo (painel antigo) → 200.
- Custo (R9): uma leitura a mais na loja por captura, só no modo ORIGINAL com foto anexada e opção ligada.

## Marca d'água própria

- Chave `offer_watermark_enabled`: só MAX `true`; rótulo "Marca d'água própria"; flag "Só super admin" ligada de
  início.
- Tabela `offer_watermarks` (uma linha por tenant): `kind` `IMAGE` | `TEXT` | `COMBINED`, `imageKey`, `text` (1–32
  caracteres, uma linha, sem controle), `layout` `CREST` | `TAG` | `PILL` (enum `OfferWatermarkLayout`, NOT NULL,
  padrão `TAG`; só vale no `COMBINED`), `enabled`, `position` (4 cantos ou `CENTER`), `size` `SMALL`/`MEDIUM`/`LARGE`,
  `opacity` 20–100. Padrão: desligada, `IMAGE`, `TAG`, `BOTTOM_RIGHT`, `MEDIUM`, 80.
- **Tamanho** (`computeWatermarkPlacement`, margem 4 % do lado menor nos dois tipos):
  - Logo (`IMAGE`, modo `width`): largura = lado menor da foto × 15/22/30 %, altura proporcional.
  - Texto (`TEXT`, modo `height`): **altura das letras desenhadas, sem sombra** = lado menor × 5/7/9 %, largura
    proporcional; passou da largura útil (foto − 2 margens) → reduz mantendo a proporção. A sombra acompanha na mesma
    escala em volta das letras. Não medir o texto pela largura: frase longa ficava minúscula. A caixa das letras é a
    tinta real do texto (acento e cedilha contam), medida no render sem sombra (`renderWatermarkText` → `ink`).
  - Logo + nome (`COMBINED`, modo `{ combined: layout }`): **altura do bloco, sem sombra** = lado menor ×
    `OFFER_WATERMARK_COMBINED_HEIGHT_RATIO` — CREST 12/16/20 %, TAG e PILL 7/9/11 % (SMALL/MEDIUM/LARGE); largura
    proporcional, limitada à largura útil como o texto.
- **Logo, texto ou logo + nome**: `kind` escolhe o que entra; trocar o tipo guarda logo, texto e `layout` sem
  aplicá-los. `COMBINED` só aplica com logo **e** texto não vazio; faltando um → sem marca (nunca cai para "só
  texto"/"só logo", nunca bloqueia).

### Logo + nome (`COMBINED`): estilos e proporções

Bloco composto como uma imagem (`renderCombinedBlock`) e posto por `computeWatermarkPlacement`. Geometria em
`computeCombinedWatermarkGeometry` (função pura); números em `OFFER_WATERMARK_COMBINED_PROPORTIONS`
(`offerWatermarkRules.ts`), todos frações da altura H do bloco. "Texto" = altura das letras desenhadas (tinta, sem
sombra), como no `TEXT`. Texto sempre Inter 800 branco; opacidade vale para o bloco inteiro. **O painel espelha estes
números na prévia: mudou aqui, muda lá.**

| Estilo | Desenho |
|---|---|
| `CREST` (brasão) | Logo inteiro (`contain`) num quadrado de 0,62·H no topo, centralizado; espaço 0,06·H; nome com 0,32·H centralizado abaixo. Largura = maior entre logo e nome. Sombra do `TEXT` no nome |
| `TAG` (etiqueta) | Logo em círculo de diâmetro H (recorte `cover`) com anel branco de 0,04·H por dentro da borda; espaço 0,25·H; nome com 0,55·H à direita, centralizado na vertical. Sombra do `TEXT` no nome |
| `PILL` (cápsula) | Pílula de altura H, raio H/2, fundo preto 55 % (`rgba(0,0,0,0.55)`); logo em círculo de 0,76·H a 0,12·H da borda esquerda (e do topo); espaço 0,2·H; nome com 0,45·H centralizado na vertical; folga de 0,5·H à direita. Sem sombra |

- Logo transparente no `TAG`/`PILL` fica transparente dentro do círculo (sem disco de fundo).
- Sombra (CREST/TAG) sai da caixa do bloco como no `TEXT` e é cortada na borda da foto se passar.
- Logo: upload só por `chunkedUpload`; PNG ou WebP validado pelo conteúdo, ≤ 1 MiB, mínimo 100×100, normalizado para
  PNG com lado maior ≤ 512 px (`SharpOfferWatermarkLogoProcessor`). Trocar apaga o anterior do storage.
- Texto: renderizado com **satori + resvg**, Inter 800 de `api/assets/offer-story/fonts/` (`loadOfferStoryFonts`),
  branco com sombra dupla. Fonte ilegível lança (nunca cai em fonte do sistema). Prova na imagem alpine: smoke T32.
- **Aplicada no envio**, sobre a foto limpa (`OfferPreviewImage` → `TenantOfferImageDecorator` → sharp): vale para
  monitoramento, gerador e caçador (mesmo `ChatOfferMessageSender`). `Offer.imageUrl` **nunca** é regravado; mudar o
  ajuste vale no envio seguinte. Saem marcadas só as cópias do chat: `<sessão>_<id>_lp.jpg` (prévia, 600 e 192 px) e
  a mídia promovida no ramo `MEDIA`.
- Envio obedece plano + registro salvo, sem ler a audiência (IMG-13). Sem cache: registro e logo lidos a cada envio.
- Falha (logo ilegível, storage fora, erro de render) → foto sem marca + log `warn`; **nunca bloqueia** o envio.
- Página de Ofertas (vitrine) e Story: sem marca.

### Telegram com marca

No `LINK_PREVIEW` o Telegram monta a prévia nativa e descarta a nossa imagem. Por isso, **só no Telegram e só quando
`decorator.applies(tenantId)`** (plano + ligada + marca do tipo presente), o sender vai para o ramo `MEDIA`: foto
marcada com o texto na legenda (vale igual para `IMAGE`, `TEXT` e `COMBINED`). Uso restrito autorizado pelo dono em 2026-11-24; `MEDIA_IMAGE_MODE_ENABLED` segue
`false` (WhatsApp e Telegram sem marca não mudam). A decisão é do sender (aplicação), nunca do adapter.

- Legenda até **1024** caracteres (`TELEGRAM_CAPTION_MAX`, padrão sem Premium), medida em `[...text].length` do texto
  cru **antes** de escolher o ramo; acima → envio atual sem marca, com log.
- Oferta sem foto → texto, como hoje. Foto sumida do storage → envio atual (sem marca), sem falhar.
- Envio de mídia é assíncrono: falha depois de enfileirar deixa o envio `SENT` e a mensagem `FAILED`.

### Prévia do gerador (app 0.128.2)

A prévia da oferta no gerador (`OfferChatPreview`, em `OfferResultPanel`) mostra a marca ativa do tenant sobre a foto,
desenhada no navegador (`WatermarkOverlay`) com a mesma regra de `rules.ts` (cópia de `computeWatermarkPlacement`)
sobre as dimensões naturais da foto e na área que ela ocupa no `contain` (`containedPhotoRect`). Marca lida por
`useOfferPreviewWatermark` (`GET /offer-watermark` a cada montagem, só com a audiência visível); vale só ligada e com
logo/texto, como `applies(tenantId)`; 403/404/erro = prévia sem marca. É só desenho: `Offer.imageUrl` segue sem marca.
Blur: foto por `offers.productImages`, marca por `offerWatermark.logo`.

### Limitação conhecida (R13)

A prévia sempre desenha cartão de link (agora com a marca); para destino Telegram com marca o que chega é foto com
legenda. A página da marca avisa isso.

## Rotas (`/api/offer-watermark`, produto `AFFILIATES`)

| Método | Path | Faz |
|---|---|---|
| GET | `/access` | Só `authHook`: `{ visible }` = **só a audiência** (flag "Só super admin" desligada ou super admin), nunca o plano; nunca 403. PRO vê o item e a página com selo MAX (403 do `GET /`), como o Story |
| GET | `/` | Ajustes do tenant (padrões sem registro) |
| PUT | `/` | Ajustes parciais (`enabled`, `kind`, `text`, `layout`, `position`, `size`, `opacity`); fora da regra → 422 `OFFER_WATERMARK_INVALID_INPUT` com `meta.field` (`layout` inválido → `meta.field = 'layout'`) |
| PUT | `/image` | `{ uploadId }` de upload concluído; erros de mídia padrão (`MEDIA_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`…) |
| DELETE | `/image` | Remove o logo (texto e ajustes ficam) |

Resposta: `{ enabled, kind, text, layout, position, size, opacity, imageUrl, canEdit, updatedAt }` — logo só como URL, nunca a
chave do storage. Hooks: `authHook` + `tenantHook` + `withProduct` + `offerWatermarkAudienceHook`.

- Fora da audiência → **404** `NOT_FOUND` (recurso invisível).
- Sem plano → **403** `PLAN_FEATURE_UNAVAILABLE` (use case).
- Operador só lê: gravar exige `ADMIN` ou super admin (403 `FORBIDDEN`).

## Painel

- Monitoramento: switch "Usar a foto oficial do produto" no `MonitoringSettingsForm` (padrão `ToggleOption`, tooltip).
  Campo ausente na resposta → switch não aparece. `limits.cleanImageEnabled: false` → travado, desligado, selo PRO.
  Rascunho do monitor: `SETTINGS_DRAFT_VERSION` 7.
- Página `/offer-watermark` (`features/offerWatermark/`), item "Marca d'água" no produto Afiliados, depois do Caçador
  de Ofertas. Aparece só com `watermarkVisible` (`useOfferWatermarkAccess` → `GET /access`, em `AppLayout`); guard
  `OfferWatermarkRoute`. 403 de plano = estado na página com selo MAX e "Ver planos"; `canEdit=false` = só leitura.
- Rascunho dos ajustes em `usePersistedState` (escopo `tab`), limpo ao salvar; logo nunca no storage do navegador.
  Privacidade: flag `offerWatermark.logo` borra logo e texto na página e na prévia.
- Prévia: `features/offerWatermark/rules.ts` é cópia de `computeWatermarkPlacement` (teste fixa os números da API nas
  5 posições e o modo texto). Mudou a regra na API → mude a cópia. Texto: caixa das letras medida pelo canvas
  (`actualBoundingBox*`), posta pela altura; pode diferir alguns pixels da fonte do servidor. A camada
  `WatermarkOverlay` é a mesma da prévia do gerador (x em % da largura, y em % da altura da foto).
- Botão de suporte sobe em `/offer-watermark` (`SUPPORT_CHAT_RAISED_PATHS`, barra "Salvar" presa ao rodapé); a página
  tem folga inferior para o botão não cobrir o aviso do Telegram no celular.
- Tela sem contagem em `/admin/usage` (exigiria mudar `contracts/feature-usage/catalog.json`).

## Migrations

`20261124090400_add_offer_image_entitlements` (presets + backfill `ON CONFLICT DO NOTHING`) ·
`…090500_add_monitor_use_product_image` · `…090600_create_offer_watermarks` ·
`20261130090000_add_offer_watermark_combined_layout` (só aditiva: `ALTER TYPE "OfferWatermarkKind" ADD VALUE
'COMBINED'`, enum `OfferWatermarkLayout`, coluna `layout` NOT NULL DEFAULT `TAG`). Rodam no boot da Render; nunca local
(validar em Postgres descartável: `scripts/postgres-descartavel.sh`).

## Pendências

- T32: envio real (WhatsApp com logo e com texto; Telegram com e sem marca) e prova da fonte na imagem alpine.
- T34: smoke do dono. R11: programa de afiliado pode restringir alterar a foto do produto (dono decide).
- Liberação (T24) por chave, uma de cada vez.

## O que não fazer

- Editar a foto capturada (recorte, borrão, IA/inpainting) para tirar marca de terceiro.
- Regravar `Offer.imageUrl` com a marca ou gravar por cima da foto limpa.
- Bloquear envio por falha na marca d'água.
- Aplicar a marca na vitrine ou no Story; logo e texto na mesma foto **fora** do `COMBINED` (IMAGE/TEXT desenham uma
  fonte só); fonte do sistema no texto.
- `COMBINED` sem logo ou sem texto desenhar só a parte que existe; apagar logo/texto ao trocar `kind`; mudar as
  proporções do bloco só na API (o painel espelha `OFFER_WATERMARK_COMBINED_*`); ler `layout` fora do `COMBINED`.
- `sharp`/satori fora da infraestrutura; logo do tenant em `localStorage`/`sessionStorage`.
- Ligar `MEDIA_IMAGE_MODE_ENABLED` ou mandar foto anexada no WhatsApp ou no Telegram sem marca ativa.
- Decidir o ramo do Telegram dentro do adapter da engine; medir a legenda sobre o HTML convertido.
- Responder 403 para quem está fora da audiência (é 404); devolver a chave do storage do logo.
- Cache em memória do registro ou do logo (vale para a prévia do gerador: nada em storage do navegador).
- Pôr a marca na prévia por arquivo gerado no servidor ou regravar a foto da oferta: a prévia só desenha por cima.
