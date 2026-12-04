import type { SaverExtractionStatus, SaverProductSource, SaverTenantStatus } from '../adminTypes';

/** Textos comuns da área do Saver no admin. O de cada aba fica em `strings/<aba>.ts`. pt-BR, sem nome de marca. */
export const n = (value: number) => value.toLocaleString('pt-BR');
export const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

const extractionStatuses: Record<SaverExtractionStatus, string> = {
  QUEUED: 'Na fila',
  RUNNING: 'Em andamento',
  DONE: 'Concluída',
  PARTIAL: 'Parcial',
  FAILED: 'Falhou',
  CANCELLED: 'Cancelada',
};

const sources: Record<SaverProductSource, { label: string; help: string }> = {
  ADMIN: { label: 'Suporte', help: 'Liberado à mão por um super admin. Não tem prazo e a cobrança não corta.' },
  BILLING: { label: 'Cobrança', help: 'Veio da assinatura. A cobrança libera, troca o plano e corta sozinha.' },
};

const tenantStatuses: Record<SaverTenantStatus, string> = {
  ACTIVE: 'Conta ativa',
  SUSPENDED: 'Conta suspensa',
  CANCELLED: 'Conta cancelada',
};

export const saverAreaStrings = {
  navLabel: 'Saver',
  pageTitle: 'Saver',
  pageSubtitle: 'Contas, extrações e contatos salvos, em toda a plataforma. Acesso só do super admin.',
  tabs: {
    aria: 'Seções do Saver',
    overview: 'Visão geral',
    accounts: 'Contas',
    contacts: 'Base de contatos',
    settings: 'Configurações',
  },
  extractionStatuses,
  sources,
  tenantStatuses,
  /** Plano que a vitrine não conhece. */
  planOther: 'Outro plano',
  planNone: 'Sem plano',
  unlimited: 'Sem limite',
  none: '—',
  common: {
    loading: 'Carregando',
    retry: 'Tentar de novo',
    loadFailed: 'Não foi possível carregar.',
    cancel: 'Cancelar',
    clearFilters: 'Limpar filtros',
  },
  errors: {
    generic: 'Algo deu errado. Tente de novo.',
    unavailable: 'O sistema está sendo atualizado. Tente de novo em instantes.',
    slow: 'A leitura demorou demais e foi interrompida. Tente de novo.',
    notFound: 'Esta conta não existe mais.',
    invalid: 'A API recusou o pedido. Confira os dados e tente de novo.',
  },
} as const;
