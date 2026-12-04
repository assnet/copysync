/**
 * Prévia de link de mensagem recebida (docs/mensagens-previa-de-link.md). `thumbnailUrl` é do
 * media store; null = cartão sem imagem. O sistema nunca acessa `url`.
 */
export interface MessageLinkPreview {
  url: string;
  title: string | null;
  description?: string | null;
  thumbnailUrl?: string | null;
}

/** Recusa do canal depois do envio (`MESSAGE_FAILED.reason`). */
export const MESSAGE_REJECTION_REASONS = {
  /** A conta de quem enviou está restringida. */
  ACCOUNT_RESTRICTED: 'ACCOUNT_RESTRICTED',
  /** Recusada por outro motivo, ou por código sem significado confirmado. */
  REJECTED: 'REJECTED',
} as const;

export type MessageRejectionReason = (typeof MESSAGE_REJECTION_REASONS)[keyof typeof MESSAGE_REJECTION_REASONS];

/**
 * All internal events emitted by the messaging subsystem.
 * The rest of the application ONLY consumes these — never raw engine events.
 */
export type InternalMessagingEvent =
  | { type: 'SESSION_CREATED'; sessionId: string; tenantId: string }
  | { type: 'SESSION_CONNECTING'; sessionId: string; tenantId: string }
  | { type: 'SESSION_CONNECTED'; sessionId: string; tenantId: string }
  | {
      type: 'SESSION_DISCONNECTED';
      sessionId: string;
      tenantId: string;
      reason?: string;
      /** false = tentativa de conexão que não chegou a abrir: a queda já foi avisada antes. Ausente = a engine não informa. */
      wasConnected?: boolean;
    }
  | { type: 'SESSION_LOGGED_OUT'; sessionId: string; tenantId: string }
  | { type: 'SESSION_QR_UPDATED'; sessionId: string; tenantId: string; qrCode: string }
  | {
      type: 'SESSION_PAIRING_CODE_UPDATED';
      sessionId: string;
      tenantId: string;
      pairingCode: string;
    }
  | {
      type: 'MESSAGE_RECEIVED';
      sessionId: string;
      tenantId: string;
      /** Phone number extracted from the JID (e.g. "5511999887766") */
      from: string;
      /** Contact display name pushed by the WhatsApp client, if available */
      fromName?: string;
      body: string | null;
      /** Message type detected from Baileys payload */
      msgType?: string;
      /** CDN/media URL if available */
      mediaUrl?: string | null;
      mimeType?: string | null;
      fileName?: string | null;
      durationSeconds?: number | null;
      isDeleted?: boolean;
      quotedMessageId?: string | null;
      /** Unique message ID from the engine (used for deduplication) */
      externalMessageId?: string;
      /** true = sent by us from the phone (OUTBOUND); false/undefined = received (INBOUND) */
      fromMe?: boolean;
      /** true = mensagem proveniente de um grupo */
      isGroup?: boolean;
      /** JID numérico do grupo (sem @g.us), quando isGroup=true */
      groupJid?: string;
      /** Nome do grupo, quando isGroup=true */
      groupName?: string;
      /** Phone do membro do grupo que enviou a mensagem */
      participant?: string;
      /** Nome exibido do membro do grupo que enviou a mensagem */
      participantName?: string;
      /**
       * LID (dígitos, sem `@lid`) de quem a mensagem identifica: contato em 1:1 (`from`), membro em
       * grupo (`participant`). Só quando a engine entrega o par LID↔telefone; ausente no Telegram.
       */
      authorLid?: string;
      /** Prévia de link (só texto com link); null/ausente = sem cartão */
      linkPreview?: MessageLinkPreview | null;
      /** Raw engine payload — never use outside the adapter */
      raw?: unknown;
    }
  | {
      type: 'MESSAGE_REACTION_UPDATED';
      sessionId: string;
      tenantId: string;
      /** key.id da mensagem que recebeu a reação */
      targetExternalMessageId: string;
      /** Emoji aplicado; null = reação removida */
      emoji: string | null;
      /** Identidade estável do autor: 'self', 'lid:<id>' ou 'pn:<dígitos>' — nunca o telefone resolvido */
      reactorKey: string;
      /** Telefone do autor, só para exibição; null quando o LID não pôde ser resolvido */
      reactorPhone: string | null;
      /** Nome exibido do autor, quando a engine o fornece */
      reactorName: string | null;
      /** true = reação feita por nós (painel ou celular do operador) */
      fromMe: boolean;
      /** true = eco de reação que esta engine acabou de enviar (id registrado antes do envio). */
      isEcho: boolean;
      /** key.id da própria mensagem de reação, quando disponível */
      reactionExternalId: string | null;
      /** ISO — senderTimestampMs convertido; a ingestão decide se usa */
      reactedAt: string;
    }
  | { type: 'MESSAGE_SENT'; sessionId: string; tenantId: string; messageId: string }
  | { type: 'MESSAGE_DELIVERED'; sessionId: string; tenantId: string; messageId: string }
  | { type: 'MESSAGE_READ'; sessionId: string; tenantId: string; messageId: string }
  | {
      type: 'MESSAGE_FAILED';
      sessionId: string;
      tenantId: string;
      messageId?: string;
      /** `MESSAGE_REJECTION_REASONS` quando o canal recusou mensagem que já tinha saído; outros valores são falha no envio. */
      reason: string;
      /** Código do canal na recusa, só para diagnóstico: o significado está em `reason`. */
      errorCode?: string;
    }
  | {
      type: 'PRESENCE_UPDATED';
      sessionId: string;
      tenantId: string;
      /** Phone number extracted from the JID (e.g. "5511999887766") */
      phone: string;
      /** 'available' | 'unavailable' | 'composing' | 'recording' */
      presence: string;
    }
  | {
      type: 'CONTACT_AVATAR_UPDATED';
      tenantId: string;
      phone: string;
      avatarUrl: string;
    }
  | {
      type: 'GROUP_AVATAR_UPDATED';
      tenantId: string;
      /** JID numérico do grupo (sem @g.us) */
      groupJid: string;
      avatarUrl: string;
    }
  | {
      type: 'CHAT_STATE_UPDATED';
      sessionId: string;
      tenantId: string;
      /** Telefone (conversa individual) ou groupJid sem @g.us (grupo). */
      chatId: string;
      isGroup: boolean;
      /**
       * Estado alterado em outro aparelho do mesmo usuário.
       *
       * Campo ausente significa "o WhatsApp não falou disso", nunca "false" — assim
       * um evento de fixação não apaga o estado de arquivamento.
       */
      state: RemoteChatState;
    };

/**
 * Estado de conversa espelhado de outro aparelho, já traduzido da semântica crua da
 * engine (ver normalizeChatState no adapter Baileys).
 */
export interface RemoteChatState {
  /** Lida em outro aparelho: zera o contador e a marcação manual. */
  read?: true;
  /**
   * Total de não lidas segundo o WhatsApp. Só chega do history sync, única fonte que
   * entrega valor absoluto — em chats.update o número é incremento.
   */
  unreadCount?: number;
  /** Marcada como não lida em outro aparelho: não mexe no contador. */
  manuallyUnread?: true;
  archived?: boolean;
  pinned?: boolean;
  mutedUntil?: Date | null;
}

export type InternalEventType = InternalMessagingEvent['type'];
