import { describe, expect, it } from 'vitest';
import { planShowcaseStrings as shared } from '@/components/planShowcase/strings';
import { withSaverPlanLimits } from './catalog';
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

describe('limites gravados por cima do catálogo (withSaverPlanLimits)', () => {
  const live = (over: object = {}) => ({ planSlug: 'SAVER_PRO', groups: 70, contacts: 80_000, groupScansPerDay: 120, autoRefreshEnabled: false, whatsappSessions: 3, ...over });

  it('sem leitura (carregando ou falha) devolve o próprio catálogo', () => {
    expect(withSaverPlanLimits(null)).toBe(SAVER_PLAN_CATALOG);
    expect(withSaverPlanLimits(undefined)).toBe(SAVER_PLAN_CATALOG);
    expect(withSaverPlanLimits({} as never)).toBe(SAVER_PLAN_CATALOG);
  });

  it('troca só os limites do plano lido; nome, preço e textos seguem do catálogo, e os outros planos não mudam', () => {
    const [lite, pro, max] = withSaverPlanLimits([live()]);
    expect(pro!.limits).toEqual({ groups: 70, contacts: 80_000, groupScansPerDay: 120, whatsappSessions: 3, autoRefresh: false });
    const { limits: _l, ...rest } = pro!;
    const { limits: _c, ...catalogRest } = SAVER_PLAN_CATALOG[1]!;
    expect(rest).toEqual(catalogRest);
    expect([lite, max]).toEqual([SAVER_PLAN_CATALOG[0], SAVER_PLAN_CATALOG[2]]);
  });

  it('ilimitado (null) e zero são limites válidos; números de WhatsApp sem valor ficam com o do catálogo', () => {
    const [, pro] = withSaverPlanLimits([live({ groups: null, contacts: 0, groupScansPerDay: 0, whatsappSessions: null })]);
    expect(pro!.limits).toEqual({ groups: null, contacts: 0, groupScansPerDay: 0, whatsappSessions: 1, autoRefresh: false });
  });

  it('leitura fora do contrato não entra: o plano fica com o catálogo', () => {
    for (const bad of [{ groups: -1 }, { contacts: '10' }, { groupScansPerDay: 1.5 }, { autoRefreshEnabled: undefined }, { groups: undefined }]) {
      expect(withSaverPlanLimits([live(bad)] as never)[1], JSON.stringify(bad)).toBe(SAVER_PLAN_CATALOG[1]);
    }
    expect(withSaverPlanLimits([null, live({ planSlug: 'OUTRO' })] as never)).toEqual(SAVER_PLAN_CATALOG);
  });

  it('MAX que deixou de ser ilimitado não diz mais "não quer pensar em limite"', () => {
    const limited = withSaverPlanLimits([live({ planSlug: 'SAVER_MAX', groups: 900, contacts: null })])[2]!;
    expect(limited.fit).toBe(SAVER_PLAN_CATALOG[2]!.fitWhenLimited);
    expect(limited.fit).not.toMatch(/limite/);
    const unlimited = withSaverPlanLimits([live({ planSlug: 'SAVER_MAX', groups: null, contacts: null })])[2]!;
    expect(unlimited.fit).toBe(SAVER_PLAN_CATALOG[2]!.fit);
  });
});

describe('textos dos limites para qualquer valor', () => {
  it('singular, plural, zero, milhar e ilimitado', () => {
    expect([null, 0, 1, 2, 1500].map(t.limits.groups)).toEqual([
      'Grupos salvos ilimitados', 'Nenhum grupo salvo', 'Até 1 grupo salvo', 'Até 2 grupos salvos', 'Até 1.500 grupos salvos',
    ]);
    expect([null, 0, 1, 80_000].map(t.limits.contacts)).toEqual([
      'Contatos guardados ilimitados', 'Nenhum contato guardado', 'Até 1 contato guardado', 'Até 80.000 contatos guardados',
    ]);
    expect([null, 0, 1, 120].map(t.limits.scans)).toEqual([
      'Leituras de grupo sem limite por dia', 'Nenhuma leitura de grupo por dia', '1 leitura de grupo por dia', '120 leituras de grupo por dia',
    ]);
    expect([0, 1, 3].map(t.limits.sessions)).toEqual(['Nenhum número de WhatsApp', '1 número de WhatsApp', '3 números de WhatsApp']);
  });

  it('destaque do cartão: rótulo concorda com o número e milhão não vira "1.000 mil"', () => {
    expect([0, 1, 2, null].map(t.headline.groupsLabel)).toEqual(['grupos salvos', 'grupo salvo', 'grupos salvos', 'grupos salvos']);
    expect([0, 1, 80_000, null].map(t.headline.contactsLabel)).toEqual(['contatos guardados', 'contato guardado', 'contatos guardados', 'contatos guardados']);
    expect([0, 1, 999, 1000, 80_000, 1_000_000, 1_500_000, 10_000_000, 1_250_000].map(t.headline.contactsValue)).toEqual([
      '0', '1', '999', '1 mil', '80 mil', '1 milhão', '1,5 milhão', '10 milhões', '1.250 mil',
    ]);
  });
});

describe('saverCheckoutPath', () => {
  it('monta o slug do link de redirecionamento por plano e período', () => {
    expect(saverCheckoutPath('lite', 'monthly')).toBe('/redirect/saver-lite-mensal');
    expect(saverCheckoutPath('max', 'annual')).toBe('/redirect/saver-max-anual');
  });
});
