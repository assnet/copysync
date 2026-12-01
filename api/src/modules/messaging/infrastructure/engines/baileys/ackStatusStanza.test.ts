import { describe, expect, it, vi } from 'vitest';
import { attachStatusAck, buildStatusAck } from './ackStatusStanza';

const log = { warn: vi.fn(), debug: vi.fn() };

describe('buildStatusAck', () => {
  it('status de contato: id, to, class e type', () => {
    expect(buildStatusAck({ tag: 'status', attrs: { id: '3A20', from: '5511999999999@s.whatsapp.net', type: 'media' } }))
      .toEqual({ tag: 'ack', attrs: { id: '3A20', to: '5511999999999@s.whatsapp.net', class: 'status', type: 'media' } });
  });

  it('status de grupo: mantém participant e recipient, sem código de erro', () => {
    const ack = buildStatusAck({
      tag: 'status',
      attrs: { id: 'AC00', from: '120363000000000000@g.us', type: 'text', participant: '111@lid', recipient: '222@lid', offline: '3', t: '1' },
    });
    expect(ack?.attrs).toEqual({ id: 'AC00', to: '120363000000000000@g.us', class: 'status', participant: '111@lid', recipient: '222@lid', type: 'text' });
    expect(ack?.attrs).not.toHaveProperty('error');
  });

  it('sem id ou from não monta ack', () => {
    expect(buildStatusAck({ tag: 'status', attrs: { from: 'x@s.whatsapp.net' } })).toBeNull();
    expect(buildStatusAck({ tag: 'status', attrs: { id: '1' } })).toBeNull();
  });
});

describe('attachStatusAck', () => {
  function fakeSocket(sendNode = vi.fn(async () => undefined)) {
    const handlers: Record<string, (node: never) => void> = {};
    return { handlers, sendNode, ws: { on: (e: string, h: (node: never) => void) => { handlers[e] = h; } } };
  }

  it('responde a CB:status pelo socket', async () => {
    const s = fakeSocket();
    attachStatusAck(s, 's1', log);
    s.handlers['CB:status']({ tag: 'status', attrs: { id: '3A20', from: 'a@s.whatsapp.net', type: 'media' } } as never);
    await vi.waitFor(() => expect(s.sendNode).toHaveBeenCalledWith({
      tag: 'ack', attrs: { id: '3A20', to: 'a@s.whatsapp.net', class: 'status', type: 'media' },
    }));
  });

  it('falha no envio não vira rejeição solta', async () => {
    const s = fakeSocket(vi.fn(async () => { throw new Error('closed'); }));
    attachStatusAck(s, 's1', log);
    s.handlers['CB:status']({ tag: 'status', attrs: { id: '1', from: 'a@s.whatsapp.net' } } as never);
    await vi.waitFor(() => expect(log.warn).toHaveBeenCalledWith(expect.objectContaining({ statusId: '1' }), 'Status stanza ack failed'));
  });

  it('socket sem ws.on (dublê de teste) é ignorado', () => {
    expect(() => attachStatusAck({ ws: {} }, 's1', log)).not.toThrow();
  });
});
