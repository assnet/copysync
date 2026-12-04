import { describe, expect, it } from 'vitest';
import { WarmerRestrictionSignal } from '../enums/WarmerEnums';
import { DEFAULT_ENGINE_SETTINGS } from './engineSettings';
import { deliveryPeersOf, detectRestriction, type DirectionDelivery, type RestrictionObservation, type UndeliveredPeer } from './restrictionDetector';

const settings = DEFAULT_ENGINE_SETTINGS.restriction;
const signalOf = (seen: RestrictionObservation) => detectRestriction(seen, settings)?.signal ?? null;
const peer = (peerId: string, undelivered: number, deliveredWithOthers = 3): UndeliveredPeer => ({
  peerId,
  undelivered,
  deliveredWithOthers,
  messageIds: Array.from({ length: undelivered }, (_, i) => `${peerId}-${i}`),
});

describe('detectRestriction', () => {
  it('sem evidência não acusa', () => {
    expect(signalOf({})).toBeNull();
    expect(signalOf({ sessionForbidden: false, outbound: [], inbound: [], sessionConnected: true })).toBeNull();
  });

  it('sessão derrubada como proibida acusa na hora', () => {
    expect(signalOf({ sessionForbidden: true })).toBe(WarmerRestrictionSignal.SESSION_FORBIDDEN);
  });

  it('limite de taxa acusa a partir do limiar do dia', () => {
    expect(signalOf({ rateLimitsToday: 1 })).toBeNull();
    expect(detectRestriction({ rateLimitsToday: 2 }, settings)).toEqual({
      signal: WarmerRestrictionSignal.RATE_LIMIT_REPEATED,
      evidence: { rateLimits: 2 },
    });
  });

  it('recusas seguidas acusam a partir do limiar', () => {
    expect(signalOf({ consecutiveRejections: 2 })).toBeNull();
    expect(signalOf({ consecutiveRejections: 3 })).toBe(WarmerRestrictionSignal.SEND_REJECTED);
  });

  it('enviadas sem entrega acusam com vários parceiros saudáveis e quantidade mínima', () => {
    expect(signalOf({ outbound: [peer('b', 1), peer('c', 1)] })).toBeNull();
    expect(detectRestriction({ outbound: [peer('b', 2), peer('c', 1)] }, settings)).toEqual({
      signal: WarmerRestrictionSignal.UNDELIVERED_OUTBOUND,
      evidence: { windowMinutes: 180, peers: 2, undelivered: 3, messageIds: ['b-0', 'b-1', 'c-0'] },
    });
  });

  it('parceiros saudáveis que não conseguem entregar para ele acusam, se a sessão está conectada', () => {
    const inbound = [peer('b', 1), peer('c', 1)];
    expect(signalOf({ inbound: [peer('b', 9)], sessionConnected: true })).toBeNull();
    expect(signalOf({ inbound, sessionConnected: true })).toBe(WarmerRestrictionSignal.UNREACHABLE_INBOUND);
    expect(signalOf({ inbound, sessionConnected: false })).toBeNull();
  });

  it('par isolado não acusa nenhum dos dois lados', () => {
    expect(signalOf({ outbound: [peer('b', 50)], sessionConnected: true })).toBeNull();
    expect(signalOf({ inbound: [peer('a', 50)], sessionConnected: true })).toBeNull();
  });

  it('parceiro que também falha com os outros não conta como saudável', () => {
    expect(signalOf({ outbound: [peer('b', 5), peer('c', 5, 0)] })).toBeNull();
    expect(signalOf({ inbound: [peer('b', 5), peer('c', 5, 0)], sessionConnected: true })).toBeNull();
  });

  it('desligado nunca acusa', () => {
    const seen = { sessionForbidden: true, rateLimitsToday: 9, consecutiveRejections: 9 };
    expect(detectRestriction(seen, { ...settings, enabled: false })).toBeNull();
  });

  it('evidência leva só códigos: descarta texto e telefone', () => {
    const rejectionCodes = ['MESSAGE_SEND_FAILED', '403', '403', '5511987654321', 'not allowed to 5511987654321'];
    expect(detectRestriction({ consecutiveRejections: 5, rejectionCodes }, settings)?.evidence).toEqual({
      rejections: 5,
      errorCodes: ['MESSAGE_SEND_FAILED', '403'],
    });
  });
});

describe('deliveryPeersOf', () => {
  const direction = (senderId: string, recipientId: string, delivered: number, undelivered: number): DirectionDelivery => ({
    senderId,
    recipientId,
    delivered,
    undelivered,
    undeliveredMessageIds: undelivered > 0 ? [`${senderId}${recipientId}`] : [],
  });
  const blamed = (stats: DirectionDelivery[]) =>
    ['x', 'a', 'b', 'c'].filter((id) => signalOf({ ...deliveryPeersOf(id, stats), sessionConnected: true }) !== null);

  it('número que não recebe de ninguém é acusado; quem tentou falar com ele, não', () => {
    const stats = [direction('a', 'x', 0, 2), direction('b', 'x', 0, 2), direction('a', 'b', 5, 0), direction('b', 'a', 5, 0)];
    expect(deliveryPeersOf('x', stats).inbound).toEqual([
      { peerId: 'a', undelivered: 2, deliveredWithOthers: 5, messageIds: ['ax'] },
      { peerId: 'b', undelivered: 2, deliveredWithOthers: 5, messageIds: ['bx'] },
    ]);
    expect(blamed(stats)).toEqual(['x']);
  });

  it('número que não consegue enviar é acusado; os destinatários, não', () => {
    const stats = [direction('x', 'a', 0, 2), direction('x', 'b', 0, 2), direction('c', 'a', 3, 0), direction('c', 'b', 3, 0)];
    expect(blamed(stats)).toEqual(['x']);
  });

  it('a entrega do próprio número não serve de prova de saúde do parceiro', () => {
    const stats = [direction('x', 'a', 4, 2), direction('x', 'b', 4, 2)];
    expect(deliveryPeersOf('x', stats).outbound.map((p) => p.deliveredWithOthers)).toEqual([0, 0]);
    expect(blamed(stats)).toEqual([]);
  });

  it('par isolado com falha nos dois sentidos não acusa ninguém', () => {
    const stats = [direction('a', 'b', 0, 9), direction('b', 'a', 0, 9), direction('a', 'c', 5, 0), direction('c', 'b', 5, 0)];
    expect(blamed(stats)).toEqual([]);
  });
});
