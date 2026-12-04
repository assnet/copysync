import type { SessionStatus } from '../../../sessions/domain/enums/SessionStatus';

// ── Input types ───────────────────────────────────────────────────────────────

export interface CreateSessionInput {
  sessionId: string;
  tenantId: string;
}

export interface ConnectSessionInput {
  sessionId: string;
  tenantId: string;
}

export interface DisconnectSessionInput {
  sessionId: string;
  tenantId: string;
}

export interface ReconnectSessionInput {
  sessionId: string;
  tenantId: string;
}

export interface RequestPairingCodeInput {
  sessionId: string;
  tenantId: string;
  /** Número do aparelho a parear, só dígitos com DDI (ex.: 5511987654321). */
  phone: string;
}

export interface LogoutSessionInput {
  sessionId: string;
  tenantId: string;
}

// ── Login por código (canais em que o código chega ao app do usuário, ex.: Telegram) ─────

export interface RequestLoginCodeInput {
  sessionId: string;
  tenantId: string;
  /** Telefone da conta, só dígitos com DDI (ex.: 5511987654321). */
  phone: string;
}

export interface SubmitLoginCodeInput {
  sessionId: string;
  tenantId: string;
  code: string;
}

export interface SubmitLoginPasswordInput {
  sessionId: string;
  tenantId: string;
  password: string;
}

export interface LoginStepResult {
  /** Estado após o passo: AWAITING_CODE, AWAITING_PASSWORD ou CONNECTED. */
  status: SessionStatus;
}

export interface QuotedMessageRef {
  /** WhatsApp stanzaId da mensagem citada (key.id no Baileys) */
  externalId: string;
  /** Telefone/JID do contato da conversa */
  remoteJid: string;
  /** true se a mensagem citada foi enviada por nós */
  fromMe: boolean;
  /** Corpo de texto para o preview de contexto */
  body: string | null;
  /** Tipo da mensagem citada — usado para montar o proto.IMessage correto */
  type: string;
  /**
   * Autor da mensagem citada em grupo, quando não é nossa. Sem ele o WhatsApp atribui a
   * citação ao próprio grupo — por isso a engine não cita em grupo sem autor.
   */
  participant?: string | null;
  /** MIME da mídia citada — deixa o preview da citação igual ao do cliente oficial. */
  mimeType?: string | null;
  /** Nome do documento citado. */
  fileName?: string | null;
  /** Duração do áudio/vídeo citado, em segundos. */
  durationSeconds?: number | null;
}

export interface SendTextMessageInput {
  sessionId: string;
  tenantId: string;
  to: string;
  body: string;
  quotedMessage?: QuotedMessageRef | null;
  /** Telefones (dígitos) dos participantes marcados com @ no corpo — menção estruturada. */
  mentions?: string[] | null;
  /**
   * Cartão de prévia montado pelo sistema (a engine nunca busca a página). Ausente/null =
   * texto sem prévia. O id da mensagem com prévia é gerado dentro da engine.
   */
  linkPreview?: OutboundLinkPreview | null;
}

/** Prévia de link de envio, em tipos neutros. Imagens já em JPEG, reduzidas por quem chama. */
export interface OutboundLinkPreview {
  /** Texto exato do link dentro de `body` (vira matchedText). */
  url: string;
  title: string;
  description?: string | null;
  /** JPEG ≤ 192 px, embutido na mensagem. */
  thumbnailJpeg?: Buffer | null;
  /** JPEG ≤ 600 px, enviado ao servidor de mídia (cartão grande). */
  imageJpeg?: Buffer | null;
}

/**
 * Referência à mensagem que recebe a reação, montada a partir do que o chat já gravou.
 * Mesmo papel do `QuotedMessageRef`, sem os campos de preview.
 */
export interface ReactionTargetRef {
  /** key.id da mensagem alvo no WhatsApp */
  externalId: string;
  /** Telefone (individual) ou "<groupJid>@g.us" (grupo) */
  remoteJid: string;
  /** true quando a mensagem alvo foi enviada por nós */
  fromMe: boolean;
  /** JID do participante autor da mensagem alvo (obrigatório em grupo p/ montar a key) */
  participant?: string | null;
}

