# Conexão de sessão (assistente)

"Nova sessão" no painel é um assistente em 4 passos (termo de produto: **sessão**, nunca "instância"):
1. Número do WhatsApp (DDD + número) → `Session.declaredPhone` normalizado `55DDDNÚMERO` (`normalizeBrazilPhone`).
2. Nome da sessão (2–40, rótulo livre) → "Criar e conectar" (`POST /sessions` + `POST /sessions/:id/connect`).
3. Conectar: QR Code com contagem regressiva (reinicia quando o QR muda; a engine troca a cada 2 min, `qrTimeout` no adapter), "Gerar novo
   código" ao expirar, ou **"Prefiro conectar com código"** (pareamento por número).
   `ENGINE_NOT_READY` no polling (nenhum worker segura a sessão: socket reiniciando ou worker no teto) = "Reconectando…" com o
   QR escondido, porque ele é do socket que caiu; o novo aparece sozinho. Falha de rede mantém o QR e mostra o aviso.
4. Conectado: número real (`Session.phone`); aviso `phoneMismatch` se for outro número.

O mesmo passo 3 é usado para reconectar uma sessão existente (`ConnectSessionDialog`).

## Onde está

| Camada | Caminho |
| --- | --- |
| Domínio | `api/src/modules/sessions/domain/services/normalizeBrazilPhone.ts` (`normalizeBrazilPhone`, `hasPhoneMismatch`) |
| Use case | `RequestSessionPairingCodeUseCase.ts`, `CreateSessionUseCase.ts` |
| Engine | `IMessagingEngine.requestPairingCode({ sessionId, tenantId, phone })`; Baileys pede `socket.requestPairingCode` no primeiro `qr` |
| Rota | `/settings/sessions` — primeiro item do submenu de Configurações (`SettingsLayout`); `/sessions` só redireciona, mantendo a query. Links novos usam o caminho novo |
| Painel | `app/src/features/sessions/` (`CreateSessionWizard`, `SessionConnectPanel`, `SessionConnectedPanel`, `useSessionConnection`, `utils.ts`, `strings.ts`) |

## Visual dos assistentes

- Casca única `SessionWizardDialog` com `channel` obrigatório (logo e cor do canal no cabeçalho e no indicador de
  passos). Sem `steps` vira a casca do "conectar sessão existente" (`ConnectSessionDialog`). Uma ação só fica à direita;
  com duas, secundária à esquerda e principal (`contained`) à direita.
- Tokens em `app/src/features/sessions/sessionWizardStyle.ts` (`brand`, `onBrand`, `brandWash`, `brandRing`,
  `focusRing`, `REDUCED_MOTION`, keyframes `stepIn`/`dashFlow`/`ring`). Cor só por tema + `brandColor`; nada de hex.
- `ChannelBridge` (celular ↔ logo do canal, decorativo): `idle` tracejado parado, `waiting` tracejado fluindo (parado em
  reduced-motion), `done` linha cheia com check. O estado sempre é dito também em texto.
- Não fazer: animação com framer-motion, ícone de brilho/estrela, texto fora de `strings.ts`.

## API

- `POST /sessions` `{ name, declaredPhone? }` → 422 `SESSION_PHONE_INVALID` (`meta.field`).
- Sessão (`GET /`, `GET /:id`, `/status`) traz `declaredPhone` e `phoneMismatch`.
- `POST /sessions/:id/pairing-code` `{ phone? }` (sem `phone` usa `declaredPhone`) → `{ sessionId, status, pairingCode|null }`;
  o código pode chegar depois: o painel consulta `GET /:id/pairing-code`. Erros: 404, 409 `SESSION_ALREADY_CONNECTED`,
  422 `SESSION_PHONE_INVALID`, 400 `PAIRING_FAILED`. As rotas de sessão respondem **sem** envelope `{ success, data }`.
- `connect`, `reconnect` e `pairing-code` gravam `connectRequestedAt` (desejo de estar conectada; `disconnect`/`logout`/
  `DELETE` limpam). Sessão com lease de outro processo: 503 `ENGINE_TEMPORARILY_UNAVAILABLE`, status do dono intacto
  (ver `arquitetura-escala.md` §3.1).
- Worker cheio (adoção ligada): 503 `ENGINE_TEMPORARILY_UNAVAILABLE` e o item traz `awaitingCapacity: true` (chip
  "Aguardando capacidade"); o ticker conecta quando abrir vaga. Em `PROCESS_ROLE=http`, worker que não responde: 503
  `ENGINE_NOT_READY` (RPC 10 s; comando de texto 60 s). Ver `arquitetura-escala.md` §3.2–§3.3.

## Perfil da sessão (`ingestionMode`)

Coluna `sessions.ingestionMode`, devolvida em todo item de sessão. Valor desconhecido = `FULL`.

