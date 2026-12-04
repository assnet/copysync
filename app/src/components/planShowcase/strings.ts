/**
 * Textos comuns às vitrines de planos (Afiliados, Aquecedor…): garantia, período de cobrança, rótulos
 * de preço e faixa de confiança. A promessa de garantia vive só aqui: toda vitrine mostra a mesma.
 * Sem nome de marca nem de produto (white label).
 */
export const planShowcaseStrings = {
  period: {
    groupLabel: 'Período de cobrança',
    monthly: 'Mensal',
    annual: 'Anual',
    discount: (percent: number) => `−${percent}%`,
    discountUpTo: (percent: number) => `até −${percent}%`,
  },

  guarantee: {
    ribbon: 'Garantia',
    days: '7',
    daysLabel: 'dias',
    aria: '7 dias de garantia. Não gostou? Devolvemos 100% do valor pago, sem perguntas.',
    /** Título e corpo do cartão de garantia: a mesma promessa do `aria`, em duas partes. */
    title: '7 dias de garantia',
    body: 'Não gostou? Devolvemos 100% do valor pago, sem perguntas.',
  },

  card: {
    recommended: 'Mais escolhido',
    perMonth: '/mês',
    billedMonthly: 'cobrado mensalmente',
    billedAnnually: 'cobrado anualmente',
    savingsPerMonth: (value: string) => `economize ${value}/mês`,
    savingsPerYear: (value: string) => `economize ${value}/ano`,
    cta: (planName: string) => `Assinar ${planName}`,
    /** Nome acessível do botão: avisa que o pagamento abre em nova aba. */
    ctaNewTab: (planName: string) => `Assinar ${planName} (abre o pagamento em nova aba)`,
    ctaHint: 'Sem fidelidade. Cancele quando quiser.',
    fit: 'Ideal para',
  },

  steps: {
    stepLabel: (n: number) => `Passo ${n}`,
  },

  faq: {
    title: 'Perguntas frequentes',
  },

  notice: {
    title: 'Antes de assinar',
  },

  trust: {
    securePayment: 'Pagamento seguro e criptografado',
    cancelAnytime: 'Cancele quando quiser',
    humanSupport: 'Suporte humano de verdade',
    guarantee: '7 dias de garantia, 100% de volta',
    upgradeAnytime: 'Faça upgrade a qualquer momento',
  },
};
