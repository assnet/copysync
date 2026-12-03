import { isJidBroadcast, isJidGroup, isJidNewsletter } from '@whiskeysockets/baileys';
import type { UserFacingSocketConfig } from '@whiskeysockets/baileys';
import { SessionIngestionMode } from '../../../../sessions/domain/enums/SessionIngestionMode';

/** Every socket event this adapter subscribes to — detached when a socket is replaced. */
export const HANDLED_SOCKET_EVENTS = [
  'creds.update',
  'connection.update',
  'messages.upsert',
  'messages.update',
  'messages.reaction',
  'messaging-history.set',
  'contacts.upsert',
  'presence.update',
  'chats.upsert',
  'chats.update',
] as const;

export type HandledSocketEvent = (typeof HANDLED_SOCKET_EVENTS)[number];

export interface SocketProfile {
  /** Opções do `makeWASocket` que dependem do perfil. */
  socketOptions: Pick<UserFacingSocketConfig, 'syncFullHistory' | 'shouldIgnoreJid' | 'shouldSyncHistoryMessage'>;
  listeners: ReadonlySet<HandledSocketEvent>;
  /** Entrega offline (`append`) vai para a ingestão de histórico do chat. */
  ingestHistory: boolean;
  /** Baixa mídia recebida e miniaturas de prévia de link. */
  downloadMedia: boolean;
  /**
   * Busca o nome do perfil ao conectar, se faltar. Sem histórico a lib não faz a sincronização
   * inicial que o traz, e sem nome ela descarta em silêncio a presença "disponível": o "digitando…"
   * não apareceria no outro aparelho.
   */
  fetchPushName: boolean;
}

/** Grupo, lista/status (`@broadcast`) e canal: nada disso interessa a quem só conversa 1:1. */
function isNotDirectChat(jid: string): boolean {
  return Boolean(isJidGroup(jid) || isJidBroadcast(jid) || isJidNewsletter(jid));
}

/** Perfil da sessão → opções do socket e o que o adapter escuta. Puro. */
export function buildSocketProfile(mode: SessionIngestionMode, options: { syncFullHistory: boolean }): SocketProfile {
  if (mode === SessionIngestionMode.WARMER) {
    return {
      socketOptions: {
        syncFullHistory: false,
        // Não alcança as stanzas do próprio número (chaves, pareamento) nem `<status>` (attachStatusAck)
        shouldIgnoreJid: isNotDirectChat,
        shouldSyncHistoryMessage: () => false,
      },
      listeners: new Set<HandledSocketEvent>(['creds.update', 'connection.update', 'messages.upsert', 'messages.update']),
      ingestHistory: false,
      downloadMedia: false,
      fetchPushName: true,
    };
  }
  return {
    socketOptions: { syncFullHistory: options.syncFullHistory },
    listeners: new Set<HandledSocketEvent>(HANDLED_SOCKET_EVENTS),
    ingestHistory: true,
    downloadMedia: true,
    fetchPushName: false,
  };
}