export interface SendReactionInput {
  sessionId: string;
  tenantId: string;
  target: ReactionTargetRef;
  /** Emoji a aplicar; `null` remove a reação existente. */
  emoji: string | null;
  /**
   * Carimbo do gesto, fixado pelo use case (relógio do servidor). A engine o envia como
   * `senderTimestampMs` — sem ele a lib usaria o próprio `Date.now()`.
   * O destinatário recebe o mesmo carimbo que gravamos; a nossa ordenação não depende disso.
   */
  reactedAt: Date;
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Como a mídia chega ao contato: foto, vídeo, nota de voz, arquivo ou figurinha (WebP, sem legenda
 * nem menção). `sticker` não é oferecido pelo chat; canal sem suporte lança
 * `EngineOperationUnsupportedError`.
 */
export type OutboundMediaKind = 'image' | 'video' | 'voice' | 'document' | 'sticker';

/**
 * Arquivo pronto para envio, já classificado e processado. A engine lê do disco em stream —
 * nunca recebe o conteúdo em memória.
 */
export interface OutboundMedia {
  kind: OutboundMediaKind;
  /** Caminho absoluto, dentro da storage de mídia. */
  filePath: string;
  mimeType: string;
  /** Nome exibido ao contato (obrigatório para `document`). */
  fileName?: string | null;
  caption?: string | null;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  /** Miniatura JPEG do vídeo, em base64. */
  thumbnailJpegBase64?: string | null;
  /** Forma de onda da nota de voz. */
  waveform?: Uint8Array | null;
  sizeBytes: number;
}

export interface SendMediaMessageInput {
  sessionId: string;
  tenantId: string;
  to: string;
  /** Id pré-gerado por `createOutboundMessageId` e já persistido pelo chat. */
  messageId: string;
  media: OutboundMedia;
  quotedMessage?: QuotedMessageRef | null;
  /**
   * Telefones (dígitos) a mencionar — mesmo formato de `SendTextMessageInput.mentions`.
   * Vale para imagem, vídeo e documento; nota de voz não leva menção (ignorado).
   */
  mentions?: string[] | null;
}

// ── Output types ──────────────────────────────────────────────────────────────

export interface ConnectSessionResult {
  /** QR code is not returned synchronously — it arrives via SESSION_QR_UPDATED event. */
  qrCode?: string;
  /** Present only on pairing-code flows. */
  pairingCode?: string;
}

export interface RequestPairingCodeResult {
  /**
   * Código de 8 caracteres para digitar no WhatsApp. `null` quando o socket ainda está
   * subindo: o código chega depois via SESSION_PAIRING_CODE_UPDATED / getSessionPairingCode.
   */
  pairingCode: string | null;
}

export interface SendMessageResult {
  messageId: string;
  sentAt: Date;
}

export interface MarkMessagesReadInput {
  sessionId: string;
  tenantId: string;
  /** Phone number of the contact (without @s.whatsapp.net) */
  remoteJid: string;
  /** Baileys message IDs (key.id) to mark as read */
  messageIds: string[];
}

export { SessionStatus as MessagingSessionStatus };

// ── Engine port ───────────────────────────────────────────────────────────────

/**
 * Primary port for the messaging engine.
 *
 * The rest of the application depends ONLY on this interface.
 * Implementations (BaileysMessagingEngineAdapter, etc.) live in:
 *   infrastructure/engines/<engine-name>/
 *
 * This contract must never leak engine-specific types.
 */
export interface IMessagingEngine {
  /** Prepare session metadata. Must be called before connectSession. */
  createSession(input: CreateSessionInput): Promise<void>;
  /** Initiate the WhatsApp connection. QR/pairing events arrive asynchronously. */
  connectSession(input: ConnectSessionInput): Promise<ConnectSessionResult>;
  /** Gracefully close the connection (state kept — can reconnect). */
  disconnectSession(input: DisconnectSessionInput): Promise<void>;
  /** Re-open a previously disconnected session. */
  reconnectSession(input: ReconnectSessionInput): Promise<void>;
  /** Logout from WhatsApp and clear credentials. */
  logoutSession(input: LogoutSessionInput): Promise<void>;
  /** Return current engine-level status for a session. */
  getSessionStatus(sessionId: string): Promise<SessionStatus>;
  /** Return the latest QR code for a session waiting for scan, or null. */
  getSessionQr(sessionId: string): Promise<string | null>;
  /** Return the latest pairing code for a session, or null. */
  getSessionPairingCode(sessionId: string): Promise<string | null>;
  /**
   * Conecta por código de pareamento (alternativa ao QR). Abre o socket se preciso e pede
   * o código assim que o WhatsApp aceita o pedido. Enquanto a sessão não conectar, cada
   * novo socket (reconexão) pede um código novo para o mesmo número. Um `connectSession`
   * posterior volta ao modo QR.
   */
  requestPairingCode(input: RequestPairingCodeInput): Promise<RequestPairingCodeResult>;
  /**
   * Login por código enviado ao app do usuário (Telegram). Pede o código para o telefone e deixa
   * a sessão em AWAITING_CODE. Canal sem esse fluxo lança `EngineOperationUnsupportedError`.
   */
  requestLoginCode(input: RequestLoginCodeInput): Promise<LoginStepResult>;
  /** Entrega o código digitado. Resultado: CONNECTED ou AWAITING_PASSWORD (verificação em duas etapas). */
  submitLoginCode(input: SubmitLoginCodeInput): Promise<LoginStepResult>;
  /** Entrega a senha de duas etapas. Resultado: CONNECTED. */
  submitLoginPassword(input: SubmitLoginPasswordInput): Promise<LoginStepResult>;
  /**
   * Resolve quando a mensagem sai, não quando o canal a aceita: recusa posterior chega por `MESSAGE_FAILED`. Lança
   * `EngineRateLimitedError` no limite de taxa (nada saiu). Vale também para `sendMediaMessage`.
   */
  sendTextMessage(input: SendTextMessageInput): Promise<SendMessageResult>;
  /**
   * Gera o id que a próxima mensagem da sessão terá no WhatsApp, para o chat gravar antes do
   * envio. Lança `SessionNotConnectedError` sem sessão conectada.
   */
  createOutboundMessageId(sessionId: string): Promise<string>;
  /**
   * Envia mídia a partir de um arquivo em disco, com o id pré-gerado. Arquivo acima do limite
   * do WhatsApp falha antes de subir (`MediaTooLargeError`). `messageId` do resultado é o id
   * real: igual ao pré-gerado no WhatsApp; no Telegram (id só existe após o envio) é outro, e o
   * chat troca o provisório por ele ao gravar SENT.
   */
  sendMediaMessage(input: SendMediaMessageInput): Promise<SendMessageResult>;
  /** Aplica ou remove nossa reação em uma mensagem. `emoji: null` remove. */
  sendReaction(input: SendReactionInput): Promise<SendMessageResult>;
  /** Send read receipts so the contact sees the double-blue tick. */
  markMessagesRead(input: MarkMessagesReadInput): Promise<void>;
  /** Subscribe to presence updates for a specific JID. */
  presenceSubscribe(sessionId: string, phone: string): Promise<void>;
  /**
   * Mostra ("composing") ou encerra ("paused") o "digitando…" no destino (telefone ou JID).
   * O WhatsApp expira a presença em ~10 s: quem quer mais tempo reenvia "composing".
   */
  sendPresence(sessionId: string, to: string, presence: 'composing' | 'paused'): Promise<void>;
  /**
   * Lista os participantes de um grupo.
   *
   * `phone` fica nulo quando o participante usa privacidade de número e só o
   * identificador interno está disponível.
   */
  getGroupParticipants(sessionId: string, groupJid: string): Promise<GroupParticipantInfo[]>;
  /**
   * Todos os grupos de que a sessão participa no WhatsApp — inclusive os sem mensagem, que
   * ainda não viraram conversa no chat. `groupJid` sem `@g.us`, como no chat.
   * Lança `SessionNotConnectedError` sem sessão conectada.
   */
  listParticipatingGroups(sessionId: string): Promise<ParticipatingGroupInfo[]>;
  /**
   * Código do link de convite do grupo: WhatsApp `https://chat.whatsapp.com/<inviteCode>`;
   * Telegram o que vem depois de `https://t.me/` (ex.: `+AbC…`). Quem monta a URL sabe o canal.
   * `groupJid` com ou sem `@g.us`. Lança `SessionNotConnectedError` sem sessão conectada e
   * `GroupInviteNotAllowedError` quando a conta não pode ver o link (em geral, não é admin).
   */
  getGroupInviteLink(sessionId: string, groupJid: string): Promise<{ inviteCode: string }>;
  /**
   * Nome, total de membros e se a própria conta é admin do grupo. `groupJid` com ou sem
   * `@g.us`. Pode vir de cache curto (minutos). Lança `SessionNotConnectedError` sem sessão.
   */
  getGroupSummary(
    sessionId: string,
    groupJid: string,
  ): Promise<{ name: string; memberCount: number; isSelfAdmin: boolean }>;
  /**
   * Membros do grupo lidos direto do canal, sem foto e sem cache: telefone e LID em dígitos
   * (null quando o canal não revela), nome exibido e se é admin. `groupJid` com ou sem
   * `@g.us`. Lança `SessionNotConnectedError` sem sessão, `EngineRateLimitedError` no limite
   * de taxa e `EngineOperationUnsupportedError` no canal que não oferece a leitura.
   */
  getGroupMembers(sessionId: string, groupJid: string): Promise<GroupMemberInfo[]>;
  /**
   * Baixa a foto de perfil de um contato ou grupo e devolve uma URL servida por nós.
   *
   * A URL que o WhatsApp fornece é temporária; persisti-la deixaria avatares quebrados
   * depois de algumas horas. Por isso a imagem é armazenada e o retorno é uma URL
   * estável. Devolve null quando não há foto, ela é restrita por privacidade, ou a
   * busca falha.
   *
   * @param jid telefone em dígitos (contato) ou groupJid (grupo, sem @g.us)
   */
  fetchProfilePicture(sessionId: string, jid: string, isGroup: boolean): Promise<string | null>;
  /**
   * Verifica se um telefone tem conta no WhatsApp.
   * Devolve null quando a sessão não está conectada ou a consulta falha — nesse caso
   * não dá para afirmar que o número não existe.
   */
  checkNumberExists(sessionId: string, phone: string): Promise<boolean | null>;
  /**
   * Aplica no WhatsApp uma mudança de estado da conversa.
   *
   * Só expõe o que o protocolo suporta: arquivar, fixar, silenciar e marcar como não
   * lida. Favoritos e listas não têm equivalente e ficam no painel.
   */
  updateChatState(input: UpdateChatStateInput): Promise<void>;
}

export interface UpdateChatStateInput {
  sessionId: string;
  /** Telefone (conversa individual) ou groupJid sem @g.us (grupo). */
  chatId: string;
  isGroup: boolean;
  /** Última mensagem conhecida — exigida pelo protocolo em archive e markRead. */
  lastMessage?: {
    externalId: string;
    fromMe: boolean;
    timestamp: Date;
  };
  archived?: boolean;
  pinned?: boolean;
  /** Duração do silêncio em ms; null remove. */
  muteMs?: number | null;
  /** false marca como não lida. */
  read?: boolean;
}

export interface ParticipatingGroupInfo {
  /** Sem `@g.us`. */
  groupJid: string;
  name: string | null;
  /** Foto já servida pelo nosso storage, quando a engine a obtém na listagem (Telegram). */
  avatarUrl?: string | null;
  /**
   * A conta pode postar no grupo. Ausente = true. WhatsApp: false em grupo só-admins (`announce`)
   * sem a sessão ser admin. Telegram: false em canal só de leitura ou envio banido por padrão.
   */
  canPost?: boolean;
  /** Motivo de `canPost === false`; null/ausente quando pode postar. */
  postBlockedReason?: GroupPostBlockedReason | null;
  /**
   * A conta consegue gerar link de convite. Ausente = true. WhatsApp: sessão é admin.
   * Telegram: criador ou admin com permissão de convidar.
   */
  canInvite?: boolean;
  /** Motivo de `canInvite === false`; null/ausente quando pode convidar. */
  inviteBlockedReason?: GroupInviteBlockedReason | null;
  /** Total de membros na listagem, quando a engine o tem sem chamada extra; null = desconhecido. */
  memberCount?: number | null;
  /** Ausente = GROUP. WhatsApp: COMMUNITY = comunidade "pai"; COMMUNITY_ANNOUNCE = grupo de avisos dela. */
  kind?: ParticipatingGroupKind;
}

export type ParticipatingGroupKind = 'GROUP' | 'COMMUNITY' | 'COMMUNITY_ANNOUNCE';

/** ADMINS_ONLY = só admins postam e a sessão não é admin; CHANNEL_READONLY = canal de transmissão sem permissão. */
export type GroupPostBlockedReason = 'ADMINS_ONLY' | 'CHANNEL_READONLY';
export type GroupInviteBlockedReason = 'NOT_ADMIN';

/** Membro de grupo para a base de contatos: nunca carrega foto. */
export interface GroupMemberInfo {
  /** Telefone em dígitos, ou null quando o participante não revela o número. */
  phone: string | null;
  /** LID em dígitos (identificador do WhatsApp que esconde o número), ou null. */
  lid: string | null;
  /** Nome exibido, quando o canal o fornece. */
  name: string | null;
  isAdmin: boolean;
}

export interface GroupParticipantInfo {
  /**
   * JID pelo qual o grupo endereça o participante (`@lid` em grupo com privacidade de número,
   * senão `@s.whatsapp.net`). É o que vai em `mentions`: grupo LID não marca JID de telefone.
   */
  jid: string;
  /** Telefone em dígitos, ou null quando não revelado pelo participante. */
  phone: string | null;
  /** Nome exibido, quando o WhatsApp o fornece. */
  name: string | null;
  /** Foto de perfil. URL temporária do WhatsApp — não deve ser persistida. */
  avatarUrl: string | null;
  isAdmin: boolean;
}

