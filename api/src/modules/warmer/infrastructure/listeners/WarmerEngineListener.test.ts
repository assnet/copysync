import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { logger } from '../../../../shared/logger/logger';
import { WarmerEngineListener, type WarmerEngineListenerDeps } from './WarmerEngineListener';

const NOW = new Date('2026-12-07T15:00:00.000Z');
const EVENTS = ['MESSAGE_RECEIVED', 'MESSAGE_DELIVERED', 'MESSAGE_READ', 'MESSAGE_FAILED', 'SESSION_DISCONNECTED', 'SESSION_LOGGED_OUT', 'SESSION_CONNECTED'];

function setup() {
  const bus = new EventEmitter();
  const execute = () => ({ execute: vi.fn(async () => undefined as never) });
  const deps = {
    bus: bus as unknown as WarmerEngineListenerDeps['bus'],
    peers: {
      shouldSkip: vi.fn(async ({ sessionId, peerPhone }: { sessionId: string; peerPhone?: string | null }) => sessionId === 's1' && peerPhone === '5511'),
      sessionKind: vi.fn(async (id: string) => (id === 's1' ? ('ENROLLED' as const) : id === 'sd' ? ('DEDICATED' as const) : null)),
    },
    inbound: execute(),
    receipt: execute(),
    rejected: execute(),
    sessionDown: execute(),
    enrollDedicated: execute(),
    now: () => NOW,
  };
  const listener = new WarmerEngineListener(deps);
  listener.start();
  const emit = async (type: string, event: object) => {
    bus.emit(type, { type, tenantId: 't1', ...event });
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { bus, deps, listener, emit };
}

describe('WarmerEngineListener', () => {
  it('só a mensagem entre números do aquecedor chega ao banco', async () => {
    const { deps, emit } = setup();
    const received = { sessionId: 's1', from: '5511', body: 'oi', externalMessageId: 'x' };
    await emit('MESSAGE_RECEIVED', { ...received, isGroup: true });
    await emit('MESSAGE_RECEIVED', { ...received, fromMe: true });
    expect(deps.peers.shouldSkip).not.toHaveBeenCalled();
    await emit('MESSAGE_RECEIVED', { ...received, from: '5522' });
    expect(deps.inbound.execute).not.toHaveBeenCalled();
    await emit('MESSAGE_RECEIVED', received);
    expect(deps.inbound.execute).toHaveBeenCalledExactlyOnceWith({ sessionId: 's1', from: '5511', body: 'oi', externalMessageId: 'x', now: NOW });
  });

  it('recibo de sessão comum é ignorado e o repetido (grupo) consulta uma vez por tipo', async () => {
    const { deps, emit } = setup();
    await emit('MESSAGE_READ', { sessionId: 'outra', messageId: 'm' });
    for (let i = 0; i < 5; i += 1) await emit('MESSAGE_DELIVERED', { sessionId: 's1', messageId: 'm' });
    await emit('MESSAGE_READ', { sessionId: 's1', messageId: 'm' });
    expect(deps.receipt.execute.mock.calls).toEqual([
      [{ sessionId: 's1', messageId: 'm', kind: 'DELIVERED', now: NOW }],
      [{ sessionId: 's1', messageId: 'm', kind: 'READ', now: NOW }],
    ]);
  });

  it('recusa do canal só passa para sessão do aquecedor', async () => {
    const { deps, emit } = setup();
    const failed = { messageId: 'm', reason: 'ACCOUNT_RESTRICTED', errorCode: '463' };
    await emit('MESSAGE_FAILED', { sessionId: 'outra', ...failed });
    await emit('MESSAGE_FAILED', { sessionId: 's1', ...failed });
    expect(deps.rejected.execute).toHaveBeenCalledExactlyOnceWith({ sessionId: 's1', ...failed, now: NOW });
  });

  it('queda vai direto ao use case, com o motivo', async () => {
    const { bus, deps } = setup();
    bus.emit('SESSION_DISCONNECTED', { type: 'SESSION_DISCONNECTED', sessionId: 's1', tenantId: 't1', reason: 'SESSION_EXPIRED', wasConnected: false });
    expect(deps.sessionDown.execute).toHaveBeenCalledWith({
      event: 'SESSION_DISCONNECTED', sessionId: 's1', tenantId: 't1', reason: 'SESSION_EXPIRED', wasConnected: false, now: NOW,
    });
  });

  it('conexão inscreve só sessão dedicada', async () => {
    const { deps, emit } = setup();
    await emit('SESSION_CONNECTED', { sessionId: 's1' });
    expect(deps.enrollDedicated.execute).not.toHaveBeenCalled();
    await emit('SESSION_CONNECTED', { sessionId: 'sd' });
    expect(deps.enrollDedicated.execute).toHaveBeenCalledWith({ tenantId: 't1' });
  });

  it('erro não sai do listener', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const { deps, emit } = setup();
    deps.sessionDown.execute.mockRejectedValue(new Error('banco'));
    await emit('SESSION_LOGGED_OUT', { sessionId: 's1' });
    expect(error).toHaveBeenCalledOnce();
  });

  it('start duas vezes assina uma vez e stop solta tudo', () => {
    const { bus, listener } = setup();
    listener.start();
    expect(EVENTS.map((e) => bus.listenerCount(e))).toEqual(EVENTS.map(() => 1));
    listener.stop();
    expect(bus.eventNames()).toEqual([]);
  });
});
