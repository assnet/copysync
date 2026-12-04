import type { IChatMessageRepository } from '../../domain/contracts/IChatMessageRepository';
import type { IChatConversationRepository } from '../../domain/contracts/IChatConversationRepository';
import type { IChatContactRepository } from '../../domain/contracts/IChatContactRepository';
import type { IMessagingEngine, OutboundLinkPreview } from '../../../messaging/domain/contracts/IMessagingEngine';
import type { IMediaFileStore } from '../../../media/domain/contracts/IMediaFileStore';
import type { ChatMessageLinkPreview } from '../../domain/entities/ChatMessage';
import { EngineRateLimitedError, EngineTemporarilyUnavailableError } from '../../../../shared/errors/internal/MessagingErrors';
import { NotFoundError } from '../../../../shared/errors/internal/ResourceErrors';
import { ChatMessageDirection, ChatMessageType } from '../../domain/enums/ChatMessageEnums';
import { logger } from '../../../../shared/logger/logger';
import { resolveConversationTarget, buildEngineMessageRef } from './resolveConversationTarget';
import type { ChatMessageDto, QuotedMessageSummary } from './ListMessagesUseCase';
import { type IFeatureUsageRecorder, recordFeatureUsage } from '../../../metrics/domain/contracts/IFeatureUsageRecorder';

/** Quem pediu o envio: `PANEL` = pessoa no painel do chat (conta em `chat_send`); `AUTOMATION` = sistema (oferta). */
export type ChatSendOrigin = 'PANEL' | 'AUTOMATION';

/** Chave do contador de uso para envio feito no painel. */
export const CHAT_SEND_USAGE_KEY = 'chat_send';

export interface SendMessageInput {
  conversationId: string;
  tenantId: string;
  content: string;
  quotedMessageId?: string | null;
  /** Telefones (dígitos) dos participantes marcados com @ no texto — menção estruturada. */
  mentions?: string[] | null;
  /** Prévia de link montada pelo sistema (oferta). A rota do painel não envia. */
  linkPreview?: OutboundLinkPreview | null;
  /** Obrigatório: só `PANEL` soma no uso do chat. */
  origin: ChatSendOrigin;
}

