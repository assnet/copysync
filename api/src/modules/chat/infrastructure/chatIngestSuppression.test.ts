import { afterEach, describe, expect, it, vi } from 'vitest';

const { publish } = vi.hoisted(() => ({ publish: vi.fn() }));
vi.mock('./ws/ChatWebSocketPublisher', () => ({ chatWsPublisher: { publish } }));

import { internalEventBus } from '../../../shared/events/InternalEventBus';
import { IngestIncomingMessageUseCase } from '../application/use-cases/IngestIncomingMessageUseCase';
import { IngestHistorySyncUseCase, type HistoryMessageItem } from '../application/use-cases/IngestHistorySyncUseCase';
import { registerChatIncomingMessageListener } from './listeners/ChatIncomingMessageListener';
import { registerChatMessageReactionListener } from './listeners/ChatMessageReactionListener';
import { registerChatConversationStateListener } from './listeners/ChatConversationStateListener';
import { registerChatPresenceListener } from './listeners/ChatPresenceListener';
import { registerChatMessageStatusListener } from './listeners/ChatMessageStatusListener';
import type { ChatIngestSuppressionInput } from '../domain/contracts/IChatIngestSuppression';

const PEER = '5511988887777';
const CLIENT = '5511900001111';
const EVENTS = ['MESSAGE_RECEIVED', 'MESSAGE_REACTION_UPDATED', 'CHAT_STATE_UPDATED', 'PRESENCE_UPDATED', 'MESSAGE_DELIVERED', 'MESSAGE_READ'];

/** `dedicada` ignora tudo; `s1` só a conversa com `PEER`. */
const suppression = {
  shouldSkip: vi.fn(async ({ sessionId, peerPhone }: ChatIngestSuppressionInput) => sessionId === 'dedicada' || peerPhone === PEER),
};

function deps() {
  const contactRepo = { findOrCreate: vi.fn(async () => ({ id: 'ct1' })) };
  const conversationRepo = {
    findActiveByContactAndSession: vi.fn(async () => ({ id: 'c1', unreadCount: 0 })),
    findActiveByGroupAndSession: vi.fn(async () => ({ id: 'g1', unreadCount: 0 })),
    create: vi.fn(),
    updateLastMessage: vi.fn(async () => undefined),
    incrementUnread: vi.fn(async () => undefined),
    findById: vi.fn(async () => ({ unreadCount: 1 })),
    applyRemoteState: vi.fn(async () => ({ conversationId: 'c1', changed: { pinned: true } })),
  };
  const messageRepo = {
    findByExternalId: vi.fn(async () => null),
    create: vi.fn(async () => ({ id: 'm1', createdAt: new Date() })),
    updateStatusByExternalId: vi.fn(async () => ({ id: 'm1', conversationId: 'c1', status: 'READ' })),
  };
  const reaction = { execute: vi.fn(async () => ({ messageId: 'm1' })) };
  const repos = [contactRepo, conversationRepo, messageRepo] as const;
  const untouched = () => {
    for (const repo of [...repos, reaction]) for (const fn of Object.values(repo)) expect(fn).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  };
  return { contactRepo, conversationRepo, messageRepo, reaction, untouched };
}

const emit = (type: string, payload: Record<string, unknown>) =>
  (internalEventBus.emit.bind(internalEventBus) as (t: string, p: unknown) => boolean)(type, { type, tenantId: 't1', ...payload });
const idle = async () => { for (let i = 0; i < 10; i += 1) await new Promise((r) => setImmediate(r)); };

afterEach(() => {
  for (const e of EVENTS) internalEventBus.removeAllListeners(e);
  vi.clearAllMocks();
});

describe('conversa suprimida — mensagem ao vivo', () => {
  function setup() {
    const d = deps();
    const gate = { isChatEnabled: vi.fn(async () => false) };
    const build = (chatGate?: typeof gate) => new IngestIncomingMessageUseCase(
      d.contactRepo as never, d.conversationRepo as never, d.messageRepo as never, undefined, chatGate, suppression,
    );
    return { d, gate, build };
  }

  it.each([['recebida', false], ['enviada por nós', true]])('%s: sem contato, conversa, não lidas nem WebSocket', async (_n, fromMe) => {
    const { d, build } = setup();
    registerChatIncomingMessageListener(build());
    emit('MESSAGE_RECEIVED', { sessionId: 's1', from: PEER, body: 'oi', externalMessageId: 'E1', fromMe });
    await idle();
    d.untouched();
  });

  it('com o chat desligado no cliente também não grava o contato', async () => {
    const { d, gate, build } = setup();
    expect(await build(gate).execute({ tenantId: 't1', sessionId: 's1', from: PEER, body: 'oi' })).toBeNull();
    d.untouched();
  });

  it('contato real e grupo na mesma sessão seguem normais, e o id do grupo não é tratado como telefone', async () => {
    const { d, build } = setup();
    const base = { tenantId: 't1', sessionId: 's1', body: 'oi' };
    expect(await build().execute({ ...base, from: CLIENT })).not.toBeNull();
    expect(await build().execute({ ...base, from: PEER, isGroup: true, groupJid: PEER, participant: PEER })).not.toBeNull();
    expect(suppression.shouldSkip).toHaveBeenLastCalledWith({ sessionId: 's1', peerPhone: null });
    expect(d.messageRepo.create).toHaveBeenCalledTimes(2);
  });

  it('sessão dedicada: nada gravado de ninguém', async () => {
    const { d, build } = setup();
    expect(await build().execute({ tenantId: 't1', sessionId: 'dedicada', from: CLIENT, body: 'oi' })).toBeNull();
    d.untouched();
  });
});

