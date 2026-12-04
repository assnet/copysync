import { formatPrice } from '@/features/plans/strings';

/** 10.000 → "10 mil"; 1.500.000 → "1,5 milhão"; abaixo de mil ou fora de milhar exato, o número em pt-BR. */
function compact(n: number): string {
  if (n >= 1_000_000 && n % 100_000 === 0) return `${(n / 1_000_000).toLocaleString('pt-BR')} ${n < 2_000_000 ? 'milhão' : 'milhões'}`;
  return n >= 1000 && n % 1000 === 0 ? `${(n / 1000).toLocaleString('pt-BR')} mil` : n.toLocaleString('pt-BR');
}

const count = (n: number) => n.toLocaleString('pt-BR');

/**
 * Textos da vitrine do Saver (pt-BR, sem marca). Não promete nome nem número de cada membro, não promete
 * proteção do número nem celular desligado. A promessa de devolução em 7 dias é a mesma de todas as vitrines
 * e vem de `components/planShowcase/strings.ts`.
 */
export const saverPlansStrings = {
  page: {
    title: 'Planos do Saver',
    subtitle: 'Guarde os contatos dos seus grupos de WhatsApp e baixe a lista em planilha ou na agenda do celular.',
    carouselLabel: 'Planos do Saver',
  },

  hero: {
    eyebrow: 'Saver',
    title: 'Os contatos dos seus grupos, em planilha ou na agenda',
    lead: 'O Saver lê os membros dos seus grupos de WhatsApp e entrega a lista em CSV ou vCard.',
    leadDetail: 'Sem copiar número por número.',
    /** Nome da lista do desenho "grupos → contatos salvos → arquivo". */
    flowLabel: 'Do grupo ao arquivo',
    flow: ['Seus grupos', 'Contatos salvos', 'CSV ou vCard'] as const,
    cloud: 'Roda na nuvem, com o computador desligado',
    cloudDetail: 'O celular só precisa seguir com a conta de WhatsApp ativa.',
  },

  card: {
    current: 'Seu plano',
    /** No anual: as duas formas de pagar o ano, sempre visíveis. */
    annualOptions: (installment: number, cash: number) => `12x de ${formatPrice(installment)} no cartão ou ${formatPrice(cash)} à vista`,
    /** No mensal: quanto sai o mês no anual. */
    annualTeaser: (installment: number) => `No anual sai por ${formatPrice(installment)}/mês`,
    fit: (fit: string) => `Ideal para ${fit}`,
    ctaTooltip: 'Abre o pagamento seguro em uma nova aba. O plano é liberado na sua conta assim que o pagamento for aprovado.',
    currentCta: 'Plano ativo',
    operatorHint: 'Só o administrador da conta pode trocar o plano.',
  },

  /** Limite principal, em destaque no cartão. */
  headline: {
    groupsValue: (n: number) => compact(n),
    /** `null` = ilimitado (o valor ao lado é `unlimited`). */
    groupsLabel: (n: number | null) => (n === 1 ? 'grupo salvo' : 'grupos salvos'),
    contactsValue: (n: number) => compact(n),
    contactsLabel: (n: number | null) => (n === 1 ? 'contato guardado' : 'contatos guardados'),
    unlimited: 'Ilimitado',
    unlimitedLabel: 'grupos salvos e contatos guardados',
  },

  limits: {
    groups: (n: number | null) =>
      n === null ? 'Grupos salvos ilimitados' : n === 0 ? 'Nenhum grupo salvo' : n === 1 ? 'Até 1 grupo salvo' : `Até ${count(n)} grupos salvos`,
    contacts: (n: number | null) =>
      n === null ? 'Contatos guardados ilimitados' : n === 0 ? 'Nenhum contato guardado' : n === 1 ? 'Até 1 contato guardado' : `Até ${count(n)} contatos guardados`,
    scans: (n: number | null) =>
      n === null ? 'Leituras de grupo sem limite por dia' : n === 0 ? 'Nenhuma leitura de grupo por dia' : n === 1 ? '1 leitura de grupo por dia' : `${count(n)} leituras de grupo por dia`,
    scansHint: 'Cada leitura busca os participantes de um grupo. O ritmo é calmo de propósito, para não forçar o seu número.',
    sessions: (n: number) => (n === 0 ? 'Nenhum número de WhatsApp' : n === 1 ? '1 número de WhatsApp' : `${count(n)} números de WhatsApp`),
    autoRefresh: 'Atualização diária dos grupos salvos',
    autoRefreshHint: 'Os grupos salvos são lidos de novo, uma vez por dia, para trazer quem entrou.',
    noAutoRefresh: 'Atualização quando você pedir',
    exportFormats: 'Exporta em planilha (CSV) e contatos de celular (vCard)',
    cloud: 'Leitura na nuvem, com o computador desligado',
    cloudHint: 'A leitura roda nos nossos servidores. O celular precisa continuar com a conta de WhatsApp ativa.',
  },

  hiddenNumber: {
    body: 'Alguns participantes escondem o número no WhatsApp. Eles entram na planilha com um identificador e ficam fora do arquivo de contatos do celular. O nome só vem quando o próprio participante o mostra no grupo.',
  },

  notice: {
    delivery: 'Você recebe o arquivo e as contagens de cada grupo. A lista de contatos não fica aberta para navegar no painel.',
    responsibility: 'A lista traz dados de pessoas. O uso é de sua responsabilidade e deve seguir a LGPD. O Saver não envia mensagens para esses contatos.',
  },

  highlights: {
    title: 'O que o Saver faz por você',
    items: {
      cloud: { title: 'Leitura na nuvem', body: 'Peça a leitura e feche o navegador. A fila segue nos nossos servidores.' },
      pace: { title: 'Ritmo calmo', body: 'Um grupo de cada vez, com pausa entre as leituras, para não forçar o seu número.' },
      distinct: { title: 'Contato sem repetição', body: 'Quem está em vários grupos conta uma vez só no limite do plano.' },
      formats: { title: 'Planilha ou agenda', body: 'O CSV abre no Excel e no Google Planilhas. O vCard importa direto na agenda do celular.' },
      options: { title: 'Arquivo do seu jeito', body: 'Coloque um prefixo no nome dos contatos e deixe os administradores de fora, se quiser.' },
      access: { title: 'Você decide quem exporta', body: 'Operadores leem os grupos, mas só baixam a lista com a liberação do administrador.' },
    },
  },

  steps: {
    title: 'Como funciona',
    items: [
      { title: 'Conecte o número', body: 'Leia o QR code ou digite o código no celular, uma única vez.' },
      { title: 'Marque os grupos', body: 'Escolha até 50 grupos por pedido. A leitura entra na fila e roda na nuvem.' },
      { title: 'Baixe a lista', body: 'Exporte em CSV ou vCard, de um grupo ou de todos de uma vez.' },
    ] as const,
  },

  faq: {
    items: [
      {
        id: 'computer',
        question: 'Preciso deixar o computador ligado?',
        answer: 'Não. A leitura roda nos nossos servidores: pode desligar o computador e fechar o navegador. O celular precisa continuar com a conta de WhatsApp ativa e entrar na internet de tempos em tempos, como o WhatsApp pede para qualquer aparelho conectado.',
      },
      {
        id: 'hidden',
        question: 'A lista vem com o número de cada participante?',
        answer: 'Nem sempre. Quem esconde o número no WhatsApp entra na planilha só com um identificador. Em grupos de comunidade, o WhatsApp mostra os números apenas para administradores: se o seu número for administrador do grupo, leia com ele para receber a lista completa.',
      },
      {
        id: 'file',
        question: 'O que vem no arquivo?',
        answer: 'O CSV traz nome, telefone, identificador e a data da leitura, com a opção de uma coluna com o grupo. O vCard traz nome e telefone, prontos para a agenda, e deixa de fora quem não tem número visível.',
      },
      {
        id: 'risk',
        question: 'A leitura coloca o meu número em risco?',
        answer: 'O Saver lê um grupo de cada vez, com pausa entre eles e um teto de leituras por dia. Ele não consulta participante por participante nem envia mensagens. Se o WhatsApp pedir para ir mais devagar, a leitura pausa por 15 minutos. Ainda assim, qualquer restrição é decisão do WhatsApp.',
      },
      {
        id: 'cancel',
        question: 'Posso cancelar?',
        answer: 'Sim, quando quiser e sem fidelidade. Nos primeiros 7 dias, se não gostar, devolvemos o valor pago. Os arquivos que você já baixou continuam com você.',
      },
    ] as const,
  },

  footnote: 'Preços em reais. Funciona só com grupos de WhatsApp.',
};
