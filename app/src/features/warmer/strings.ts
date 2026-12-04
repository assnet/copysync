import type { WarmerStatusKey } from './rules';

const numbers = (n: number) => (n === 1 ? 'número' : 'números');
const days = (n: number) => (n === 1 ? '1 dia' : `${n} dias`);

/**
 * Textos do Aquecedor de Chip para o cliente (a vitrine tem os seus em `plans/strings.ts`). Sem nome de marca; o termo
 * é "sessão" e, ligada no aquecimento, "número". Nunca "banido" nem promessa contra bloqueio.
 */
export const warmerStrings = {
  menu: {
    numbers: 'Números',
    plans: 'Planos',
    /** Super admin, seção Plataforma. */
    platform: 'Aquecedor',
  },

  page: {
    title: 'Números em aquecimento',
    subtitle: 'Escolha quais números devem conversar aos poucos, em ritmo humano, para criar histórico de uso no WhatsApp.',
    connectDedicated: 'Conectar número só para aquecer',
    connectDedicatedTooltip: 'Conecta um número que fica fora das ofertas, do monitoramento e do chat. Usa uma vaga do seu plano.',
    listLabel: 'Sessões de WhatsApp',
    loading: 'Carregando números',
    readOnly: 'Você pode acompanhar os números. Só o administrador da conta liga, pausa ou remove.',
    staleData: 'Não foi possível atualizar agora. Você está vendo a última leitura.',
    retry: 'Tentar de novo',
  },

  empty: {
    title: 'Nenhum número conectado',
    description: 'Conecte um número só para aquecer ou use uma sessão de WhatsApp que você já tem.',
    readOnlyDescription: 'Peça ao administrador da conta para conectar o primeiro número.',
    sessions: 'Ir para Sessões',
    planTitle: 'Como o aquecimento evolui',
    steps: ['Conecte um número', 'Ligue o aquecimento', 'Acompanhe as fases'] as const,
  },

  slots: {
    title: 'Vagas do plano',
    used: (used: number, limit: number) => `${used} de ${limit} ${numbers(limit)}`,
    legendHot: 'Vaga aquecendo',
    legendHeld: 'Vaga ocupada, sem aquecer',
    legendFree: 'Vaga livre',
    none: 'Nenhum plano ativo',
    noneHint: 'Escolha um plano para começar a aquecer.',
    hint: 'Pausar não libera a vaga. Para usar a vaga em outro número, remova um da lista.',
    full: 'Todas as vagas estão em uso.',
    over: 'Você tem mais números do que o plano permite. Os mais recentes ficam pausados.',
    seePlans: 'Ver planos',
    seePlansTooltip: 'Compare os planos e quantos números cada um aquece.',
  },

  /** Resumo do andamento da conta: só o estado dos números, nunca volume (WARM-16). */
  summary: {
    none: 'Nenhum número aquecendo ainda. Ligue o primeiro para começar.',
    warming: (n: number) => (n === 1 ? '1 número aquecendo agora.' : `${n} números aquecendo agora.`),
    someMaintenance: (n: number) => (n === 1 ? '1 já chegou à manutenção.' : `${n} já chegaram à manutenção.`),
    allMaintenance: (n: number) => (n === 1 ? 'O seu número já está em manutenção.' : `Os ${n} números já estão em manutenção.`),
    resting: 'O aquecimento está em espera e volta sozinho.',
    allStopped: 'Nenhum número aquecendo agora. Ligue um para continuar.',
    attention: (n: number) => (n === 1 ? '1 precisa da sua atenção.' : `${n} precisam da sua atenção.`),
  },

  /** Mostrador da evolução. Só dia e fase: nada de volume (WARM-16) nem promessa contra bloqueio. */
  journey: {
    label: 'Evolução do aquecimento',
    dayOf: (day: number, total: number) => `Dia ${day} de ${total}`,
    untilMaintenance: 'até a manutenção',
    phaseOf: (phase: number, count: number) => `Fase ${phase} de ${count}`,
    phaseTooltip: (range: string) => `${range}. O volume de conversas cresce aos poucos, a cada fase.`,
    phaseLabel: (phase: number) => `Fase ${phase}`,
    maintenanceLabel: 'Manutenção',
    maintenanceHeadline: 'Em manutenção',
    maintenanceDay: (day: number) => `Dia ${day}`,
    maintenanceTooltip: 'As fases de subida terminaram. O número segue conversando em ritmo estável para manter o histórico de uso.',
    maintenanceNext: 'As fases de subida terminaram. O número segue conversando em ritmo estável.',
    nextPhaseIn: (phase: number, n: number) => (n === 1 ? `A fase ${phase} começa amanhã.` : `A fase ${phase} começa em ${days(n)}.`),
    maintenanceIn: (n: number) => (n === 1 ? 'A manutenção começa amanhã.' : `A manutenção começa em ${days(n)}.`),
    stopped: 'A contagem dos dias fica parada enquanto o número não conversa.',
    phaseRange: (phase: number, from: number, until: number) => `Fase ${phase}: do dia ${from} ao ${until}`,
    phaseRangeSingle: (phase: number, day: number) => `Fase ${phase}: dia ${day}`,
    maintenanceRange: (from: number) => `Manutenção: a partir do dia ${from}`,
    daysRange: (from: number, until: number) => (from === until ? `Dia ${from}` : `Dias ${from} a ${until}`),
    fromDayOn: (from: number) => `Do dia ${from} em diante`,
  },

  row: {
    channel: 'WhatsApp',
    dayPhase: (day: number, phase: number) => `Dia ${day} · Fase ${phase}`,
    dayPhaseTooltip: 'O volume de conversas cresce aos poucos, a cada fase.',
    noPhone: 'Número ainda não conectado',
    dedicated: 'Só aquecimento',
    dedicatedTooltip: 'Conectado só para aquecer. Não aparece em ofertas, monitoramento, chat nem links.',
    toggle: (name: string) => `Aquecer ${name}`,
    toggleOn: 'Pausar aquecimento',
    toggleOff: 'Ligar aquecimento',
    saving: 'Salvando',
    connect: 'Conectar',
    connectAria: (name: string) => `Conectar ${name}`,
    connectTooltip: 'Abre o QR Code ou o código para ligar este número de novo.',
    resume: 'Retomar',
    resumeAria: (name: string) => `Retomar ${name}`,
    resumeTooltip: 'Volta a aquecer, começando por uma conversa de teste.',
    useCurrentPhone: 'Usar o número atual',
    useCurrentPhoneTooltip: 'Troca o número em aquecimento pelo que está conectado agora.',
    support: 'Falar com o suporte',
    supportTooltip: 'Abre a conversa com o suporte em uma nova aba.',
    remove: 'Remover do aquecimento',
    removeAria: (name: string) => `Remover ${name} do aquecimento`,
    deleteSession: 'Excluir sessão',
    deleteSessionAria: (name: string) => `Excluir a sessão ${name}`,
  },

  /** `hint` = Tooltip do chip; com `guidance`, a mesma linha aparece escrita na tela (o cliente precisa agir). */
  status: {
    WARMING: { label: 'Aquecendo', hint: 'O número está conversando aos poucos, dentro do horário de funcionamento.', guidance: false },
    WAITING: { label: 'Aguardando', hint: 'O aquecimento está parado para todos os números neste momento. Volta sozinho.', guidance: false },
    PROTECTED: { label: 'Descansando', hint: 'Paramos por um tempo para proteger o número. Volta sozinho.', guidance: false },
    DISCONNECTED: { label: 'Desconectado', hint: 'A conexão com o WhatsApp caiu. Conecte de novo para continuar.', guidance: true },
    PHONE_CHANGED: { label: 'Número trocado', hint: 'Esta sessão foi conectada com outro número. Confirme se quer aquecer o atual.', guidance: true },
    RESTRICTED: {
      label: 'Possível restrição',
      hint: 'O WhatsApp pode ter limitado este número, então paramos o envio. Abra o WhatsApp no celular, veja se há algum aviso e envie uma mensagem a um contato. Se funcionar, espere um dia e retome aqui.',
      guidance: true,
    },
    PAUSED_USER: { label: 'Pausado', hint: 'Pausado por você. Ligue quando quiser continuar.', guidance: false },
    PAUSED_PROTECTION: { label: 'Pausado por proteção', hint: 'O número deu sinais de que precisava parar. Confira o WhatsApp no celular e, se estiver tudo certo, ligue de novo.', guidance: true },
    PAUSED_PLAN_LIMIT: { label: 'Fora do plano', hint: 'O seu plano atual não cobre este número. Libere uma vaga ou mude de plano para ligar de novo.', guidance: true },
    PAUSED_ADMIN: { label: 'Pausado pelo suporte', hint: 'O suporte pausou este número. Fale com a equipe para retomar.', guidance: true },
    OFF: { label: 'Desligado', hint: 'Este número não está aquecendo. Ligue para começar.', guidance: false },
    NOT_CONNECTED: { label: 'Não conectado', hint: 'Conecte o número ao WhatsApp para poder aquecer.', guidance: true },
  } satisfies Record<WarmerStatusKey, { label: string; hint: string; guidance: boolean }>,

  confirm: {
    cancel: 'Cancelar',
    /** Nome borrado na tela = texto sem o nome. */
    thisNumber: 'este número',
    quoted: (name: string) => `“${name}”`,
    removeTitle: 'Remover do aquecimento?',
    removeBody: (who: string) => `As conversas em andamento de ${who} param e a vaga fica livre. A sessão continua conectada e o histórico no celular não muda. Se ligar de novo, o aquecimento recomeça do primeiro dia.`,
    removeAction: 'Remover',
    deleteTitle: 'Excluir sessão?',
    deleteBody: (who: string) => `A sessão de ${who} foi conectada só para aquecer. Excluir desconecta o número do painel, encerra as conversas em andamento e libera a vaga. Não dá para desfazer.`,
    deleteAction: 'Excluir sessão',
    resumeTitle: 'Retomar o aquecimento?',
    resumeBody: (who: string) => `Só retome se ${who} já envia mensagens normalmente no celular. O aquecimento volta com uma conversa de teste e para de novo se houver outro sinal de restrição.`,
    resumeAction: 'Retomar',
    phoneTitle: 'Aquecer o número atual?',
    phoneBody: 'O número anterior sai do aquecimento e o que está conectado agora entra no lugar, desde o primeiro dia.',
    phoneAction: 'Usar o número atual',
    limitTitle: 'Limite de números',
    limitBody: (limit: number) => `O seu plano aquece até ${limit} ${limit === 1 ? 'número' : 'números'}. Remova um número ou escolha um plano maior.`,
    limitNoneBody: 'A sua conta ainda não tem vagas para aquecer números. Escolha um plano para começar.',
    limitAction: 'Ver planos',
  },

  term: {
    /** Igual a `WARMER_TERM_VERSION` da API (teste ao lado trava). Mudou o texto, muda a versão nos dois lados. */
    version: '2026-12-03',
    title: 'Antes de aquecer o primeiro número',
    intro: 'Leia com atenção. O aceite vale para todos os números desta conta.',
    items: [
      'O seu número conversa sozinho com números de outros assinantes, que também estão aquecendo.',
      'Esses assinantes veem o seu número e o nome do seu perfil no WhatsApp.',
      'Se você ligar um número que usa no dia a dia, as conversas do aquecimento aparecem no WhatsApp do seu celular.',
      'O aquecimento cria histórico de uso, mas não há garantia contra bloqueio ou restrição. Essa decisão é sempre do WhatsApp.',
      'Você pode pausar ou remover um número quando quiser, e as conversas dele param.',
    ],
    checkbox: 'Li e aceito estas condições',
    accept: 'Aceitar e continuar',
    accepting: 'Salvando…',
    cancel: 'Agora não',
    close: 'Fechar',
    staleTitle: 'O texto deste termo foi atualizado',
    staleBody: 'Recarregue a página para ler a versão atual antes de aceitar.',
    reload: 'Recarregar página',
    reloadTooltip: 'Abre a versão mais recente do painel.',
  },

  dedicated: {
    title: 'Número só para aquecer',
    connectTitle: 'Conectar número',
    steps: ['Número', 'Nome', 'Conectar', 'Pronto'] as const,
    phone: {
      title: 'Qual número você quer aquecer?',
      subtitle: 'O chip precisa estar ativo em um WhatsApp. É nele que você vai confirmar a conexão.',
    },
    name: {
      title: 'Como você quer chamar este número?',
      subtitle: 'Um nome curto ajuda a reconhecer o número na lista.',
      placeholder: 'Chip novo',
      helper: 'Só a sua equipe vê este nome. Ex.: Chip novo',
      submit: 'Criar e conectar',
    },
    back: 'Voltar',
    next: 'Continuar',
    cancel: 'Cancelar',
    close: 'Fechar',
    finish: 'Concluir',
  },

  toast: {
    enabled: 'Número ligado. As primeiras conversas começam aos poucos.',
    paused: 'Aquecimento pausado.',
    resumed: 'Aquecimento retomado.',
    removed: 'Número removido. A vaga está livre.',
    deleted: 'Sessão excluída. A vaga está livre.',
    connected: 'Número conectado.',
  },

  errors: {
    generic: 'Algo não deu certo. Tente de novo.',
    SERVICE_UNAVAILABLE: 'O sistema está sendo atualizado. Tente de novo em instantes.',
    FORBIDDEN: 'Só o administrador da conta pode fazer isso.',
    WARMER_UNAVAILABLE: 'O Aquecedor de Chip não está disponível para esta conta.',
    WARMER_NUMBER_NOT_FOUND: 'Este número já não está no aquecimento. Atualizamos a lista.',
    WARMER_NUMBER_ALREADY_ENROLLED: 'Este telefone já está em aquecimento em outra sessão. Remova de lá antes de ligar aqui.',
    WARMER_TERM_REQUIRED: 'Leia e aceite o termo atual para continuar.',
    PLAN_LIMIT_REACHED: 'O seu plano não tem mais vagas para aquecer números.',
    SESSION_PHONE_INVALID: 'Este número não foi aceito. Confira o DDD e os dígitos.',
  } as Readonly<Record<string, string>>,

  /** `meta.reason` de `WARMER_SESSION_NOT_ELIGIBLE` e `WARMER_ACTION_NOT_ALLOWED`. */
  errorReasons: {
    NOT_FOUND: 'Esta sessão não existe mais. Atualizamos a lista.',
    UNSUPPORTED_CHANNEL: 'Só números de WhatsApp podem aquecer.',
    NOT_CONNECTED: 'Conecte o número ao WhatsApp antes de ligar o aquecimento.',
    RESTRICTION: 'Este número tem uma possível restrição. Use o botão Retomar.',
    ADMIN: 'O suporte pausou este número. Fale com a equipe para retomar.',
  } as Readonly<Record<string, string>>,
};