describe('conversa suprimida — entrega offline e eco do envio (append)', () => {
  const item = (over: Partial<HistoryMessageItem>): HistoryMessageItem => ({
    externalMessageId: 'E1', from: PEER, body: 'oi', fromMe: true, timestamp: new Date(0), ...over,
  });
  const run = async (sessionId: string, messages: HistoryMessageItem[]) => {
    const d = deps();
    new IngestHistorySyncUseCase(d.contactRepo as never, d.conversationRepo as never, d.messageRepo as never, undefined, suppression)
      .execute({ tenantId: 't1', sessionId, messages });
    await idle();
    return d;
  };

  it('eco do texto enviado e resposta do par não são gravados', async () => {
    (await run('s1', [item({}), item({ externalMessageId: 'E2', fromMe: false })])).untouched();
  });

  it('no mesmo lote, contato real e grupo são gravados', async () => {
    const d = await run('s1', [
      item({}),
      item({ externalMessageId: 'E2', from: CLIENT }),
      item({ externalMessageId: 'E3', isGroup: true, groupJid: '1203', participant: PEER }),
    ]);
    expect(d.messageRepo.create.mock.calls.map(([m]: unknown[]) => (m as { externalMessageId: string }).externalMessageId)).toEqual(['E2', 'E3']);
    expect(d.contactRepo.findOrCreate).toHaveBeenCalledTimes(1);
    expect(d.contactRepo.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({ phone: CLIENT }));
  });

  it('sessão dedicada: nada gravado', async () => {
    (await run('dedicada', [item({ from: CLIENT }), item({ externalMessageId: 'E3', isGroup: true, groupJid: '1203' })])).untouched();
  });
});

describe('conversa suprimida — estado, presença, recibo e reação', () => {
  function setup() {
    const d = deps();
    registerChatConversationStateListener(d.conversationRepo as never, undefined, suppression);
    registerChatPresenceListener(undefined, suppression);
    registerChatMessageStatusListener(d.messageRepo as never, undefined, suppression);
    registerChatMessageReactionListener(d.reaction as never, undefined, suppression);
    return d;
  }
  const react = { targetExternalMessageId: 'E1', emoji: 'x', reactorKey: 'k', reactorPhone: PEER, reactedAt: new Date(0).toISOString() };

  it('estado da conversa e presença do par não gravam nem publicam', async () => {
    const d = setup();
    emit('CHAT_STATE_UPDATED', { sessionId: 's1', chatId: PEER, isGroup: false, state: { read: true } });
    emit('PRESENCE_UPDATED', { sessionId: 's1', phone: PEER, presence: 'composing' });
    await idle();
    d.untouched();
  });

  it('sessão dedicada: nenhum dos quatro listeners age', async () => {
    const d = setup();
    emit('CHAT_STATE_UPDATED', { sessionId: 'dedicada', chatId: '1203', isGroup: true, state: { read: true } });
    emit('PRESENCE_UPDATED', { sessionId: 'dedicada', phone: CLIENT, presence: 'composing' });
    emit('MESSAGE_DELIVERED', { sessionId: 'dedicada', messageId: 'E1' });
    emit('MESSAGE_READ', { sessionId: 'dedicada', messageId: 'E1' });
    emit('MESSAGE_REACTION_UPDATED', { sessionId: 'dedicada', ...react });
    await idle();
    d.untouched();
  });

  it('reação do par numa mensagem de grupo continua valendo; grupo e contato real seguem', async () => {
    const d = setup();
    emit('MESSAGE_REACTION_UPDATED', { sessionId: 's1', ...react });
    emit('CHAT_STATE_UPDATED', { sessionId: 's1', chatId: '1203', isGroup: true, state: { read: true } });
    emit('PRESENCE_UPDATED', { sessionId: 's1', phone: CLIENT, presence: 'composing' });
    emit('MESSAGE_READ', { sessionId: 's1', messageId: 'E1' });
    await idle();
    expect(d.reaction.execute).toHaveBeenCalledTimes(1);
    expect(d.conversationRepo.applyRemoteState).toHaveBeenCalledTimes(1);
    expect(d.messageRepo.updateStatusByExternalId).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledTimes(4);
  });
});
