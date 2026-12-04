import { n } from './area';

/** Rótulo e explicação por campo; a chave é o caminho que a API usa em `meta.field`. */
const fields = {
  extractionPaused: { label: 'Pausar extrações da plataforma', help: '' },
  scanGapSeconds: {
    label: 'Intervalo entre leituras',
    help: 'Espera sorteada entre a leitura de um grupo e a do próximo, na mesma sessão. Intervalo maior protege o número e deixa a extração mais lenta.',
  },
  pauseMinutes: {
    label: 'Pausa da sessão por limite',
    help: 'Quanto a sessão descansa quando o WhatsApp limita as leituras ou fica indisponível.',
  },
  maxAttempts: { label: 'Tentativas por grupo', help: 'Depois disso a leitura do grupo é dada como falha.' },
  backoffBaseSeconds: {
    label: 'Espera antes de tentar de novo',
    help: 'Dobra a cada tentativa: com 30 s, espera 30 s, depois 1 min, depois 2 min.',
  },
  itemMaxAgeHours: { label: 'Desistir de pedido parado há', help: 'Leitura adiada por mais tempo que isso vira falha, em vez de ficar na fila para sempre.' },
  contactsAlertThreshold: {
    label: 'Aviso de conta com muitos contatos',
    help: 'Ao passar desse total de contatos, a conta é registrada no log para acompanhamento. Não bloqueia nada.',
  },
} as const;

export const saverSettingsStrings = {
  loading: 'Carregando configurações',
  fields,
  pause: {
    on: 'Pausado',
    off: 'Funcionando',
    onHelp: 'Nenhuma leitura nova começa, em nenhuma conta. Os pedidos ficam guardados na fila.',
    offHelp: 'Os pedidos das contas são lidos assim que chegam.',
    willPause: 'Ao salvar, nenhuma conta consegue extrair até alguém desligar a pausa. Os pedidos ficam na fila e os clientes veem a extração parada.',
    willResume: 'Ao salvar, as extrações voltam e os pedidos guardados na fila começam a ser lidos.',
  },
  engine: { title: 'Ritmo e proteção', subtitle: 'Como a fila lê os grupos e o que faz quando o WhatsApp limita.' },
  units: { seconds: 's', minutes: 'min', hours: 'h', count: '', contacts: 'contatos' },
  rangeValue: (from: string, to: string) => `${from} a ${to}`,
  equals: (text: string) => `Equivale a ${text}.`,
  attempts: (count: number) => (count === 1 ? '1 tentativa' : `${n(count)} tentativas`),
  contacts: (count: number) => `${n(count)} contatos`,
  audience: {
    title: 'Quem vê o Saver e os limites de cada plano',
    text: 'Isso não se decide aqui. Em "Recursos por plano", a opção "Só super admin" esconde o Saver de quem não tem o plano: conta com o plano ativo continua vendo e usando. Os limites de grupos, contatos e leituras de cada plano ficam na mesma tela.',
    link: 'Abrir Recursos por plano',
  },
  errors: {
    integer: (min: number, max: number) => `Use um número inteiro de ${n(min)} a ${n(max)}.`,
    rejected: 'O servidor recusou este valor.',
    loadFailed: 'Não foi possível carregar as configurações.',
    invalid: 'Há um campo para corrigir. Nada foi salvo.',
    conflict: 'Outra pessoa salvou antes. As configurações atuais foram carregadas e o seu rascunho foi descartado.',
    saveFailed: 'Não foi possível salvar. O rascunho continua aqui.',
  },
  toFix: (count: number) => (count === 1 ? '1 campo para corrigir' : `${n(count)} campos para corrigir`),
  saved: 'Configurações salvas. Valem em até 30 segundos.',
  lastSaved: (date: string) => `Salvo em ${date}`,
  neverSaved: 'Nunca salvo: valem os valores padrão',
  draft: 'Alterações não salvas',
  actions: { discard: 'Descartar', defaults: 'Restaurar padrão', review: 'Revisar e salvar' },
  defaultsDialog: {
    title: 'Restaurar os valores padrão?',
    description: 'O formulário volta aos valores de fábrica, menos a pausa das extrações. Nada muda até você revisar e salvar.',
    confirm: 'Restaurar',
  },
  confirm: {
    title: 'Conferir mudanças',
    intro: 'Vale para todas as contas, em até 30 segundos. Leitura em andamento termina com o valor antigo.',
    before: 'Antes',
    after: 'Depois',
    save: 'Salvar',
    savePause: 'Salvar e pausar as extrações',
    saveResume: 'Salvar e retomar as extrações',
    saving: 'Salvando…',
  },
} as const;
