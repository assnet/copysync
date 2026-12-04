import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

interface FakeSocket {
  config: Record<string, unknown>;
  handlers: Record<string, (u: unknown) => Promise<void>>;
  authState: { creds: { registered: boolean } };
  end: ReturnType<typeof vi.fn>;
  resyncAppState: ReturnType<typeof vi.fn>;
  groupMetadata: ReturnType<typeof vi.fn>;
  sendNode: ReturnType<typeof vi.fn>;
  ev: { on: (e: string, h: (u: unknown) => Promise<void>) => void; removeAllListeners: ReturnType<typeof vi.fn> };
  ws: { on: ReturnType<typeof vi.fn> };
}
const h = vi.hoisted(() => ({
  sockets: [] as unknown[],
  creds: {} as { me?: { id: string; name?: string } },
  download: vi.fn(async () => Buffer.from([1])),
}));

vi.mock('@whiskeysockets/baileys', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  default: (config: Record<string, unknown>) => {
    const s: FakeSocket = {
      config,
      handlers: {},
      authState: { creds: { registered: true } },
      end: vi.fn(),
      resyncAppState: vi.fn(async () => undefined),
      groupMetadata: vi.fn(async () => ({ subject: 'G', participants: [] })),
      sendNode: vi.fn(async () => undefined),
      ev: { on: (e, fn) => { s.handlers[e] = fn; }, removeAllListeners: vi.fn() },
      ws: { on: vi.fn() },
    };
    h.sockets.push(s);
    return s;
  },
  downloadMediaMessage: h.download,
  makeCacheableSignalKeyStore: (k: unknown) => k,
}));
vi.mock('./baileysWaVersion', () => ({
  WA_VERSION_REJECTED_STATUS: 405,
  waVersionResolver: { resolve: async () => undefined, reportRejected: () => undefined },
}));
vi.mock('./BaileysAuthStatePersistence', async (importOriginal) => ({
  isRegisteredCreds: (await importOriginal<typeof import('./BaileysAuthStatePersistence')>()).isRegisteredCreds,
  buildBaileysAuthState: async () => ({ state: { creds: h.creds, keys: {} }, saveCreds: async () => undefined }),
  releaseAuthState: async () => undefined,
  discardAuthState: async () => undefined,
  suspendAuthState: async () => undefined,
}));
vi.mock('../../../../media/infrastructure/mediaContainer', () => ({ mediaContainer: { mediaFileStore: {} } }));

import { BaileysMessagingEngineAdapter } from './BaileysMessagingEngineAdapter';
import { BaileysSessionRegistry } from './BaileysSessionRegistry';
import { HANDLED_SOCKET_EVENTS } from './socketProfile';
import { sentMediaCache } from './sentMediaCache';
import { internalEventBus } from '../../../../../shared/events/InternalEventBus';
import { SessionIngestionMode } from '../../../../sessions/domain/enums/SessionIngestionMode';
import type { ISessionProfileReader } from '../../../domain/contracts/ISessionProfileReader';

const S = 'sess-profile';
const T = 'tenant-profile';
const PHONE = '5511988887777';
const registry = BaileysSessionRegistry.get();

async function open(profileOf?: ISessionProfileReader['profileOf']) {
  const history = { execute: vi.fn() };
  const adapter = new BaileysMessagingEngineAdapter(
    { updateStatus: vi.fn(async () => undefined), updatePhone: vi.fn(async () => undefined) } as never,
    {} as never, {} as never, {} as never, history as never, undefined, undefined,
    profileOf ? { profileOf } : undefined,
  );
  await adapter.connectSession({ sessionId: S, tenantId: T });
  return { adapter, history, sock: h.sockets.at(-1) as FakeSocket };
}
const warmer = async () => SessionIngestionMode.WARMER;

