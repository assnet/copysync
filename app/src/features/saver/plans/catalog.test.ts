import { describe, expect, it } from 'vitest';
import { planShowcaseStrings as shared } from '@/components/planShowcase/strings';
import { SAVER_PLAN_CATALOG, saverAnnualSavings, saverAnnualTotal, saverCheckoutPath, saverMaxAnnualDiscountPercent, saverPlanBySlug, saverPriceFor } from './catalog';
import { saverPlansStrings as t } from './strings';

describe('catálogo do Saver (vitrine)', () => {
  it('três planos, um recomendado', () => {
    expect(SAVER_PLAN_CATALOG.map((p) => p.name)).toEqual(['LITE', 'PRO', 'MAX']);
    expect(SAVER_PLAN_CATALOG.filter((p) => p.recommended)).toHaveLength(1);
  });

  it('preços do design §2.1: mensal, anual por mês e total do ano', () => {
    expect(SAVER_PLAN_CATALOG.map((p) => saverPriceFor(p, 'monthly'))).toEqual([29.9, 39.9, 49.9]);
    expect(SAVER_PLAN_CATALOG.map((p) => saverPriceFor(p, 'annual'))).toEqual([23.9, 32.9, 39.9]);
    expect(SAVER_PLAN_CATALOG.map(saverAnnualTotal)).toEqual([286.8, 394.8, 478.8]);
    // à vista no checkout da Cakto (tarifa do parcelamento repassada)
    expect(SAVER_PLAN_CATALOG.map((p) => p.priceAnnualCash)).toEqual([231.38, 318.45, 386.3]);
  });

  it('limites iguais a SAVER_PLAN_PRESETS em api/src/modules/tenants/domain/planPresets.ts', () => {
    const bySlug = Object.fromEntries(SAVER_PLAN_CATALOG.map((p) => [p.planSlug, {
      saver_groups: p.limits.groups,
      saver_contacts: p.limits.contacts,
      saver_group_scans_per_day: p.limits.groupScansPerDay,
      saver_auto_refresh_enabled: p.limits.autoRefresh,
      whatsapp_sessions: p.limits.whatsappSessions,
    }]));
    expect(bySlug).toEqual({
      SAVER_LITE: { saver_groups: 10, saver_contacts: 10_000, saver_group_scans_per_day: 20, saver_auto_refresh_enabled: false, whatsapp_sessions: 1 },
      SAVER_PRO: { saver_groups: 50, saver_contacts: 50_000, saver_group_scans_per_day: 100, saver_auto_refresh_enabled: true, whatsapp_sessions: 1 },
      SAVER_MAX: { saver_groups: null, saver_contacts: null, saver_group_scans_per_day: 500, saver_auto_refresh_enabled: true, whatsapp_sessions: 2 },
    });
  });

  it('acha o plano atual pelo slug da API', () => {
    expect(saverPlanBySlug('SAVER_PRO')?.tier).toBe('pro');
    expect(saverPlanBySlug('COPYSYNC_PRO')).toBeUndefined();
    expect(saverPlanBySlug(null)).toBeUndefined();
  });

  it('economia do anual sai do catálogo: por mês sobre o mensal e percentual arredondado para baixo', () => {
    expect(SAVER_PLAN_CATALOG.map((p) => saverAnnualSavings(p))).toEqual([
      { perMonth: 6, percent: 20 },
      { perMonth: 7, percent: 17 },
      { perMonth: 10, percent: 20 },
    ]);
    expect(saverMaxAnnualDiscountPercent()).toBe(20);
    for (const p of SAVER_PLAN_CATALOG) {
      const { perMonth, percent } = saverAnnualSavings(p);
      expect(perMonth).toBeCloseTo(p.price - p.priceAnnualMonthly, 2);
      expect(percent / 100).toBeLessThanOrEqual(perMonth / p.price);
      // À vista sai ainda mais barato que as 12 parcelas: o selo nunca promete mais do que o pior caso.
      expect(p.priceAnnualCash).toBeLessThan(saverAnnualTotal(p));
    }
  });

  it('plano sem desconto (ou mais caro) no anual não vira economia negativa no selo', () => {
    const base = SAVER_PLAN_CATALOG[0]!;
    expect(saverAnnualSavings({ ...base, priceAnnualMonthly: base.price })).toEqual({ perMonth: 0, percent: 0 });
    expect(saverAnnualSavings({ ...base, priceAnnualMonthly: base.price + 5 })).toEqual({ perMonth: 0, percent: 0 });
    expect(saverMaxAnnualDiscountPercent([{ ...base, priceAnnualMonthly: base.price }])).toBe(0);
    expect(saverMaxAnnualDiscountPercent([])).toBe(0);
  });

  it('limite em destaque: milhar exato vira "mil", o resto segue em pt-BR', () => {
    expect(t.headline.groupsValue(10)).toBe('10');
    expect(t.headline.contactsValue(10_000)).toBe('10 mil');
    expect(t.headline.contactsValue(50_000)).toBe('50 mil');
    expect(t.headline.contactsValue(12_500)).toBe((12_500).toLocaleString('pt-BR'));
  });

  it('texto não promete nome nem número de todo membro e diz o limite do número oculto', () => {
    const all = JSON.stringify([t, SAVER_PLAN_CATALOG]).toLowerCase();
    expect(all).not.toMatch(/todos os (números|nomes|contatos)|todo membro|100%|copysync|waio|instância/);
    expect(t.hiddenNumber.body.toLowerCase()).toContain('escondem o número');
    expect(t.faq.items[1].answer).toMatch(/^Nem sempre/);
  });

  it('não promete proteção do número: "garantia" só existe como devolução, nos textos comuns das vitrines', () => {
    const all = JSON.stringify([t, SAVER_PLAN_CATALOG]).toLowerCase();
    expect(all).not.toMatch(/garant|sem bloqueio|anti-?ban|banid|proteg|proteç|sem risco|seguro para/);
    expect(t.faq.items[3].answer).toContain('qualquer restrição é decisão do WhatsApp');
    expect(`${shared.guarantee.title}. ${shared.guarantee.body}`).toBe(shared.guarantee.aria);
  });

  it('não promete celular desligado: só o computador, e diz que a conta do celular segue ativa', () => {
    const all = JSON.stringify(t).toLowerCase();
    expect(all).not.toMatch(/celular desligado|sem (o )?celular|celular e o computador desligad/);
    expect(t.hero.cloud).toContain('computador desligado');
    expect(t.hero.cloudDetail).toMatch(/celular só precisa seguir com a conta de whatsapp ativa/i);
    expect(t.faq.items[0].answer).toMatch(/celular precisa continuar com a conta de whatsapp ativa/i);
  });

  it('diz o que o cliente recebe e de quem é a responsabilidade pelo uso da lista', () => {
    expect(t.notice.delivery).toContain('não fica aberta para navegar no painel');
    expect(t.notice.responsibility).toContain('LGPD');
    expect(t.notice.responsibility).toContain('não envia mensagens');
  });
});

describe('saverCheckoutPath', () => {
  it('monta o slug do link de redirecionamento por plano e período', () => {
    expect(saverCheckoutPath('lite', 'monthly')).toBe('/redirect/saver-lite-mensal');
    expect(saverCheckoutPath('max', 'annual')).toBe('/redirect/saver-max-anual');
  });
});
