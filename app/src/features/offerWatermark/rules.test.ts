import { describe, expect, it } from 'vitest';
import {
  WATERMARK_COMBINED_GEOMETRY, WATERMARK_COMBINED_HEIGHT_RATIO, WATERMARK_LAYOUTS, WATERMARK_POSITIONS, WATERMARK_SIZES, checkWatermarkLogo,
  combinedMarkGeometry, normalizeDraft, checkWatermarkText, computeWatermarkPlacement, draftProblem, draftToUpdate,
  isDraftDirty, textMarkDimensions, toDraft,
} from './rules';
import type { OfferWatermark } from './types';

const saved: OfferWatermark = {
  enabled: true, kind: 'TEXT', text: 'Achados', position: 'BOTTOM_RIGHT', size: 'MEDIUM', opacity: 80,
  imageUrl: null, canEdit: true, updatedAt: null, layout: 'TAG',
};

describe('computeWatermarkPlacement (espelho da API)', () => {
  // Mesmos números da regra da API: lado menor × 15/22/30 %, margem 4 %
  const photo = { width: 800, height: 800 };
  const mark = { width: 512, height: 128 };

  it.each(WATERMARK_SIZES.map((s, i) => [s, [120, 176, 240][i]] as const))('%s → largura %i em foto 800', (size, width) => {
    expect(computeWatermarkPlacement(photo, mark, 'CENTER', size).width).toBe(width);
  });

  it('5 posições com margem de 32 px na foto 800 (MEDIUM: 176 × 44)', () => {
    const at = (p: (typeof WATERMARK_POSITIONS)[number]) => computeWatermarkPlacement(photo, mark, p, 'MEDIUM');
    expect(at('TOP_LEFT')).toEqual({ width: 176, height: 44, left: 32, top: 32 });
    expect(at('TOP_RIGHT')).toEqual({ width: 176, height: 44, left: 592, top: 32 });
    expect(at('BOTTOM_LEFT')).toEqual({ width: 176, height: 44, left: 32, top: 724 });
    expect(at('BOTTOM_RIGHT')).toEqual({ width: 176, height: 44, left: 592, top: 724 });
    expect(at('CENTER')).toEqual({ width: 176, height: 44, left: 312, top: 378 });
  });

  it('marca alta demais é reduzida mantendo a proporção (igual à API)', () => {
    const p = computeWatermarkPlacement({ width: 1200, height: 200 }, { width: 50, height: 500 }, 'TOP_LEFT', 'LARGE');
    expect(p.height).toBe(200 - 2 * 8);
    expect(p.width).toBe(Math.round(p.height / 10));
  });

  it('texto: medida do canvas quando houver; senão estimativa', () => {
    const ink = { x: -2, y: -90, width: 300, height: 92 };
    expect(textMarkDimensions('Ana', () => ink)).toEqual(ink);
    expect(textMarkDimensions('Ana').width).toBeGreaterThan(textMarkDimensions('A').width);
  });

  // Mesmos números da API (modo `height`): altura das letras = lado menor × 5/7/9 %, margem 4 %
  const FRASE = { width: 1180, height: 118 };
  it.each(WATERMARK_SIZES.map((s, i) => [s, [30, 42, 54][i]] as const))('texto %s → altura %i em foto 600', (size, height) => {
    const p = computeWatermarkPlacement({ width: 600, height: 600 }, FRASE, 'CENTER', size, 'height');
    expect(p.height).toBe(height);
    expect(p.width).toBe(height * 10);
  });

  it('texto 600×600 MEDIUM no canto: 420 × 42 com margem 24 (igual à API)', () => {
    expect(computeWatermarkPlacement({ width: 600, height: 600 }, FRASE, 'BOTTOM_RIGHT', 'MEDIUM', 'height'))
      .toEqual({ width: 420, height: 42, left: 156, top: 534 });
  });

  it('texto mais largo que a área útil: reduz mantendo a proporção (igual à API)', () => {
    const p = computeWatermarkPlacement({ width: 600, height: 600 }, { width: 3000, height: 100 }, 'TOP_LEFT', 'LARGE', 'height');
    expect(p).toEqual({ width: 552, height: 18, left: 24, top: 24 });
  });
});

