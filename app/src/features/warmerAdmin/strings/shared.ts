/** Textos que as abas de lista do Aquecedor (Números, Trocas, Conteúdo) têm em comum. */
export const warmerSharedStrings = {
  empty: '—',
  loadMore: 'Carregar mais',
  loadingMore: 'Carregando…',
  loadMoreFailed: 'Não foi possível carregar a próxima página.',
  cursorRestarted: 'A lista mudou enquanto estava aberta e foi recarregada do começo.',
  shown: (n: number) => (n === 1 ? '1 exibido' : `${n.toLocaleString('pt-BR')} exibidos`),
  clearFilters: 'Limpar filtros',
  all: 'Todos',
  close: 'Fechar',
  cancel: 'Cancelar',
  errors: {
    generic: 'Algo deu errado. Tente de novo.',
    unavailable: 'O sistema está sendo atualizado. Tente de novo em instantes.',
    numberNotFound: 'Este número não existe mais.',
    notFound: 'Este item não existe mais.',
    planLimit: (limit: number | null) =>
      limit === null
        ? 'A conta não tem vaga livre. Libere um número ou dê números extras.'
        : `A conta já usa as ${limit} vagas que tem. Libere um número ou dê números extras.`,
    action: {
      RESTRICTION: 'Há possível restrição aberta: use "Retomar após restrição".',
      NOT_ACTIVE: 'O número mudou de situação enquanto você confirmava. Mostrando a situação atual.',
      NOT_PAUSED: 'O número já não estava pausado. Mostrando a situação atual.',
      NOT_RESTRICTED: 'A restrição deste número já foi resolvida. Mostrando a situação atual.',
    } as Record<string, string>,
    actionOther: 'Esta ação não vale mais para o estado atual do número.',
  },
} as const;