export class SendMessageUseCase {
  constructor(
    private readonly messageRepo: IChatMessageRepository,
    private readonly conversationRepo: IChatConversationRepository,
    private readonly contactRepo: IChatContactRepository,
    private readonly engine: IMessagingEngine | null,
    /** Opcional: grava a imagem da prévia de link enviada. Sem ele, a prévia fica sem miniatura. */
    private readonly files: IMediaFileStore | null = null,
    /** Contador de uso (fail-open). Sem ele nada é contado. */
    private readonly usage: IFeatureUsageRecorder | null = null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: SendMessageInput): Promise<ChatMessageDto> {
    const conv = await this.conversationRepo.findById(input.conversationId, input.tenantId);
    if (!conv) throw new NotFoundError('Conversation', input.conversationId);

    // Para grupos, não há contato — usa groupJid@g.us como destino
    const contact = conv.isGroup
      ? null
      : await this.contactRepo.findById(conv.contactId ?? '', input.tenantId);
    const target = resolveConversationTarget(conv, contact);

    // ── Busca mensagem citada antes do envio (usada na engine e no DTO) ────
    // O vínculo só existe com a citada encontrada **nesta** conversa. Sem ela, nada de vínculo:
    // o `create` resolveria o id também por `externalMessageId` em todo o tenant e poderia
    // ligar a resposta a uma mensagem de outro chat.
    let quotedEntity: Awaited<ReturnType<typeof this.messageRepo.findById>> | null = null;
    if (input.quotedMessageId) {
      const found = await this.messageRepo.findById(input.quotedMessageId, input.tenantId);
      if (found && found.conversationId === input.conversationId) {
        quotedEntity = found;
      } else {
        logger.warn(
          { conversationId: input.conversationId, quotedMessageId: input.quotedMessageId, found: !!found },
          'Quoted message not found in this conversation — sending without quote',
        );
      }
    }
    const quotedMessageId = quotedEntity?.id ?? null;

    // ── Envia via WhatsApp e obtém o messageId externo ────────────────────
    let externalMessageId: string | null = null;

    if (this.engine && conv.sessionId) {
      try {
        const result = await this.engine.sendTextMessage({
          sessionId: conv.sessionId,
          tenantId:  input.tenantId,
          to:        target.recipientPhone,
          body:      input.content,
          // Apagada não vai citada ao WhatsApp: a linha guarda o id da revogação e nenhum
          // conteúdo — o contato veria uma citação em branco. O vínculo no painel continua.
          quotedMessage: quotedEntity && !quotedEntity.isDeleted
            ? buildEngineMessageRef(target, quotedEntity)
            : null,
          mentions: input.mentions,
          ...(input.linkPreview ? { linkPreview: input.linkPreview } : {}),
        });
        externalMessageId = result.messageId;
      } catch (err) {
        logger.error({ err, conversationId: input.conversationId }, 'Falha ao enviar mensagem pela engine');
        // Para o chat e a fila de ofertas, limite do canal é indisponibilidade passageira (503), como sempre foi.
        throw err instanceof EngineRateLimitedError ? new EngineTemporarilyUnavailableError() : err;
      }
    } else {
      logger.warn(
        { conversationId: input.conversationId, hasEngine: !!this.engine, sessionId: conv.sessionId },
        'Engine indisponível ou sessão sem sessionId — mensagem salva sem envio real',
      );
    }

    // Prévia só para mensagem realmente enviada: sem envio (sem engine/sessão) não há id externo
    // para nomear a imagem nem cartão no WhatsApp, então grava sem prévia.
    const linkPreview = input.linkPreview && externalMessageId && conv.sessionId
      ? await this.persistLinkPreview(input.linkPreview, conv.sessionId, externalMessageId, input.conversationId)
      : null;

    // ── Persiste com o externalMessageId já resolvido ─────────────────────
    const message = await this.messageRepo.create({
      tenantId:          input.tenantId,
      conversationId:    input.conversationId,
      direction:         ChatMessageDirection.OUTBOUND,
      type:              ChatMessageType.TEXT,
      content:           input.content,
      quotedMessageId,
      externalMessageId,
      ...(linkPreview ? { linkPreview } : {}),
    });

    // Uso do chat: só envio feito por pessoa no painel e aceito pela engine (com id externo; "sem envio real" não
    // conta); sem esperar e sem falhar o envio
    if (input.origin === 'PANEL' && externalMessageId) {
      recordFeatureUsage(
        this.usage,
        { tenantId: input.tenantId, featureKey: CHAT_SEND_USAGE_KEY, kind: 'ACTION', at: this.now() },
        (err) => logger.warn({ err: (err as Error)?.name }, 'chat send usage not counted'),
      );
    }

    // Atualiza preview da última mensagem na conversa
    await this.conversationRepo.updateLastMessage(
      input.conversationId,
      input.tenantId,
      {
        lastMessagePreview: input.content,
        lastMessageAt: message.createdAt,
      },
    );

    // Monta resumo da mensagem citada a partir da entidade já buscada
    const quotedMessage: QuotedMessageSummary | null = quotedEntity
      ? {
          id:        quotedEntity.id,
          type:      quotedEntity.type,
          content:   quotedEntity.content,
          mediaUrl:  quotedEntity.mediaUrl,
          direction: quotedEntity.direction,
          isDeleted: quotedEntity.isDeleted,
        }
      : null;

    return {
      id:                message.id,
      conversationId:    message.conversationId,
      tenantId:          message.tenantId,
      direction:         message.direction,
      type:              message.type,
      content:           message.content,
      mediaUrl:          message.mediaUrl,
      mimeType:          message.mimeType,
      fileName:          message.fileName,
      durationSeconds:   message.durationSeconds,
      externalMessageId: message.externalMessageId,
      status:            message.status,
      isDeleted:         message.isDeleted,
      quotedMessageId:   message.quotedMessageId,
      quotedMessage,
      sentAt:            message.sentAt?.toISOString() ?? null,
      createdAt:         message.createdAt.toISOString(),
      fromParticipant:     message.fromParticipant,
      fromParticipantName: message.fromParticipantName,
      // Mensagem enviada por nós: não há avatar de participante de grupo.
      fromParticipantAvatarUrl: null,
      linkPreview:       message.linkPreview,
      // Mensagem recém-enviada ainda não tem reações.
      reactionsRevision: null,
      reactions:         [],
    };
  }

  /**
   * Grava a imagem da prévia (`<sessionId>_<externalId>_lp.jpg`, mesmo nome do recebimento) depois
   * do envio. Falha ao gravar = prévia sem miniatura; o envio já aconteceu e não falha.
   */
  private async persistLinkPreview(
    preview: OutboundLinkPreview,
    sessionId: string,
    externalMessageId: string,
    conversationId: string,
  ): Promise<ChatMessageLinkPreview> {
    let thumbnailUrl: string | null = null;
    if (this.files && preview.imageJpeg) {
      try {
        thumbnailUrl = await this.files.saveBuffer(preview.imageJpeg, `${sessionId}_${externalMessageId}_lp.jpg`);
      } catch (err) {
        logger.warn({ conversationId, err: (err as Error)?.name }, 'link preview image not saved');
      }
    }
    return { url: preview.url, title: preview.title, description: preview.description ?? null, thumbnailUrl };
  }
}
