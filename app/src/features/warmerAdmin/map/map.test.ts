import { describe, expect, it } from 'vitest';
import { getContrastRatio } from '@mui/material/styles';
import { chartColors } from '@/features/opsMetrics/chartColors';
import { buildTheme } from '@/theme/theme';
import { exchangeMap, mapLink, mapNode } from './mapFixtures';
import { buildMapModel, missingPairs, numbersFromPairs, partnersOf, summarizeMap, talkedPartners, unbalancedPairs } from './mapModel';
import { MATRIX_ALPHA, matrixLevel, matrixSteps } from './matrixScale';
import { linkHalves, linkWidth, wheelLayout, widthReferences } from './wheelLayout';

const nodes = [
  mapNode('a'),
  mapNode('b', { tenantId: 't2', tenantName: 'Ateliê' }),
  mapNode('c'),
  mapNode('d', { state: 'PAUSED' }),
];
const map = exchangeMap(nodes, [mapLink('a', 'b', 20, 4), mapLink('a', 'c', 5, 5), mapLink('b', 'c', 3, 0)]);

describe('modelo do mapa', () => {
  const model = buildMapModel(map);
  const ids = (pairs: { a: { id: string }; b: { id: string } }[]) => pairs.map((p) => [p.a.id, p.b.id].sort().join(''));

  it('agrupa por conta em ordem fixa, não por atividade', () => {
    expect(model.nodes.map((n) => n.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(buildMapModel({ ...map, nodes: [...map.nodes].reverse() }).nodes.map((n) => n.id)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('separa o que foi do que voltou e soma o mesmo total da API', () => {
    expect(model.volume('a', 'b').sent).toBe(20);
    expect(model.volume('b', 'a').sent).toBe(4);
    const total = model.nodes.flatMap((x) => model.nodes.map((y) => model.volume(x.id, y.id).sent)).reduce((s, n) => s + n, 0);
    expect(total).toBe(map.totals.sent);
  });

  it('resume em números, pares e faltantes; resposta sem retorno não conta como conversa', () => {
    expect(summarizeMap(map, model)).toEqual({ numbers: 4, talked: 2, possible: 6, percent: 33.3, missing: 4 });
  });

  it('lista os pares que faltam, primeiro os que já poderiam conversar', () => {
    const missing = ids(missingPairs(model));
    expect(missing[0]).toBe('bc');
    expect([...missing].sort()).toEqual(['ad', 'bc', 'bd', 'cd']);
  });

  it('aponta o par desequilibrado com quem fala mais na frente', () => {
    expect(unbalancedPairs(model)).toEqual([expect.objectContaining({ aSent: 20, bSent: 4, a: expect.objectContaining({ id: 'a' }) })]);
  });

  it('pouca mensagem não é desequilíbrio', () => {
    expect(unbalancedPairs(buildMapModel(exchangeMap(nodes, [mapLink('a', 'b', 4, 1)])))).toEqual([]);
  });

  it('com números ocultos não lista faltantes, que ficariam incompletos', () => {
    const cut = buildMapModel({ ...map, hiddenNodes: 3 });
    expect(missingPairs(cut)).toEqual([]);
    expect(talkedPartners(cut, cut.byId.get('b')!)).toBe(2);
  });

  it('parceiros de um número: do que mais trocou ao que nunca trocou', () => {
    expect(partnersOf(model, 'b').map((p) => [p.node.id, p.sent, p.received, p.talked])).toEqual([
      ['a', 4, 20, true], ['c', 3, 0, false], ['d', 0, 0, false],
    ]);
  });

  it('descobre o total de números pelas duplas possíveis', () => {
    expect([1, 3, 28, 1770].map(numbersFromPairs)).toEqual([2, 3, 8, 60]);
  });
});

describe('wheelLayout', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => mapNode(`n${i}`, { tenantId: `t${i % 4}`, tenantName: `Conta ${i % 4}`, phase: (i % 4) + 1 }));
  const sorted = (n: number) => buildMapModel(exchangeMap(many(n), [])).nodes;

  it.each([1, 2, 3, 12, 60])('%i números: pontos dentro do quadro e sem se sobrepor', (n) => {
    const layout = wheelLayout(sorted(n), 760);
    expect(layout.points).toHaveLength(n);
    for (const [i, p] of layout.points.entries()) {
      expect(p.x - p.r).toBeGreaterThanOrEqual(0);
      expect(p.y - p.r).toBeGreaterThanOrEqual(0);
      expect(p.y + p.r).toBeLessThanOrEqual(layout.height);
      for (const q of layout.points.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(p.r + q.r);
    }
  });

  it('um grupo por conta, com espaço maior entre contas do que dentro delas', () => {
    const layout = wheelLayout(sorted(12), 760);
    expect(layout.groups.map((g) => [g.name, g.size])).toEqual([['Conta 0', 3], ['Conta 1', 3], ['Conta 2', 3], ['Conta 3', 3]]);
    const gaps = layout.points.slice(1).map((p, i) => p.angle - layout.points[i].angle);
    expect(gaps[2]).toBeGreaterThan(gaps[0] * 1.5);
  });

  it('o ponto cresce com a fase', () => {
    const { points } = wheelLayout([mapNode('a', { phase: 1 }), mapNode('b', { phase: 4 })], 760);
    expect(points[1].r).toBeGreaterThan(points[0].r);
  });

  it('as duas metades se encontram no mesmo ponto', () => {
    const layout = wheelLayout(sorted(3), 760);
    const { fromA, fromB } = linkHalves(layout, layout.points[0], layout.points[1]);
    const end = (d: string) => d.split(' ').slice(-2).join(' ');
    expect(end(fromA)).toBe(end(fromB));
  });

  it('espessura cresce com o volume e some sem envio', () => {
    expect(linkWidth(0, 10, 5)).toBe(0);
    expect(linkWidth(1, 100, 5)).toBeGreaterThan(1);
    expect(linkWidth(100, 100, 5)).toBeGreaterThan(linkWidth(50, 100, 5));
    expect(linkWidth(100, 100, 60)).toBeLessThan(linkWidth(100, 100, 3));
  });

  it('referências da legenda não se repetem com volume baixo', () => {
    expect(widthReferences(0)).toEqual([]);
    expect(widthReferences(1)).toEqual([1]);
    expect(widthReferences(100)).toEqual([10, 40, 100]);
  });
});

describe('matrixScale', () => {
  it('zero é vazio e qualquer envio já pinta', () => {
    expect(matrixLevel(0, 50)).toBe(0);
    expect(matrixLevel(1, 5000)).toBe(1);
    expect(matrixLevel(5000, 5000)).toBe(5);
  });

  it.each([1, 2, 3, 7, 25, 100, 137])('máximo %i: as faixas da legenda cobrem tudo e batem com a cor da célula', (max) => {
    const steps = matrixSteps(max);
    expect(steps[0].from).toBe(1);
    expect(steps[steps.length - 1].to).toBe(max);
    for (let v = 1; v <= max; v += 1) {
      const step = steps.filter((s) => v >= s.from && v <= s.to);
      expect(step).toHaveLength(1);
      expect(step[0].level).toBe(matrixLevel(v, max));
    }
  });

  it.each(['light', 'dark'] as const)('texto da célula passa de 4,5:1 em todos os passos (%s)', (mode) => {
    const { palette } = buildTheme(mode);
    const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const paper = channels(palette.background.paper);
    const ink = channels(chartColors(mode).ordered[0]);
    for (const a of MATRIX_ALPHA[mode]) {
      const bg = `rgb(${paper.map((p, i) => Math.round(p + (ink[i] - p) * a)).join(', ')})`;
      expect(getContrastRatio(palette.text.primary, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
