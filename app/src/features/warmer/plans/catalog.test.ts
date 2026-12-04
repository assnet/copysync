import { describe, expect, it } from 'vitest';
// Fonte única dos limites na API (arquivo puro): preset mudou sem a vitrine, falha aqui.
import { WARMER_PLAN_PRESETS } from '../../../../../api/src/modules/tenants/domain/planPresets';
import { planShowcaseStrings as shared } from '@/components/planShowcase/strings';
import { plansStrings } from '@/features/plans/strings';
import { WARMER_EXTRA_NUMBER_PRICE, WARMER_PLAN_CATALOG, warmerAnnualSavings, warmerCheckoutPath, warmerMaxAnnualDiscountPercent, warmerPriceFor } from './catalog';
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

  it('economia do anual sai do catálogo: por mês sobre o mensal e percentual arredondado para baixo', () => {
    expect(WARMER_PLAN_CATALOG.map((p) => warmerAnnualSavings(p))).toEqual([
      { perMonth: 10, percent: 33 },
      { perMonth: 29.1, percent: 24 },
      { perMonth: 75.5, percent: 25 },
    ]);
    expect(warmerMaxAnnualDiscountPercent()).toBe(33);
    for (const p of WARMER_PLAN_CATALOG) {
      const { perMonth, percent } = warmerAnnualSavings(p);
      expect(perMonth).toBeCloseTo(p.price - p.priceAnnualMonthly, 2);
      expect(percent / 100).toBeLessThanOrEqual(perMonth / p.price);
      // À vista sai ainda mais barato que as 12 parcelas: o selo nunca promete mais do que o pior caso.
      expect(p.priceAnnualCash).toBeLessThan(p.priceAnnualMonthly * 12);
    }
  });

  it('plano sem desconto no anual não vira economia negativa no selo', () => {
    const flat = { ...WARMER_PLAN_CATALOG[0]!, priceAnnualMonthly: WARMER_PLAN_CATALOG[0]!.price };
    expect(warmerAnnualSavings(flat)).toEqual({ perMonth: 0, percent: 0 });
    expect(warmerMaxAnnualDiscountPercent([flat])).toBe(0);
    expect(warmerMaxAnnualDiscountPercent([])).toBe(0);
  });

  it('texto sem marca nem promessa contra bloqueio, e diz o que o aquecimento não faz', () => {
    // "Garantia" só existe como devolução em 7 dias, nos textos comuns das vitrines: nunca nos do Aquecedor.
    const texts = JSON.stringify([t, WARMER_PLAN_CATALOG]).toLowerCase();
    expect(texts).not.toMatch(/garant|sem bloqueio|evita|anti-?ban|banid|proteg|proteç|100%|copysync|waio|instância/);
    expect(t.notice.body).toContain('não impede bloqueios');
    expect(t.notice.visibility).toContain('visível para os outros assinantes');
  });

  it('não promete celular desligado: só o computador, e diz que a conta do celular segue ativa', () => {
    const texts = JSON.stringify(t).toLowerCase();
    expect(texts).not.toMatch(/celular desligado|sem (o )?celular|celular e o computador desligad/);
    expect(t.hero.title).toContain('computador desligado');
    expect(t.hero.leadDetail).toContain('celular');
    expect(t.faq.items[0].answer).toMatch(/celular precisa continuar com a conta de whatsapp ativa/i);
  });

  it('a promessa de 7 dias é a mesma da vitrine de Afiliados', () => {
    expect(plansStrings.guarantee).toBe(shared.guarantee);
    expect(plansStrings.trust.guarantee).toBe(shared.trust.guarantee);
    expect(`${shared.guarantee.title}. ${shared.guarantee.body}`).toBe(shared.guarantee.aria);
  });
});
