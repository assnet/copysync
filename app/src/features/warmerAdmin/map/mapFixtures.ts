import type { WarmerExchangeMap, WarmerMapLink, WarmerMapNode, WarmerNumberState } from '../types';

/** Dados de teste do mapa. */
export function mapNode(id: string, patch: Partial<WarmerMapNode> = {}): WarmerMapNode {
  return {
    id, tenantId: 't1', tenantName: 'Loja Um', sessionName: `Sessão ${id}`, phone: '5511999990000', dedicated: false,
    state: 'WARMING' as WarmerNumberState, pauseReason: null, day: 4, phase: 2, healthScore: 90, ownerWorkerId: null,
    restriction: null, sent: 0, received: 0, partners: 0, failed: 0, ...patch,
  };
}

export const mapLink = (aId: string, bId: string, aSent: number, bSent: number): WarmerMapLink => ({
  aId, bId, aToB: { sent: aSent, delivered: aSent }, bToA: { sent: bSent, delivered: bSent },
});

/** Monta a resposta com totais e cobertura coerentes com as ligações. */
export function exchangeMap(nodes: WarmerMapNode[], links: WarmerMapLink[], patch: Partial<WarmerExchangeMap> = {}): WarmerExchangeMap {
  const sentBy = (id: string) => links.reduce((sum, l) => sum + (l.aId === id ? l.aToB.sent : l.bId === id ? l.bToA.sent : 0), 0);
  const sentTo = (id: string) => links.reduce((sum, l) => sum + (l.aId === id ? l.bToA.delivered : l.bId === id ? l.aToB.delivered : 0), 0);
  const possiblePairs = (nodes.length * Math.max(0, nodes.length - 1)) / 2;
  const talkedPairs = links.filter((l) => l.aToB.sent > 0 && l.bToA.sent > 0).length;
  const sent = links.reduce((sum, l) => sum + l.aToB.sent + l.bToA.sent, 0);
  return {
    window: '7d', from: '2026-11-26T12:00:00.000Z', to: '2026-12-03T12:00:00.000Z', focus: null,
    nodes: nodes.map((n) => ({
      ...n, sent: sentBy(n.id), received: sentTo(n.id), partners: links.filter((l) => l.aId === n.id || l.bId === n.id).length,
    })),
    links,
    coverage: { percent: possiblePairs === 0 ? 0 : Math.round((talkedPairs / possiblePairs) * 1000) / 10, talkedPairs, possiblePairs },
    totals: { sent, delivered: sent },
    hiddenNodes: 0,
    ...patch,
  };
}
