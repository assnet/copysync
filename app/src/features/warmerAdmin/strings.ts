import type {
  WarmerAdminNumberState, WarmerBreakerReason, WarmerBreakerState, WarmerPauseReason, WarmerRestrictionSignal,
} from './types';

/** Textos comuns do Aquecedor no admin. O de cada aba fica em `strings/<aba>.ts`. */

const states: Record<WarmerAdminNumberState, { label: string; help: string }> = {
  WARMING: { label: 'Aquecendo', help: 'Ativo e conversando com os outros números.' },
  WAITING: { label: 'Aguardando', help: 'Ativo, mas o motor está desligado para todos.' },
  PROTECTED: { label: 'Em proteção', help: 'Em descanso para não forçar o número. Volta sozinho.' },
  DISCONNECTED: { label: 'Desconectado', help: 'A sessão caiu. Só volta quando o cliente reconectar.' },
  PHONE_CHANGED: { label: 'Telefone trocado', help: 'A sessão foi ligada a outro telefone. Precisa remover e habilitar de novo.' },
  RESTRICTED: { label: 'Possível restrição', help: 'Há sinal de restrição do WhatsApp. Só volta por decisão de uma pessoa.' },
  PAUSED: { label: 'Pausado', help: 'Fora das conversas até alguém retomar.' },
  REMOVED: { label: 'Removido', help: 'Saiu do aquecimento.' },
};

const pauseReasons: Record<WarmerPauseReason, string> = {
  USER: 'Pausado pelo cliente',
  PROTECTION: 'Pausado por nota de saúde baixa',
  RESTRICTION: 'Pausado por possível restrição',
  PLAN_LIMIT: 'Pausado por limite do plano',
  ADMIN: 'Pausado pelo suporte',
};

const signals: Record<WarmerRestrictionSignal, { label: string; help: string }> = {
  SESSION_FORBIDDEN: { label: 'Sessão recusada', help: 'O WhatsApp encerrou a sessão deste número.' },
  UNDELIVERED_OUTBOUND: { label: 'Envios sem entrega', help: 'Mensagens dele não chegam a vários números que recebem bem dos outros.' },
  UNREACHABLE_INBOUND: { label: 'Não recebe', help: 'Vários números saudáveis enviam para ele e nada chega.' },
  RATE_LIMIT_REPEATED: { label: 'Limite de envio repetido', help: 'O WhatsApp limitou os envios dele mais de uma vez no dia.' },
  SEND_REJECTED: { label: 'Envios recusados', help: 'O WhatsApp recusou vários envios seguidos.' },
};

const breakerStates: Record<WarmerBreakerState, { label: string; help: string }> = {
  CLOSED: { label: 'Normal', help: 'Sem bloqueio: o número pode conversar.' },
  OPEN: { label: 'Em descanso', help: 'Parado por falhas seguidas até o prazo terminar.' },
  HALF_OPEN: { label: 'Em teste', help: 'Voltando com uma conversa de teste.' },
};

const breakerReasons: Record<WarmerBreakerReason, string> = {
  SEND_FAILURES: 'Falhas de envio seguidas',
  RATE_LIMIT: 'Limite de envio do WhatsApp',
  SESSION_LOGGED_OUT: 'Sessão desconectada do aparelho',
  LOW_DELIVERY: 'Entrega baixa',
  TRIAL_FAILED: 'A conversa de teste falhou',
};

export const warmerAdminStrings = {
  navLabel: 'Aquecedor',
  pageTitle: 'Aquecedor',
  pageSubtitle: 'Os números dos clientes conversando entre si, em todas as contas.',
  tabs: {
    aria: 'Seções do aquecedor',
    map: 'Mapa',
    overview: 'Visão geral',
    numbers: 'Números',
    exchanges: 'Trocas',
    settings: 'Configurações',
    content: 'Conteúdo',
  },
  states,
  pauseReasons,
  signals,
  breakerStates,
  breakerReasons,
  breakerReasonOther: 'Outro motivo',
  phase: (phase: number) => `Fase ${phase}`,
  day: (day: number) => `Dia ${day}`,
  phaseHelp: 'A fase sobe com os dias de aquecimento: fase maior, mais conversas por dia.',
  health: { label: 'Nota de saúde', none: 'Sem dados', value: (n: number) => `${n} de 100` },
  dedicated: 'Só para aquecer',
  common: {
    loading: 'Carregando',
    retry: 'Tentar de novo',
    refresh: 'Atualizar agora',
    loadFailed: 'Não foi possível carregar.',
  },
} as const;

/** Motivo do descanso; código que o painel ainda não conhece vira "Outro motivo". */
export function warmerBreakerReasonLabel(reason: string | null): string | null {
  if (reason === null) return null;
  return (breakerReasons as Record<string, string | undefined>)[reason] ?? warmerAdminStrings.breakerReasonOther;
}
