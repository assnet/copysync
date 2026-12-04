import type {
  WarmerAbortReason, WarmerExchangeSource, WarmerExchangeStatus, WarmerMessageKind, WarmerMessageStatus, WarmerStrategy,
} from '../types';

const n = (value: number) => value.toLocaleString('pt-BR');

const statuses: Record<WarmerExchangeStatus, string> = { RUNNING: 'Em andamento', DONE: 'Concluída', ABORTED: 'Interrompida' };

const abortReasons: Record<WarmerAbortReason, string> = {
  SEND_FAILED: 'Uma mensagem não saiu.',
  DELIVERY_TIMEOUT: 'Uma mensagem saiu, mas não chegou no prazo.',
  REPLY_TIMEOUT: 'A resposta não saiu no prazo.',
  SESSION_DOWN: 'A sessão de um dos números caiu.',
  NUMBER_UNAVAILABLE: 'Um dos números foi pausado ou removido.',
  RESTRICTION: 'Um dos números parou por possível restrição.',
  STUCK: 'A conversa travou e foi encerrada.',
};

const strategies: Record<WarmerStrategy, string> = { RING: 'Rodízio em círculo', COVERAGE: 'Cobertura de pares', AFFINITY: 'Amigos frequentes' };
const sources: Record<WarmerExchangeSource, string> = { SCRIPT: 'Roteiro', AI: 'Inteligência artificial' };
const kinds: Record<WarmerMessageKind, string> = { TEXT: 'Texto', IMAGE: 'Foto', VOICE: 'Áudio', STICKER: 'Figurinha' };

const messageStatuses: Record<WarmerMessageStatus, string> = {
  PLANNED: 'Aguardando a vez',
  DUE: 'Na fila',
  SENDING: 'Enviando',
  SENT: 'Enviada',
  FAILED: 'Falhou',
  SKIPPED: 'Não enviada',
};

/** Códigos gravados pelo motor e pela engine de mensagens. */
const errors: Record<string, string> = {
  SEND_TIMEOUT: 'O WhatsApp não confirmou o envio a tempo.',
  MEDIA_UNAVAILABLE: 'O arquivo do acervo não foi encontrado.',
  MEDIA_SEND_FAILED: 'O WhatsApp não aceitou o arquivo.',
  NUMBER_UNAVAILABLE: 'O número foi pausado ou removido antes do envio.',
  SEND_FAILED: 'O envio falhou.',
  ACCOUNT_RESTRICTED: 'O WhatsApp recusou: a conta pode estar restrita ou sem permissão para falar com este contato (código 463).',
  SEND_REJECTED: 'O WhatsApp recusou a mensagem sem dizer o motivo.',
  MESSAGE_SEND_FAILED: 'O WhatsApp recusou a mensagem.',
  ENGINE_RATE_LIMITED: 'O WhatsApp limitou os envios deste número.',
  ENGINE_NOT_READY: 'O serviço de mensagens ainda não estava pronto.',
  ENGINE_TEMPORARILY_UNAVAILABLE: 'O serviço de mensagens estava fora do ar.',
  SESSION_NOT_CONNECTED: 'A sessão estava desconectada.',
  SESSION_NOT_FOUND: 'A sessão não existe mais.',
  SESSION_NOT_OWNED: 'A sessão estava mudando de servidor.',
  SESSION_EXPIRED: 'A sessão expirou e precisa ser conectada de novo.',
};

export const warmerExchangesStrings = {
  filters: {
    label: 'Filtros das conversas',
    status: 'Situação',
    from: 'Começou a partir de',
    to: 'Começou até',
    periodInvalid: 'O fim vem antes do começo.',
    number: 'Só um número',
  },
  list: {
    label: 'Conversas entre números',
    starts: 'Quem começou',
    replies: 'Quem respondeu',
    status: 'Situação',
    progress: 'Mensagens',
    progressValue: (sent: number, turns: number) => `${n(sent)} de ${n(turns)}`,
    progressHelp: 'Enviadas do total planejado e quantas chegaram ao outro número.',
    arrived: (received: number) => (received === 1 ? '1 chegou' : `${n(received)} chegaram`),
    startedAt: 'Começo',
    duration: 'Duração',
    open: 'Ver conversa',
  },
  empty: {
    title: 'Nenhuma conversa ainda',
    description: 'Quando o motor estiver ligado e houver números ativos, as conversas aparecem aqui.',
    filteredTitle: 'Nenhuma conversa com esses filtros',
  },
  statuses,
  abortReasons,
  strategies,
  sources,
  kinds,
  messageStatuses,
  errors,
  errorRejected: (code: string) => `O WhatsApp recusou a mensagem, sem motivo confirmado (código ${code}).`,
  errorOther: (code: string) => `Falha sem explicação conhecida (${code}).`,
  detail: {
    title: 'Conversa',
    gone: 'Esta conversa já foi apagada pelo prazo de guarda.',
    meta: (strategy: string, source: string) => `${strategy} · ${source}`,
    interrupted: 'Conversa interrompida',
    timeline: 'Linha do tempo da conversa',
    times: { planned: 'Planejada', sent: 'Enviada', delivered: 'Entregue', arrived: 'Chegou', read: 'Lida' },
  },
} as const;

const REJECTED_WITH_CODE = /^SEND_REJECTED_(.+)$/;

/** Frase do código gravado na mensagem ou na evidência de restrição; desconhecido aparece junto da frase. */
export function exchangeErrorText(code: string): string {
  const rejection = REJECTED_WITH_CODE.exec(code)?.[1];
  if (rejection) return warmerExchangesStrings.errorRejected(rejection);
  return errors[code] ?? warmerExchangesStrings.errorOther(code);
}
