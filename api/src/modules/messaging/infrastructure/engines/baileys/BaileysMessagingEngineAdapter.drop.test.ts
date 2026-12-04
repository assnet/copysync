import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (u: unknown) => Promise<void>;
interface FakeSocket { handlers: Record<string, Handler> }
const h = vi.hoisted(() => ({ sockets: [] as unknown[] }));

vi.mock('@whiskeysockets/baileys', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  default: () => {
    const handlers: Record<string, Handler> = {};
    const s = {
      handlers,
      authState: { creds: { registered: true } },
      end: vi.fn(),
      ev: { on: (e: string, fn: Handler) => { handlers[e] = fn; }, removeAllListeners: vi.fn() },
      ws: { on: vi.fn() },
    };
    h.sockets.push(s);
    return s;
  },
  makeCacheableSignalKeyStore: (k: unknown) => k,
}));
vi.mock('./baileysWaVersion', () => ({
  WA_VERSION_REJECTED_STATUS: 405,
  waVersionResolver: { resolve: async () => undefined, reportRejected: () => undefined },
}));
vi.mock('./BaileysAuthStatePersistence', async (importOriginal) => ({
  isRegisteredCreds: (await importOriginal<typeof import('./BaileysAuthStatePersistence')>()).isRegisteredCreds,
  buildBaileysAuthState: async () => ({ state: { creds: { registered: true }, keys: {} }, saveCreds: async () => undefined }),
  releaseAuthState: async () => undefined,
  discardAuthState: async () => undefined,
  suspendAuthState: async () => undefined,
}));

import { BaileysMessagingEngineAdapter } from './BaileysMessagingEngineAdapter';
import { BaileysSessionRegistry } from './BaileysSessionRegistry';
import { internalEventBus } from '../../../../../shared/events/InternalEventBus';

const S = 'sess-drop';
const T = 'tenant-drop';
const registry = BaileysSessionRegistry.get();

async function setup() {
  const updateStatus = vi.fn(async (_id: string, _tenant: string, _update: Record<string, unknown>) => undefined);
  const adapter = new BaileysMessagingEngineAdapter(
    { updateStatus, updatePhone: vi.fn(async () => undefined) } as never,
    { clearCredentials: vi.fn(async () => undefined) } as never, {} as never, {} as never, {} as never,
  );
  await adapter.connectSession({ sessionId: S, tenantId: T });
  const fire = (u: unknown) => (h.sockets.at(-1) as FakeSocket).handlers['connection.update']!(u);
  const close = (statusCode: number) =>
    fire({ connection: 'close', lastDisconnect: { error: Object.assign(new Error('x'), { output: { statusCode } }) } });
  const updates = () => updateStatus.mock.calls.map(([, , u]) => u);
  return { adapter, fire, close, updates };
}

beforeEach(() => {
  registry.delete(S);
  h.sockets.length = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  registry.delete(S);
  internalEventBus.removeAllListeners('SESSION_DISCONNECTED');
  vi.useRealTimers();
});

describe('socket que fecha sozinho', () => {
  it('informa o instante da queda na mesma gravação do status', async () => {
    const { fire, close, updates } = await setup();
    await fire({ connection: 'open' });
    const at = new Date();
    await close(428);
    expect(updates().at(-1)).toEqual({ status: 'DISCONNECTED', droppedAt: at });
  });

  it('o evento separa a queda das reconexões que não chegam a abrir', async () => {
    const { fire, close } = await setup();
    const seen: unknown[] = [];
    internalEventBus.on('SESSION_DISCONNECTED', (e) => { seen.push((e as { wasConnected?: boolean }).wasConnected); });
    await fire({ connection: 'open' });
    await close(428);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.sockets).toHaveLength(2);
    await close(408);
    expect(seen).toEqual([true, false]);
  });

  it('credencial revogada também informa a queda, embora o status vá para novo pareamento', async () => {
    const { fire, close, updates } = await setup();
    await fire({ connection: 'open' });
    await close(401);
    expect(updates().at(-1)).toEqual({ status: 'CONNECTING', droppedAt: expect.any(Date) });
  });

  it('sessão assumida por outra instância (440): nada é gravado', async () => {
    const { fire, close, updates } = await setup();
    await fire({ connection: 'open' });
    const before = updates().length;
    await close(440);
    expect(updates()).toHaveLength(before);
  });
});