| | `FULL` (padrão) | `WARMER` (só de aquecimento) |
| --- | --- | --- |
| Criada por | `POST /sessions` | `POST /warmer/dedicated-sessions` ([`aquecedor-de-chip.md`](aquecedor-de-chip.md)) |
| Limite | `whatsapp_sessions` / `telegram_sessions` | vaga do Aquecedor; fora de `GET /sessions/limits` |
| Socket | completo | leve: só 1:1, sem histórico, grupos, contatos nem mídia recebida |
| Outros produtos | sim | não: fora das listas, e o id mandado direto é recusado |

- Conectar, reconectar, desconectar e excluir são as **mesmas rotas**; o painel reusa o passo "conectar" do assistente. A tela de
  Sessões mostra as dedicadas com o chip "Só aquecimento".
- O modo nasce com a sessão e não muda (promover dedicada a completa é P2).
- Leitor novo de sessão para um produto: `PRODUCT_SESSION_WHERE` (`sessions/infrastructure/productSessionFilter.ts`) ou
  `session.isDedicatedToWarming()` na API e `productSessions()` no painel. Adoção, lease, boot, teto do worker e suspensão da
  conta **não** filtram: lá toda sessão conta.
- `lastDisconnectedAt` marca a queda **uma vez por episódio**: reconexão que falha não empurra a data.

## Regras e limites

- `phoneMismatch`: só com os dois números; ignora sufixo do JID e trata como igual número com/sem o nono dígito (JID de
  muitos celulares brasileiros vem sem o 9).
- O número pedido para pareamento fica em memória no adapter (`pairingPhones`) até a sessão abrir; restart da API volta
  para QR. Quando os QRs acabam, a reconexão automática pede **código novo**: o painel mostra o que vier no polling.
- Não verificado contra o WhatsApp real: momento do pedido, pareamento com nono dígito, troca QR ↔ código na mesma sessão.

## Telegram (painel) — v0.64.0

A tela `/settings/sessions` tem sessões de **WhatsApp** e **Telegram**, cada canal com limite do plano
(`GET /sessions/limits` → chips "WhatsApp 1/1" / "Telegram 0/1"; `limit null` = ilimitado;
`telegram.enabled=false` = cartão "Indisponível no momento", nunca erro). "Nova sessão" abre o
seletor de canal (`ChannelPickerDialog`); canal no limite abre `PlanLimitBanner` (kinds
`whatsappSessions` / `telegramSessions` em `linkRotation/planUpsell.ts`, limites do catálogo).
`?create=1` (monitoramento/rodízio) abre o seletor de canal primeiro: essas telas aceitam WhatsApp e Telegram, então nunca pular a escolha. Fechar o seletor com `returnTo` volta para a origem. `?create=whatsapp` / `?create=telegram` abrem direto o assistente do canal.

- Assistente `CreateTelegramSessionWizard`: telefone com DDI (`normalizeInternationalPhone`; sem DDI assume +55)
  → nome → conectar → pronto. Criar **não** chama `/connect` (isso iniciaria o login por QR).
- Passo conectar (`TelegramConnectPanel` + `useTelegramLogin`): padrão **código** — "Enviar código"
  (`POST /:id/telegram/send-code`) → campo de 5 dígitos (`POST /:id/telegram/sign-in`) → senha de duas etapas
  só se vier `AWAITING_PASSWORD` (`POST /:id/telegram/password`). A fase vem do **status** da sessão, então
  reload volta ao ponto certo. "Reenviar" tem cooldown local de 60 s (`CooldownBar` no `serverNow()`);
  `TELEGRAM_FLOOD_WAIT` (`meta.seconds`) vira aviso com contagem. Erros de código/senha ficam inline no campo.
- "Prefiro escanear o QR Code" → `SessionConnectPanel` com `channel="telegram"` (passos
  Configurações › Dispositivos › Conectar dispositivo); QR = string `tg://login?token=…` de `GET /:id/qr`,
  validade 30 s (`TELEGRAM_QR_TTL_MS`), o polling pega o token novo. Voltar ao código: `conn.switchToCode()`.
- `ConnectSessionDialog` (reconectar pelo cartão) usa o mesmo painel: abre em QR (o cartão já chamou
  `connect`/`reconnect`) ou em código quando o status já é `AWAITING_CODE`/`AWAITING_PASSWORD`.
- Estado dos assistentes (passo, telefone, nome, `sessionId`) em `useSessionWizardState` (`usePersistedState`,
  escopo `tab`, chave `sessions.createWizard.<canal>`), limpo ao fechar. Código e senha nunca são persistidos.
- Privacidade: flags `sessions.sessionName`, `sessions.sessionPhone`, `sessions.sessionAvatar`
  (`SessionCard`, `ConnectSessionDialog`, `SessionConnectedPanel`).
- Ícones da feature são Lucide via `AppIcon` (WhatsApp `message-circle`, Telegram `send`).

Pontos ainda não verificados contra a API real: `send-code` a partir de `PENDING` sem `connect` prévio;
troca QR → código com login por QR em andamento (o painel só chama `send-code`); formato exato de `meta.seconds`.
