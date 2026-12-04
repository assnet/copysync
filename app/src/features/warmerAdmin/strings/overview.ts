import { plural } from '../numberFormat';

/** Textos da aba Visão geral. */
export const warmerOverviewStrings = {
  engine: {
    running: { title: 'O motor está funcionando', text: 'Os números ativos estão conversando agora.' },
    disabled: { title: 'O motor está desligado', text: 'Nenhuma conversa nova começa, em nenhuma conta. Ligue a chave geral em Configurações.' },
    jobsDisabled: {
      title: 'Este ambiente não roda o motor',
      text: 'A chave geral está ligada, mas as tarefas do aquecedor não estão ativas no servidor (WARMER_ENGINE_JOB_ENABLED).',
    },
    outsideHours: { title: 'Fora do horário de conversa', text: 'O motor está ligado e volta sozinho no próximo horário permitido.' },
    openSettings: 'Abrir configurações',
  },
  updatedNow: 'Atualiza sozinho a cada 30 segundos.',
  staleAlert: 'A última atualização falhou. Os números abaixo podem estar atrasados.',
  kpis: {
    aria: 'Indicadores de hoje',
    active: {
      label: 'Números ativos',
      help: 'Habilitados e não pausados, em todas as contas.',
      context: (connected: number, paused: number) =>
        `${plural(connected, 'conectado', 'conectados')}, ${plural(paused, 'pausado', 'pausados')}`,
    },
    attention: {
      label: 'Pedem atenção',
      help: 'Possível restrição só volta por decisão de uma pessoa. Descanso de proteção termina sozinho.',
      context: (restrictions: number, resting: number) =>
        `${plural(restrictions, 'possível restrição', 'possíveis restrições')}, ${formatResting(resting)}`,
      none: 'Nenhuma restrição e nenhum descanso',
    },
    dialogues: {
      label: 'Conversas hoje',
      help: 'Conversas que terminaram hoje. Interrompida é a que parou antes do fim.',
      context: (running: number, aborted: number) =>
        `${formatRunning(running)}, ${plural(aborted, 'interrompida', 'interrompidas')}`,
    },
    messages: {
      label: 'Mensagens hoje',
      help: 'Enviadas por todos os números desde a meia-noite (horário de Brasília).',
      context: (received: number, failed: number) =>
        `${plural(received, 'recebida', 'recebidas')}, ${plural(failed, 'falha', 'falhas')}`,
    },
    delivery: {
      label: 'Entrega hoje',
      help: 'Das mensagens enviadas hoje, quantas chegaram ao outro aparelho. As recém-enviadas ainda podem chegar.',
      none: 'Sem envios',
      context: (delivered: number, sent: number) => `${plural(delivered, 'entregue', 'entregues')} de ${sent.toLocaleString('pt-BR')}`,
    },
    coverage: {
      label: 'Pares que já conversaram',
      help: 'De todas as duplas possíveis de números, quantas trocaram mensagens nos dois sentidos nos últimos 30 dias.',
      context: (talked: string, possible: string) => `${talked} de ${possible} pares em 30 dias`,
      none: 'Precisa de pelo menos dois números',
      barAria: 'Pares que já conversaram',
      openMap: 'Ver no mapa',
    },
  },
  trend: {
    title: 'Últimos 14 dias',
    subtitle: 'Mensagens por dia, somando todos os números.',
    sent: 'Enviadas',
    delivered: 'Entregues',
    failed: 'Falhas',
    day: 'Dia',
    today: 'hoje, em andamento',
    empty: 'Nenhuma mensagem nos últimos 14 dias. O gráfico aparece depois da primeira conversa.',
    chartAria: 'Gráfico de mensagens enviadas, entregues e com falha por dia',
    tableAria: 'Mensagens por dia',
    showTable: 'Ver em tabela',
    showChart: 'Ver em gráfico',
  },
} as const;

function formatResting(n: number) {
  return `${n.toLocaleString('pt-BR')} em descanso`;
}

function formatRunning(n: number) {
  return `${n.toLocaleString('pt-BR')} em andamento`;
}
