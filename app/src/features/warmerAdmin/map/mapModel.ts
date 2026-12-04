import type { WarmerExchangeMap, WarmerMapNode, WarmerMapVolume } from '../types';

const NOTHING: WarmerMapVolume = { sent: 0, delivered: 0 };

/** O que o desenho, a matriz e a lista leem; a mesma resposta vira os mesmos números nos três. */
export interface MapModel {
  /** Agrupados por conta, em ordem fixa: atualizar a leitura não muda ninguém de lugar. */
  nodes: WarmerMapNode[];
  byId: ReadonlyMap<string, WarmerMapNode>;
  links: WarmerExchangeMap['links'];
  /** Números do conjunto inteiro, inclusive os que não couberam. */
  totalNumbers: number;
  /** Maior volume de um sentido: referência da espessura e da cor. */
  maxSent: number;
  /** Todos os números estão aqui com todas as ligações (sem corte e sem recorte por um número). */
  complete: boolean;
  volume: (fromId: string, toId: string) => WarmerMapVolume;
}

/** Números que formam `pairs` duplas: n(n−1)/2 = pairs. */
export const numbersFromPairs = (pairs: number) => Math.round((1 + Math.sqrt(1 + 8 * pairs)) / 2);

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

export function buildMapModel(map: WarmerExchangeMap): MapModel {
  const nodes = [...map.nodes].sort(
    (a, b) =>
      collator.compare(a.tenantName, b.tenantName) ||
      collator.compare(a.tenantId, b.tenantId) ||
      collator.compare(a.sessionName, b.sessionName) ||
      collator.compare(a.id, b.id),
  );
  const volumes = new Map<string, WarmerMapVolume>();
  let maxSent = 0;
  for (const { aId, bId, aToB, bToA } of map.links) {
    volumes.set(`${aId}|${bId}`, aToB);
    volumes.set(`${bId}|${aId}`, bToA);
    maxSent = Math.max(maxSent, aToB.sent, bToA.sent);
  }
  return {
    nodes,
    byId: new Map(nodes.map((n) => [n.id, n])),
    links: map.links,
    // Uma dupla já diz o total; sem dupla há zero ou um número, e ele está na lista.
    totalNumbers: map.coverage.possiblePairs > 0 ? numbersFromPairs(map.coverage.possiblePairs) : nodes.length,
    maxSent,
    complete: map.focus === null && map.hiddenNodes === 0,
    volume: (fromId, toId) => volumes.get(`${fromId}|${toId}`) ?? NOTHING,
  };
}

/** Conversou = os dois lados enviaram (mesma regra da cobertura da API). */
export const havePairTalked = (model: MapModel, a: string, b: string) =>
  model.volume(a, b).sent > 0 && model.volume(b, a).sent > 0;

export interface PartnerExchange {
  node: WarmerMapNode;
  sent: number;
  received: number;
  talked: boolean;
}

/** Todos os outros números do ponto de vista de um: do que mais trocou ao que nunca trocou. */
export function partnersOf(model: MapModel, id: string): PartnerExchange[] {
  return model.nodes
    .filter((n) => n.id !== id)
    .map((node) => {
      const sent = model.volume(id, node.id).sent;
      const received = model.volume(node.id, id).sent;
      return { node, sent, received, talked: sent > 0 && received > 0 };
    })
    .sort((x, y) => y.sent + y.received - (x.sent + x.received));
}

/** Quantos parceiros já conversaram com ele. Com corte, o que falta na tela vem da contagem da API. */
export function talkedPartners(model: MapModel, node: WarmerMapNode): number {
  return model.complete ? partnersOf(model, node.id).filter((p) => p.talked).length : node.partners;
}

export interface MapPair {
  a: WarmerMapNode;
  b: WarmerMapNode;
  aSent: number;
  bSent: number;
}

function allPairs(model: MapModel): MapPair[] {
  return model.nodes.flatMap((a, i) =>
    model.nodes.slice(i + 1).map((b) => ({ a, b, aSent: model.volume(a.id, b.id).sent, bSent: model.volume(b.id, a.id).sent })),
  );
}

const isWarming = (p: MapPair) => p.a.state === 'WARMING' && p.b.state === 'WARMING';

/**
 * Pares que ainda não conversaram, primeiro os que já poderiam (os dois aquecendo). Vazio com corte ou recorte:
 * a lista pareceria completa e não seria.
 */
export function missingPairs(model: MapModel): MapPair[] {
  if (!model.complete) return [];
  const missing = allPairs(model).filter((p) => p.aSent === 0 || p.bSent === 0);
  return [...missing.filter(isWarming), ...missing.filter((p) => !isWarming(p))];
}

/** Um lado envia pelo menos o dobro do outro, com diferença que não é acaso de poucas mensagens. */
const UNBALANCED_RATIO = 2;
const UNBALANCED_MIN_GAP = 6;

/** Pares que conversaram com um lado falando demais; `a` é sempre quem enviou mais. */
export function unbalancedPairs(model: MapModel): MapPair[] {
  return allPairs(model)
    .filter((p) => p.aSent > 0 && p.bSent > 0)
    .map((p) => (p.aSent >= p.bSent ? p : { a: p.b, b: p.a, aSent: p.bSent, bSent: p.aSent }))
    .filter((p) => p.aSent >= p.bSent * UNBALANCED_RATIO && p.aSent - p.bSent >= UNBALANCED_MIN_GAP)
    .sort((x, y) => y.aSent - y.bSent - (x.aSent - x.bSent));
}

export interface MapSummary {
  numbers: number;
  talked: number;
  possible: number;
  percent: number;
  missing: number;
}

export function summarizeMap(map: WarmerExchangeMap, model: MapModel): MapSummary {
  const { talkedPairs, possiblePairs, percent } = map.coverage;
  return { numbers: model.totalNumbers, talked: talkedPairs, possible: possiblePairs, percent, missing: possiblePairs - talkedPairs };
}
