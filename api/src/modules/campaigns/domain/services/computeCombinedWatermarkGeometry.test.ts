import { describe, expect, it } from 'vitest';
import { computeCombinedWatermarkGeometry } from './computeCombinedWatermarkGeometry';

describe('computeCombinedWatermarkGeometry', () => {
  it('CREST: logo 62 % no topo, espaço 6 %, texto 32 % centralizado; largura = maior dos dois', () => {
    const g = computeCombinedWatermarkGeometry('CREST', 100, 5);
    expect(g.logo).toEqual({ left: (160 - 62) / 2, top: 0, width: 62, height: 62 });
    expect(g.text.top).toBeCloseTo(68);
    expect(g.text.height).toBeCloseTo(32);
    expect(g.width).toBeCloseTo(160);
    expect(g.text.left).toBeCloseTo(0);
    expect(g.pill).toBeNull();
    // Nome curto: o logo manda na largura e o texto fica no meio
    const short = computeCombinedWatermarkGeometry('CREST', 100, 1);
    expect(short.width).toBeCloseTo(62);
    expect(short.text.left).toBeCloseTo(15);
  });

  it('TAG: círculo = altura, anel 4 %, espaço 25 %, texto 55 % no meio da altura', () => {
    const g = computeCombinedWatermarkGeometry('TAG', 100, 4);
    expect(g.logo).toEqual({ left: 0, top: 0, width: 100, height: 100 });
    expect(g.ring).toBeCloseTo(4);
    expect(g.text.left).toBeCloseTo(125);
    expect(g.text.height).toBeCloseTo(55);
    expect(g.text.top).toBeCloseTo(22.5);
    expect(g.width).toBeCloseTo(125 + 220);
  });

  it('PILL: logo 76 % a 12 % da borda, espaço 20 %, texto 45 %, folga 50 % à direita, fundo do bloco todo', () => {
    const g = computeCombinedWatermarkGeometry('PILL', 100, 4);
    expect(g.logo.left).toBeCloseTo(12);
    expect(g.logo.top).toBeCloseTo(12);
    expect(g.logo.width).toBeCloseTo(76);
    expect(g.text.left).toBeCloseTo(108);
    expect(g.text.height).toBeCloseTo(45);
    expect(g.width).toBeCloseTo(108 + 180 + 50);
    expect(g.pill).toEqual({ left: 0, top: 0, width: g.width, height: 100 });
    expect(g.ring).toBe(0);
  });

  it('proporção linear: largura ÷ altura não depende da altura', () => {
    for (const layout of ['CREST', 'TAG', 'PILL'] as const) {
      const a = computeCombinedWatermarkGeometry(layout, 100, 3.3);
      const b = computeCombinedWatermarkGeometry(layout, 1000, 3.3);
      expect(b.width / b.height).toBeCloseTo(a.width / a.height, 6);
    }
  });
});
