/** Acima disto o desenho fica ilegível: ficam os mais ativos. */
export const EXCHANGE_MAP_MAX_NODES = 60;

/** Mensagens de um sentido; `delivered` = com entrega ou recebimento confirmado. */
export interface ExchangeVolume {
  sent: number;
  delivered: number;
}

export interface ExchangeTotal extends ExchangeVolume {
  senderId: string;
  recipientId: string;
}

export interface ExchangeNodeStats {
  sent: number;
  /** Chegaram a ele. */
  received: number;
  partners: number;
}

/** Os campos de exibição (rótulos, estado, fase, nota, worker, restrição) passam direto para o nó. */
export type ExchangeMapNode<N extends { id: string }> = N & ExchangeNodeStats;

/** Uma ligação por par, com `aId` < `bId`. */
export interface ExchangeMapLink {
  aId: string;
  bId: string;
  aToB: ExchangeVolume;
  bToA: ExchangeVolume;
}

export interface ExchangeMap<N extends { id: string }> {
  /** Do mais ativo para o menos ativo; com foco, o número focado vem primeiro. */
  nodes: ExchangeMapNode<N>[];
  links: ExchangeMapLink[];
  /** Do conjunto inteiro, mesmo com corte ou foco. Par "conversou" quando os dois lados enviaram. */
  coverage: { percent: number; talkedPairs: number; possiblePairs: number };
  /** Do conjunto inteiro. */
  totals: ExchangeVolume;
  /** Números (com foco: parceiros) que ficaram de fora do corte. */
  hiddenNodes: number;
}

const emptyVolume = (): ExchangeVolume => ({ sent: 0, delivered: 0 });

function addVolume(target: ExchangeVolume, source: ExchangeVolume): void {
  target.sent += source.sent;
  target.delivered += source.delivered;
}

const linkActivity = (l: ExchangeMapLink) => l.aToB.sent + l.bToA.sent;

/** Soma os sentidos por par; ignora número fora da lista (removido) e linha sem movimento. */
function buildLinks(knownIds: ReadonlySet<string>, totals: readonly ExchangeTotal[]): ExchangeMapLink[] {
  const links = new Map<string, ExchangeMapLink>();
  for (const total of totals) {
    const { senderId, recipientId } = total;
    if (senderId === recipientId || !knownIds.has(senderId) || !knownIds.has(recipientId)) continue;
    if (total.sent === 0) continue;
    const forward = senderId < recipientId;
    const [aId, bId] = forward ? [senderId, recipientId] : [recipientId, senderId];
    const key = `${aId}|${bId}`;
    const link = links.get(key) ?? { aId, bId, aToB: emptyVolume(), bToA: emptyVolume() };
    addVolume(forward ? link.aToB : link.bToA, total);
    links.set(key, link);
  }
  return [...links.values()];
}

function nodeStats(numbers: readonly { id: string }[], links: readonly ExchangeMapLink[]): Map<string, ExchangeNodeStats> {
  const stats = new Map(numbers.map((n) => [n.id, { sent: 0, received: 0, partners: 0 }]));
  for (const { aId, bId, aToB, bToA } of links) {
    for (const [id, out, back] of [[aId, aToB, bToA], [bId, bToA, aToB]] as const) {
      const node = stats.get(id)!;
      node.sent += out.sent;
      node.received += back.delivered;
      node.partners += 1;
    }
  }
  return stats;
}

/**
 * Mapa de trocas: nós, ligações com os dois sentidos e cobertura. Com `focusId`, só o número e os parceiros
 * dele (ligações entre parceiros ficam de fora); foco desconhecido devolve nós vazios. `totals` precisa ser do
 * conjunto inteiro mesmo com foco: a cobertura sai dele.
 */
export function buildExchangeMap<N extends { id: string }>(input: {
  numbers: readonly N[];
  totals: readonly ExchangeTotal[];
  focusId?: string | null;
  maxNodes?: number;
}): ExchangeMap<N> {
  const { focusId, maxNodes = EXCHANGE_MAP_MAX_NODES } = input;
  const allLinks = buildLinks(new Set(input.numbers.map((n) => n.id)), input.totals);
  const stats = nodeStats(input.numbers, allLinks);

  const count = input.numbers.length;
  const possiblePairs = (count * Math.max(0, count - 1)) / 2;
  const talkedPairs = allLinks.filter((l) => l.aToB.sent > 0 && l.bToA.sent > 0).length;
  const totals = emptyVolume();
  for (const link of allLinks) {
    addVolume(totals, link.aToB);
    addVolume(totals, link.bToA);
  }

  const links = focusId ? allLinks.filter((l) => l.aId === focusId || l.bId === focusId) : allLinks;
  // Com foco, a atividade que ordena e corta é só a que houve com ele.
  const activity = new Map<string, number>(focusId ? [[focusId, Number.POSITIVE_INFINITY]] : []);
  for (const link of links) {
    for (const id of [link.aId, link.bId]) activity.set(id, (activity.get(id) ?? 0) + linkActivity(link));
  }
  const activityOf = (id: string) => activity.get(id) ?? 0;
  const candidates = input.numbers
    .filter((n) => !focusId || activity.has(n.id))
    .sort((x, y) => (activityOf(x.id) === activityOf(y.id) ? (x.id < y.id ? -1 : 1) : activityOf(y.id) - activityOf(x.id)));
  const nodes = candidates.slice(0, maxNodes).map((n) => ({ ...n, ...stats.get(n.id)! }));
  const visible = new Set(nodes.map((n) => n.id));

  return {
    nodes,
    links: links.filter((l) => visible.has(l.aId) && visible.has(l.bId)),
    coverage: {
      percent: possiblePairs === 0 ? 0 : Math.round((talkedPairs / possiblePairs) * 1000) / 10,
      talkedPairs,
      possiblePairs,
    },
    totals,
    hiddenNodes: candidates.length - nodes.length,
  };
}
