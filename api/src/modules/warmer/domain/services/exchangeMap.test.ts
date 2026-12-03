import { describe, expect, it } from 'vitest';
import { buildExchangeMap, type ExchangeTotal } from './exchangeMap';

const number = (id: string) => ({ id, sessionName: `Sessão ${id}`, workerId: 'w1', hasOpenRestriction: id === 'c' });
const total = (senderId: string, recipientId: string, sent: number, delivered = sent): ExchangeTotal => ({
  senderId, recipientId, sent, delivered,
});
const abc = ['a', 'b', 'c'].map(number);

describe('buildExchangeMap', () => {
  it('separa A→B de B→A e soma por número', () => {
    const map = buildExchangeMap({ numbers: abc, totals: [total('b', 'a', 4, 3), total('a', 'b', 10, 9)] });
    expect(map.links).toEqual([
      { aId: 'a', bId: 'b', aToB: { sent: 10, delivered: 9 }, bToA: { sent: 4, delivered: 3 } },
    ]);
    expect(map.nodes.find((n) => n.id === 'a')).toMatchObject({ sent: 10, received: 3, partners: 1 });
    expect(map.nodes.find((n) => n.id === 'b')).toMatchObject({ sent: 4, received: 9, partners: 1 });
    expect(map.nodes.find((n) => n.id === 'c')).toMatchObject({ sent: 0, received: 0, partners: 0, hasOpenRestriction: true, workerId: 'w1' });
    expect(map.totals).toEqual({ sent: 14, delivered: 12 });
  });

  it('cobertura é pares que conversaram sobre pares possíveis', () => {
    const totals = [total('a', 'b', 1), total('b', 'a', 1), total('a', 'c', 5)];
    expect(buildExchangeMap({ numbers: abc, totals }).coverage).toEqual({ percent: 33.3, talkedPairs: 1, possiblePairs: 3 });
    const all = [...totals, total('c', 'a', 1), total('b', 'c', 1), total('c', 'b', 1)];
    expect(buildExchangeMap({ numbers: abc, totals: all }).coverage.percent).toBe(100);
  });

  it('zero ou um número tem cobertura 0 %', () => {
    for (const numbers of [[], [number('a')]]) {
      const map = buildExchangeMap({ numbers, totals: [] });
      expect(map.coverage).toEqual({ percent: 0, talkedPairs: 0, possiblePairs: 0 });
      expect(map.nodes).toHaveLength(numbers.length);
    }
  });

  it('ignora número fora da lista, par consigo mesmo e linha zerada', () => {
    const map = buildExchangeMap({ numbers: abc, totals: [total('a', 'removido', 5), total('a', 'a', 5), total('a', 'b', 0)] });
    expect(map.links).toEqual([]);
    expect(map.totals.sent).toBe(0);
  });

  it('o corte mantém os mais ativos e informa quantos ficaram de fora', () => {
    const numbers = Array.from({ length: 63 }, (_, i) => number(`n${String(i).padStart(2, '0')}`));
    const totals = numbers.slice(3).map((n, i) => total(n.id, 'n62', i + 1));
    const map = buildExchangeMap({ numbers, totals });
    expect(map.nodes).toHaveLength(60);
    expect(map.hiddenNodes).toBe(3);
    expect(map.nodes[0]!.id).toBe('n62');
    expect(map.nodes.some((n) => ['n00', 'n01', 'n02'].includes(n.id))).toBe(false);
    expect(map.coverage.possiblePairs).toBe((63 * 62) / 2);
    const cut = buildExchangeMap({ numbers: abc, totals: [total('a', 'b', 9), total('b', 'c', 1)], maxNodes: 2 });
    expect(cut.nodes.map((n) => n.id)).toEqual(['b', 'a']);
    expect(cut.links).toHaveLength(1);
  });

  it('foco devolve só o número e os parceiros dele', () => {
    const numbers = ['a', 'b', 'c', 'd'].map(number);
    const totals = [total('a', 'b', 1), total('c', 'a', 2), total('b', 'c', 50), total('c', 'd', 50)];
    const map = buildExchangeMap({ numbers, totals, focusId: 'a' });
    expect(map.nodes.map((n) => n.id)).toEqual(['a', 'c', 'b']);
    expect(map.links.map((l) => `${l.aId}${l.bId}`).sort()).toEqual(['ab', 'ac']);
    expect(map.coverage.possiblePairs).toBe(6);
    const cut = buildExchangeMap({ numbers, totals, focusId: 'a', maxNodes: 2 });
    expect(cut.nodes.map((n) => n.id)).toEqual(['a', 'c']);
    expect(cut.hiddenNodes).toBe(1);
  });

  it('foco sem conversa devolve só ele; desconhecido devolve vazio', () => {
    expect(buildExchangeMap({ numbers: abc, totals: [], focusId: 'a' }).nodes.map((n) => n.id)).toEqual(['a']);
    expect(buildExchangeMap({ numbers: abc, totals: [], focusId: 'x' }).nodes).toEqual([]);
  });
});
