import { formatPrice } from '@/features/plans/strings';

/**
 * Textos da vitrine do Aquecedor (pt-BR, sem marca). Nunca prometer proteção contra bloqueio. A promessa de
 * devolução em 7 dias é a mesma de todas as vitrines e vem de `components/planShowcase/strings.ts`.
 */
export const warmerPlansStrings = {
  page: {
    title: 'Planos do Aquecedor de Chip',
    subtitle: 'Seus números conversam com os de outros assinantes, aos poucos e em ritmo humano, para criar histórico de uso no WhatsApp.',
    carouselLabel: 'Planos do Aquecedor de Chip',
  },

  hero: {
    eyebrow: 'Aquecedor de Chip',
    title: 'Aquece sozinho, mesmo com o computador desligado',
    lead: 'O número fica conectado nos nossos servidores.',
    leadDetail: 'Sem aba nem WhatsApp Web abertos. O celular só precisa seguir com a conta ativa.',
    /** Nome da lista do desenho "computador → nuvem → número". */
    cloudLabel: 'Como o número segue aquecendo',
    cloud: ['Computador desligado', 'Conectado na nuvem 24 h', 'Número aquecendo'] as const,
  },

  card: {
    current: 'Seu plano',
    /** No anual: as duas formas de pagar o ano, sempre visíveis. */
    annualOptions: (installment: number, cash: number) => `12x de ${formatPrice(installment)} no cartão ou ${formatPrice(cash)} à vista`,
    /** No mensal: quanto sai o mês no anual. */
    annualTeaser: (installment: number) => `No anual sai por ${formatPrice(installment)}/mês`,
    /** Rótulo ao lado do número em destaque. */
    numbers: (n: number) => (n === 1 ? 'número aquecendo' : 'números aquecendo ao mesmo tempo'),
    numbersValue: (n: number) => n.toLocaleString('pt-BR'),
    numbersAria: (n: number) =>
      n === 0 ? 'Nenhum número aquecendo' : n === 1 ? '1 número aquecendo' : `Até ${n.toLocaleString('pt-BR')} números aquecendo ao mesmo tempo`,
    fit: (fit: string) => `Ideal para ${fit}`,
    ctaTooltip: 'Abre o pagamento seguro em uma nova aba. O plano é liberado na sua conta assim que o pagamento for aprovado.',
    currentCta: 'Plano ativo',
    operatorHint: 'Só o administrador da conta pode trocar o plano.',
  },

  features: {
    cloud: 'Conectado na nuvem, com o computador desligado',
    cloudHint: 'A conexão fica nos nossos servidores. O celular precisa continuar com a conta de WhatsApp ativa.',
    ramp: 'Volume de mensagens que cresce dia a dia',
    rampHint: 'O número começa com poucas conversas e avança por fases, sem você configurar nada.',
    autoPause: 'Pausa automática com sinal de restrição',
    autoPauseHint: 'Se o número mostrar sinais de restrição, o envio para e você decide quando retomar.',
    email: 'Aviso por e-mail se o número pausar ou cair',
    dedicated: 'Não ocupa as suas outras sessões',
    dedicatedHint: 'O número conectado só para aquecer usa a vaga deste plano, não o limite de sessões do painel.',
  },

  notice: {
    title: 'Antes de assinar',
    body: 'O aquecimento cria histórico de uso, mas não impede bloqueios: essa decisão é sempre do WhatsApp.',
    visibility: 'Nas conversas, o seu número fica visível para os outros assinantes que participam.',
  },

  highlights: {
    title: 'O que o aquecedor faz enquanto você trabalha',
    items: {
      rhythm: { title: 'Ritmo de gente', body: 'Marca como lido, mostra “digitando” e faz pausas entre uma conversa e outra.' },
      ramp: { title: 'Volume que cresce por fases', body: 'Começa com poucas conversas e sobe dia a dia, sem você configurar nada.' },
      autoPause: { title: 'Pausa automática', body: 'Com sinal de possível restrição, o envio do número para e você decide quando retomar.' },
      email: { title: 'Aviso por e-mail', body: 'Você fica sabendo quando um número pausa ou desconecta.' },
      dedicated: { title: 'Sessões livres', body: 'O número conectado só para aquecer não ocupa as sessões dos seus outros produtos.' },
      control: { title: 'Você no controle', body: 'Pause um número ou cancele a assinatura quando quiser.' },
    },
  },

  steps: {
    title: 'Como funciona',
    items: [
      { title: 'Conecte o número', body: 'Leia o QR code ou digite o código no celular, uma única vez. Vale um número só para aquecer ou uma sessão que você já usa.' },
      { title: 'Ligue o aquecimento', body: 'O número começa a conversar com os de outros assinantes, aos poucos.' },
      { title: 'Acompanhe as fases', body: 'A tela de Números mostra o dia e a fase de cada um. Pode desligar o computador.' },
    ] as const,
    stepLabel: (n: number) => `Passo ${n}`,
  },

  extra: {
    title: 'Precisa de mais números?',
    body: (price: number) => `Some números extras a qualquer plano por ${formatPrice(price)}/mês cada um. A contratação é feita pelo suporte.`,
    cta: 'Falar com o suporte',
    ctaTooltip: 'Abre a conversa com o suporte em uma nova aba.',
  },

  faq: {
    title: 'Perguntas frequentes',
    items: [
      {
        id: 'computer',
        question: 'Preciso deixar o computador ligado?',
        answer: 'Não. O número fica conectado nos nossos servidores: pode desligar o computador e fechar o navegador. O celular precisa continuar com a conta de WhatsApp ativa e entrar na internet de tempos em tempos, como o WhatsApp pede para qualquer aparelho conectado.',
      },
      {
        id: 'ownNumber',
        question: 'Posso aquecer o número que já uso?',
        answer: 'Pode. Você conecta um número só para aquecer ou liga o aquecimento em uma sessão de WhatsApp que já está no painel. Nesse caso, as conversas do aquecimento aparecem no WhatsApp do seu celular.',
      },
      {
        id: 'duration',
        question: 'Quanto tempo leva?',
        answer: 'O volume sobe por fases durante cerca de 30 dias e depois o número segue em manutenção enquanto o aquecimento estiver ligado. Dia com o número desconectado não conta.',
      },
      {
        id: 'cancel',
        question: 'Posso cancelar?',
        answer: 'Sim, quando quiser e sem fidelidade. Nos primeiros 7 dias, se não gostar, devolvemos o valor pago. Você também pode pausar um número a qualquer momento.',
      },
      {
        id: 'restriction',
        question: 'O que acontece se o número tiver uma restrição?',
        answer: 'Ao notar sinal de possível restrição, o aquecimento desse número para sozinho e você recebe um e-mail. Só você decide quando retomar. O aquecimento não desfaz restrições: essa decisão é sempre do WhatsApp.',
      },
    ] as const,
  },

  footnote: 'Preços em reais. Funciona só com números de WhatsApp.',
};
