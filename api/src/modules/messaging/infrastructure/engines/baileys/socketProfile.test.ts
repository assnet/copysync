import { describe, it, expect } from 'vitest';
import { HANDLED_SOCKET_EVENTS, buildSocketProfile } from './socketProfile';
import { SessionIngestionMode } from '../../../../sessions/domain/enums/SessionIngestionMode';

describe('buildSocketProfile — sessão completa', () => {
  it.each([true, false])('só repassa syncFullHistory=%s, sem opção nova, e escuta tudo', (syncFullHistory) => {
    const profile = buildSocketProfile(SessionIngestionMode.FULL, { syncFullHistory });
    expect(profile.socketOptions).toStrictEqual({ syncFullHistory });
    expect([...profile.listeners]).toEqual([
      'creds.update', 'connection.update', 'messages.upsert', 'messages.update', 'messages.reaction',
      'messaging-history.set', 'contacts.upsert', 'presence.update', 'chats.upsert', 'chats.update',
    ]);
    expect([...profile.listeners]).toEqual([...HANDLED_SOCKET_EVENTS]);
    expect(profile).toMatchObject({ ingestHistory: true, downloadMedia: true, fetchPushName: false });
  });
});

describe('buildSocketProfile — sessão só de aquecimento', () => {
  const profile = buildSocketProfile(SessionIngestionMode.WARMER, { syncFullHistory: true });

  it('não sincroniza histórico, mesmo com a opção global ligada', () => {
    expect(profile.socketOptions.syncFullHistory).toBe(false);
    expect(profile.socketOptions.shouldSyncHistoryMessage?.({ syncType: 0 } as never)).toBe(false);
    expect(profile.ingestHistory).toBe(false);
    expect(profile.downloadMedia).toBe(false);
  });

  it('ignora grupo, lista, status e canal; conversa 1:1 por telefone ou LID passa', () => {
    const ignore = profile.socketOptions.shouldIgnoreJid!;
    for (const jid of ['1203@g.us', '999@broadcast', 'status@broadcast', '555@newsletter']) expect(ignore(jid)).toBe(true);
    for (const jid of ['5511999990000@s.whatsapp.net', '777@lid', '5511999990000:3@s.whatsapp.net', '@s.whatsapp.net']) {
      expect(ignore(jid)).toBe(false);
    }
  });

  it('escuta só credencial, conexão, mensagem e recibo', () => {
    expect([...profile.listeners]).toEqual(['creds.update', 'connection.update', 'messages.upsert', 'messages.update']);
  });
});