describe('logo + nome (espelho da API)', () => {
  it('razões de altura do bloco por estilo e tamanho', () => {
    expect(WATERMARK_LAYOUTS).toEqual(['CREST', 'TAG', 'PILL']);
    expect(WATERMARK_COMBINED_HEIGHT_RATIO).toEqual({
      CREST: { SMALL: 0.12, MEDIUM: 0.16, LARGE: 0.2 },
      TAG: { SMALL: 0.07, MEDIUM: 0.09, LARGE: 0.11 },
      PILL: { SMALL: 0.07, MEDIUM: 0.09, LARGE: 0.11 },
    });
  });

  it.each([
    ['CREST', [72, 96, 120]], ['TAG', [42, 54, 66]], ['PILL', [42, 54, 66]],
  ] as const)('%s: altura do bloco em foto 600 (P/M/G)', (layout, heights) => {
    WATERMARK_SIZES.forEach((size, i) => {
      expect(computeWatermarkPlacement({ width: 600, height: 600 }, { width: 3000, height: 1000 }, 'CENTER', size, { combined: layout }).height).toBe(heights[i]);
    });
  });

  it('geometria interna (letras com proporção 4:1)', () => {
    const ink = { width: 400, height: 100 };
    const crest = combinedMarkGeometry('CREST', ink);
    expect(crest.width).toBeCloseTo(1.28);
    expect(crest.logo).toEqual({ x: expect.closeTo(0.33), y: 0, width: 0.62, height: 0.62 });
    expect(crest.text).toEqual({ x: 0, y: expect.closeTo(0.68), width: expect.closeTo(1.28), height: 0.32 });
    // Nome curto: o logo manda na largura e o nome fica centralizado
    const short = combinedMarkGeometry('CREST', { width: 100, height: 100 });
    expect(short.width).toBeCloseTo(0.62);
    expect(short.text.x).toBeCloseTo(0.15);

    const tag = combinedMarkGeometry('TAG', ink);
    expect(tag.width).toBeCloseTo(3.45);
    expect(tag.logo).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(tag.text).toEqual({ x: 1.25, y: expect.closeTo(0.225), width: expect.closeTo(2.2), height: 0.55 });

    const pill = combinedMarkGeometry('PILL', ink);
    expect(pill.width).toBeCloseTo(3.38);
    expect(pill.logo).toEqual({ x: 0.12, y: 0.12, width: 0.76, height: 0.76 });
    expect(pill.text).toEqual({ x: expect.closeTo(1.08), y: expect.closeTo(0.275), width: expect.closeTo(1.8), height: 0.45 });
    expect(WATERMARK_COMBINED_GEOMETRY.PILL.background).toBe('rgba(0,0,0,0.55)');
    expect(WATERMARK_COMBINED_GEOMETRY.TAG.ring).toBe(0.04);
  });

  it('placement pela proporção do bloco: TAG M no canto e CREST G no centro (foto 600)', () => {
    expect(computeWatermarkPlacement({ width: 600, height: 600 }, { width: 3450, height: 1000 }, 'BOTTOM_RIGHT', 'MEDIUM', { combined: 'TAG' }))
      .toEqual({ width: 186, height: 54, left: 390, top: 522 });
    expect(computeWatermarkPlacement({ width: 600, height: 600 }, { width: 1280, height: 1000 }, 'CENTER', 'LARGE', { combined: 'CREST' }))
      .toEqual({ width: 154, height: 120, left: 223, top: 240 });
  });

  it('rascunho sem estilo (antigo) cai em TAG; salvar leva kind e layout', () => {
    const old = { ...toDraft(saved), kind: 'COMBINED' as const } as Partial<ReturnType<typeof toDraft>>;
    delete old.layout;
    const d = normalizeDraft(old as ReturnType<typeof toDraft>);
    expect(d.layout).toBe('TAG');
    expect(draftToUpdate({ ...d, layout: 'CREST' })).toMatchObject({ kind: 'COMBINED', layout: 'CREST' });
    expect(draftProblem({ ...d, text: '' })).toBe('empty');
    expect(toDraft({ ...saved, layout: undefined as never }).layout).toBe('TAG');
  });
});

describe('regras de entrada', () => {
  it('texto: 1–32 caracteres numa linha (code points)', () => {
    expect(checkWatermarkText('  ')).toBe('empty');
    expect(checkWatermarkText('a'.repeat(32))).toBeNull();
    expect(checkWatermarkText('a'.repeat(33))).toBe('tooLong');
    expect(checkWatermarkText('😀'.repeat(32))).toBeNull();
    expect(checkWatermarkText('a\nb')).toBe('lineBreak');
  });

  it('logo: PNG/WebP até 1 MiB', () => {
    expect(checkWatermarkLogo({ type: 'image/png', size: 1024 * 1024 })).toBeNull();
    expect(checkWatermarkLogo({ type: 'image/webp', size: 1024 * 1024 + 1 })).toBe('MEDIA_TOO_LARGE');
    expect(checkWatermarkLogo({ type: 'image/jpeg', size: 10 })).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('rascunho: sujo só se diferente; texto vazio vira null; tipo logo aceita texto vazio', () => {
    const d = toDraft(saved);
    expect(isDraftDirty(d, saved)).toBe(false);
    expect(isDraftDirty({ ...d, text: 'Achados ' }, saved)).toBe(false);
    expect(isDraftDirty({ ...d, opacity: 60 }, saved)).toBe(true);
    expect(draftToUpdate({ ...d, kind: 'IMAGE', text: '' })).toMatchObject({ kind: 'IMAGE', text: null });
    expect(draftProblem({ ...d, kind: 'IMAGE', text: '' })).toBeNull();
    expect(draftProblem({ ...d, kind: 'TEXT', text: '' })).toBe('empty');
  });
});
