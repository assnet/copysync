import { formatPrice } from '@/features/plans/strings';

/** Textos da vitrine do Aquecedor (pt-BR, sem marca). Nunca prometer proteção contra bloqueio. */
export const warmerPlansStrings = {
  page: {
    title: 'Planos do Aquecedor de Chip',
    subtitle: 'Seus números conversam com os de outros assinantes, aos poucos e em ritmo humano, para criar histórico de uso no WhatsApp.',
    carouselLabel: 'Planos do Aquecedor de Chip',
  },
  period: {
    label: 'Período de cobrança',
    monthly: 'Mensal',
    annual: 'Anual',
    annualHint: 'No anual você paga menos por mês, em uma cobrança única por ano.',
  },
  card: {
    recommended: 'Recomendado',
    current: 'Seu plano',
    perMonth: '/mês',
    annualBilled: (total: number) => `Cobrado anualmente: ${formatPrice(total)} por ano`,
    monthlyBilled: 'Cobrado todo mês',
    fit: (fit: string) => `Ideal para ${fit}`,
    cta: (planName: string) => `Assinar ${planName}`,
    ctaTooltip: 'Abre o pagamento seguro em uma nova aba. O plano é liberado na sua conta assim que o pagamento for aprovado.',
    soon: 'Em breve',
    soonTooltip: 'As assinaturas deste produto ainda não abriram.',
    currentCta: 'Plano ativo',
    operatorHint: 'Só o administrador da conta pode trocar o plano.',
  },
  features: {
    numbers: (n: number) => (n === 1 ? '1 número aquecendo' : `Até ${n} números aquecendo ao mesmo tempo`),
    ramp: 'Volume de mensagens que cresce dia a dia',
    rampHint: 'O número começa com poucas conversas e avança por fases, sem você configurar nada.',
    autoPause: 'Pausa automática com sinal de restrição',
    autoPauseHint: 'Se o número mostrar sinais de restrição, o envio para e você decide quando retomar.',
    email: 'Aviso por e-mail se o número pausar ou cair',
    dedicated: 'Não ocupa as suas outras sessões',
    dedicatedHint: 'O número conectado só para aquecer usa a vaga deste plano, não o limite de sessões do painel.',
  },
  extra: {
    title: 'Precisa de mais números?',
    body: (price: number) => `Some números extras a qualquer plano por ${formatPrice(price)}/mês cada um. A contratação é feita pelo suporte.`,
    cta: 'Falar com o suporte',
    ctaTooltip: 'Abre a conversa com o suporte em uma nova aba.',
  },
  notice: {
    title: 'Antes de assinar',
    body: 'O aquecimento cria histórico de uso, mas não impede bloqueios: essa decisão é sempre do WhatsApp. Nas conversas, o seu número fica visível para os outros assinantes que participam.',
  },
  footnote: 'Preços em reais. Funciona só com números de WhatsApp.',
};