function events(type: 'MESSAGE_RECEIVED' | 'MESSAGE_DELIVERED' | 'MESSAGE_READ' | 'MESSAGE_FAILED') {
  const out: Array<Record<string, unknown>> = [];
  internalEventBus.on(type, (e) => { out.push(e as unknown as Record<string, unknown>); });
  return out;
}

beforeEach(() => {
  for (const { sessionId } of registry.getAll()) registry.delete(sessionId);
  h.sockets.length = 0;
  h.creds = {};
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  for (const t of ['MESSAGE_RECEIVED', 'MESSAGE_DELIVERED', 'MESSAGE_READ', 'MESSAGE_FAILED']) internalEventBus.removeAllListeners(t);
});

describe('abertura do socket — sessão completa', () => {
  it.each([
    ['sem leitor de perfil', undefined],
    ['perfil FULL', async () => SessionIngestionMode.FULL],
    ['falha ao ler o perfil', async () => { throw new Error('db down'); }],
  ])('%s: mesmas opções e listeners de sempre', async (_n, reader) => {
    const { sock } = await open(reader);
    expect(Object.keys(sock.config).sort()).toEqual(
      ['auth', 'browser', 'getMessage', 'logger', 'markOnlineOnConnect', 'qrTimeout', 'syncFullHistory'],
    );
    expect(Object.keys(sock.handlers)).toHaveLength(HANDLED_SOCKET_EVENTS.length);
    expect(Object.keys(sock.handlers).sort()).toEqual([...HANDLED_SOCKET_EVENTS].sort());
    await sock.handlers['connection.update']({ connection: 'open' });
    expect(sock.resyncAppState).not.toHaveBeenCalled();
  });

  it('leitura do perfil pendurada não prende a abertura: segue como completa', async () => {
    vi.useFakeTimers();
    const opening = open(() => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(Object.keys((await opening).sock.handlers)).toHaveLength(HANDLED_SOCKET_EVENTS.length);
  });
});

describe('abertura do socket — sessão só de aquecimento', () => {
  it('abre sem histórico, só com os listeners usados, e mantém o ack de status e o reenvio', async () => {
    const { sock } = await open(warmer);
    expect(Object.keys(sock.handlers).sort()).toEqual(['connection.update', 'creds.update', 'messages.update', 'messages.upsert']);
    expect(sock.config.syncFullHistory).toBe(false);
    expect((sock.config.shouldSyncHistoryMessage as () => boolean)()).toBe(false);
    expect(sock.ws.on).toHaveBeenCalledWith('CB:status', expect.any(Function));
    sentMediaCache().set(S, 'OUT1', { conversation: 'oi' });
    await expect((sock.config.getMessage as (k: object) => Promise<unknown>)({ id: 'OUT1' })).resolves.toEqual({ conversation: 'oi' });
  });

  it('mensagem 1:1 por LID vira evento com o telefone; mídia não é baixada', async () => {
    const { sock } = await open(warmer);
    const received = events('MESSAGE_RECEIVED');
    await sock.handlers['messages.upsert']({ type: 'notify', messages: [{
      key: { remoteJid: '777@lid', remoteJidAlt: `${PHONE}@s.whatsapp.net`, id: 'IN1', fromMe: false },
      message: { imageMessage: { mimetype: 'image/jpeg' } },
    }] });
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      sessionId: S, tenantId: T, from: PHONE, authorLid: '777', externalMessageId: 'IN1',
      fromMe: false, isGroup: false, msgType: 'IMAGE', mediaUrl: null, linkPreview: null,
    });
    expect(h.download).not.toHaveBeenCalled();
  });

  it('grupo não vira evento nem consulta metadados; entrega offline não vai ao histórico do chat', async () => {
    const { sock, history } = await open(warmer);
    const received = events('MESSAGE_RECEIVED');
    await sock.handlers['messages.upsert']({ type: 'notify', messages: [{
      key: { remoteJid: '1203@g.us', participant: `${PHONE}@s.whatsapp.net`, id: 'G1' }, message: { conversation: 'oi' },
    }] });
    await sock.handlers['messages.upsert']({ type: 'append', messages: [{
      key: { remoteJid: `${PHONE}@s.whatsapp.net`, id: 'A1' }, message: { conversation: 'oi' },
    }] });
    await new Promise((resolve) => setImmediate(resolve));
    expect(received).toHaveLength(0);
    expect(sock.groupMetadata).not.toHaveBeenCalled();
    expect(history.execute).not.toHaveBeenCalled();
  });

  it('recibos de entrega e leitura saem com o id devolvido no envio', async () => {
    const { sock } = await open(warmer);
    const delivered = events('MESSAGE_DELIVERED');
    const read = events('MESSAGE_READ');
    const key = { remoteJid: '777@lid', id: 'OUT1', fromMe: true };
    await sock.handlers['messages.update']([{ key, update: { status: 3 } }, { key, update: { status: 4 } }]);
    expect(delivered).toEqual([{ type: 'MESSAGE_DELIVERED', sessionId: S, tenantId: T, messageId: 'OUT1' }]);
    expect(read).toEqual([{ type: 'MESSAGE_READ', sessionId: S, tenantId: T, messageId: 'OUT1' }]);
  });

  it('recusa do servidor vira MESSAGE_FAILED com o código; só 463 aponta para a conta', async () => {
    const { sock } = await open(warmer);
    const failed = events('MESSAGE_FAILED');
    const key = (id: string, fromMe = true) => ({ remoteJid: '777@lid', id, fromMe });
    const rejected = (...messageStubParameters: string[]) => ({ status: 0, messageStubParameters });
    await sock.handlers['messages.update']([
      { key: key('R1'), update: rejected('463', 'Your account has been restricted') },
      { key: key('R2'), update: rejected('479') },
      { key: key('R3'), update: rejected('403') },
      { key: key('R4'), update: { status: 0 } },
      { key: key('OK'), update: { status: 2 } },
      { key: key('IN', false), update: rejected('463') },
    ]);
    const base = { type: 'MESSAGE_FAILED', sessionId: S, tenantId: T };
    expect(failed).toEqual([
      { ...base, messageId: 'R1', reason: 'ACCOUNT_RESTRICTED', errorCode: '463' },
      { ...base, messageId: 'R2', reason: 'REJECTED', errorCode: '479' },
      { ...base, messageId: 'R3', reason: 'REJECTED', errorCode: '403' },
      { ...base, messageId: 'R4', reason: 'REJECTED' },
    ]);
  });

  it('recusa fundida no eco do próprio envio também vira MESSAGE_FAILED', async () => {
    const { sock } = await open(warmer);
    const failed = events('MESSAGE_FAILED');
    const echo = { key: { remoteJid: '777@lid', id: 'E1', fromMe: true }, message: { conversation: 'oi' } };
    await sock.handlers['messages.upsert']({ type: 'append', messages: [{ ...echo, status: 1 }] });
    expect(failed).toEqual([]);
    await sock.handlers['messages.upsert']({ type: 'append', messages: [{ ...echo, status: 0, messageStubParameters: ['463'] }] });
    expect(failed).toMatchObject([{ messageId: 'E1', reason: 'ACCOUNT_RESTRICTED' }]);
  });

  it('ao conectar busca o nome do perfil só quando falta; falha não derruba a sessão', async () => {
    h.creds = { me: { id: `${PHONE}:1@s.whatsapp.net` } };
    const { sock } = await open(warmer);
    sock.resyncAppState.mockRejectedValueOnce(new Error('timeout'));
    await sock.handlers['connection.update']({ connection: 'open' });
    expect(sock.resyncAppState).toHaveBeenCalledWith(['critical_block'], true);
    expect(registry.has(S)).toBe(true);

    h.creds.me!.name = 'Loja';
    await sock.handlers['connection.update']({ connection: 'open' });
    expect(sock.resyncAppState).toHaveBeenCalledTimes(1);
  });
});
