import { describe, expect, it } from 'vitest';
// Fonte única dos limites na API (arquivo puro): preset mudou sem a vitrine, falha aqui.
import { WARMER_PLAN_PRESETS } from '../../../../../api/src/modules/tenants/domain/planPresets';
import { WARMER_EXTRA_NUMBER_PRICE, WARMER_PLAN_CATALOG, warmerCheckoutPath, warmerPriceFor } from './catalog';
import { warmerPlansStrings as t } from './strings';

describe('catálogo do Aquecedor (vitrine)', () => {
  it('três planos, um recomendado', () => {
    expect(WARMER_PLAN_CATALOG.map((p) => p.name)).toEqual(['LITE', 'PRO', 'MAX']);
    expect(WARMER_PLAN_CATALOG.filter((p) => p.recommended)).toHaveLength(1);
  });

  it('preços decididos: mensal, parcela do anual em 12x, anual à vista e número extra', () => {
    expect(WARMER_PLAN_CATALOG.map((p) => warmerPriceFor(p, 'monthly'))).toEqual([29.9, 119, 299]);
    expect(WARMER_PLAN_CATALOG.map((p) => warmerPriceFor(p, 'annual'))).toEqual([19.9, 89.9, 223.5]);
    expect(WARMER_PLAN_CATALOG.map((p) => p.priceAnnualCash)).toEqual([192.67, 870.4, 2163.9]);
    expect(WARMER_EXTRA_NUMBER_PRICE).toBe(24.9);
  });

  it('quantidade de números igual ao preset da API: 1, 5 e 15', () => {
    expect(WARMER_PLAN_CATALOG.map((p) => p.numbers)).toEqual([1, 5, 15]);
    for (const p of WARMER_PLAN_CATALOG) expect(WARMER_PLAN_PRESETS[p.planSlug].warmer_numbers, p.planSlug).toBe(p.numbers);
    expect(WARMER_PLAN_CATALOG.map((p) => p.planSlug)).toEqual(Object.keys(WARMER_PLAN_PRESETS));
  });

  it('link de compra por plano e período', () => {
    expect(warmerCheckoutPath('lite', 'monthly')).toBe('/redirect/warmer-lite-mensal');
    expect(warmerCheckoutPath('max', 'annual')).toBe('/redirect/warmer-max-anual');
  });

  it('texto sem marca nem promessa contra bloqueio, e diz o que o aquecimento não faz', () => {
    const texts = JSON.stringify([t, WARMER_PLAN_CATALOG]).toLowerCase();
    expect(texts).not.toMatch(/garant|sem bloqueio|evita|anti-?ban|100%|copysync|waio|instância/);
    expect(t.notice.body).toContain('não impede bloqueios');
  });
});
