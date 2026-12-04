import { formatInteger, formatPercent, plural } from '../numberFormat';
import type { WarmerMapWindow } from '../types';

const pairs = (n: number) => plural(n, 'par', 'pares');

/** O período escolhido, no meio da frase. */
const inWindow: Record<WarmerMapWindow, string> = {
  '24h': 'nas últimas 24 horas',
  '7d': 'nos últimos 7 dias',
  '30d': 'nos últimos 30 dias',
};

/** Textos da aba Mapa. */
export const warmerMapStrings = {
  toolbar: {
    aria: 'Opções do mapa',
    window: 'Período',
    windows: { '24h': '24 h', '7d': '7 dias', '30d': '30 dias' } satisfies Record<WarmerMapWindow, string>,
    windowAria: { '24h': 'Últimas 24 horas', '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias' } satisfies Record<WarmerMapWindow, string>,
    view: 'Forma de ver',
    wheel: 'Roda',
    list: 'Lista',
    matrix: 'Matriz',
    wheelHelp: 'Quem conversa com quem, em um desenho.',
    listHelp: 'Cada número e com quem ele conversou.',
    matrixHelp: 'Quantas mensagens cada um enviou para cada um.',
    search: 'Destacar um número',
    searchPlaceholder: 'Conta, sessão ou telefone',
    searchNone: 'Nenhum número encontrado',
    searchLoading: 'Procurando',
    updatedAt: (time: string) => `Atualizado às ${time}`,
    refresh: 'Atualizar agora (o mapa já atualiza sozinho a cada 30 segundos)',
  },
  summary: {
    noPairs: 'Só há um número no aquecimento. Para conversar, ele precisa de pelo menos mais um.',
    lead: (numbers: number) => plural(numbers, 'número', 'números'),
    talked: (talked: number, possible: number, percent: number) =>
      `${formatInteger(talked)} de ${pairs(possible)} já ${talked === 1 ? 'conversou' : 'conversaram'} (${formatPercent(percent)})`,
    missing: (n: number) => (n === 1 ? 'Falta 1.' : `Faltam ${formatInteger(n)}.`),
    allDone: 'Todos já conversaram com todos.',
    barAria: 'Pares que já conversaram',
    totals: (window: WarmerMapWindow, sent: number, delivered: number) =>
      `${plural(sent, 'mensagem enviada', 'mensagens enviadas')} ${inWindow[window]}, ${plural(delivered, 'entregue', 'entregues')}.`,
    quiet: (window: WarmerMapWindow) => `Nenhuma mensagem ${inWindow[window]}. As linhas aparecem quando a primeira conversa acontecer.`,
    checkEngine: 'Ver estado do motor',
  },
  hidden: (shown: number, hidden: number) =>
    `O desenho mostra os ${formatInteger(shown)} números mais ativos. ${hidden === 1 ? '1 ficou' : `${formatInteger(hidden)} ficaram`} de fora: use "Destacar um número" para achar qualquer um. O resumo acima conta todos.`,
  remoteFocus: 'O mapa mostra só este número e quem conversou com ele.',
  showAll: 'Ver todos',
  stale: 'A última atualização falhou. O mapa pode estar atrasado.',
  empty: {
    title: 'Nenhum número no aquecimento ainda',
    text: 'O mapa se forma sozinho: libere o plano do Aquecedor para uma conta e peça ao cliente para ligar pelo menos dois números na tela dele.',
    action: 'Ver números e contas',
  },
  wheel: {
    aria: 'Roda de trocas. Use as setas para passar de um número a outro e Enter para fixar.',
    nodeAria: (name: string, tenant: string, state: string, sent: number, received: number, talked: number, others: number) =>
      `${name}, conta ${tenant}. ${state}. Enviou ${formatInteger(sent)}, recebeu ${formatInteger(received)}. Conversou com ${formatInteger(talked)} de ${formatInteger(others)}.`,
  },
  legend: {
    aria: 'Como ler o mapa',
    read: 'Cada ponto é um número. Cada linha liga dois que conversaram: a metade perto de um ponto é o que ele enviou, e quanto mais grossa, mais mensagens.',
    readMatrix: 'Leia na linha: quem está à esquerda enviou para quem está no topo. Quanto mais forte a cor, mais mensagens. Quadrado vazio: ainda não enviou.',
    sent: 'Enviou',
    received: 'Recebeu',
    activeHint: 'com um número destacado',
    nothing: 'Nada enviado',
    volume: 'Mensagens',
    size: 'Ponto maior, fase mais avançada',
    states: 'Estado',
  },
  card: {
    aria: 'Número destacado',
    sent: 'Enviou',
    received: 'Recebeu',
    failed: 'Falhas',
    talked: (talked: number, others: number) => `Conversou com ${formatInteger(talked)} de ${formatInteger(others)}`,
    partners: 'Com quem mais troca',
    missing: 'Ainda não conversou com',
    more: (n: number) => `E mais ${formatInteger(n)}`,
    partnerAria: (sent: number, received: number) => `enviou ${formatInteger(sent)}, recebeu ${formatInteger(received)}`,
    none: 'Nenhuma conversa neste período.',
    worker: 'Servidor',
    noWorker: 'Nenhum agora',
    restriction: (signal: string, when: string) => `${signal}, desde ${when}`,
    open: 'Abrir número',
    exchanges: 'Ver conversas',
    close: 'Tirar destaque',
  },
  highlights: {
    title: 'O que olhar primeiro',
    hint: 'Passe o cursor ou toque em um ponto para ver só as conversas dele.',
    hintMatrix: 'Passe o cursor ou toque em um quadrado para ver os números do par.',
    hintList: 'Toque em um número para ver com quem ele conversou.',
    missing: (n: number) => (n === 1 ? 'Falta conversar (1 par)' : `Faltam conversar (${formatInteger(n)} pares)`),
    missingMore: (n: number) => `e mais ${pairs(n)}. Veja todos na matriz.`,
    oneSided: (name: string) => `Só ${name} enviou`,
    waitingFor: (name: string, state: string) => `${name}: ${state.toLowerCase()}`,
    ready: 'Os dois estão prontos',
    unbalanced: 'Um lado fala muito mais',
    unbalancedText: (name: string, sent: number, received: number) => `${name} enviou ${formatInteger(sent)} e recebeu ${formatInteger(received)}`,
    allGood: 'Tudo em ordem: todos já conversaram com todos e nenhum par está desequilibrado.',
    partial: 'A lista de pares que faltam só aparece com todos os números no desenho.',
    pairAria: (a: string, b: string) => `Destacar ${a} e ${b}`,
  },
  matrix: {
    caption: 'Mensagens enviadas de cada número para cada número',
    corner: 'Quem envia',
    cornerTo: 'para quem',
    total: 'Total',
    totalReceived: 'Total para ele',
    self: 'o próprio número',
    idle: 'Passe o cursor ou toque em um quadrado para ver o par.',
    readout: (sent: number, back: number) => `${formatInteger(sent)} de ida, ${formatInteger(back)} de volta`,
    missing: 'ainda não conversaram',
  },
  list: {
    aria: 'Números e com quem conversaram',
  },
} as const;
