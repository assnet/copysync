/** Textos da tela de recursos por plano (super admin). pt-BR, sem nome de marca. */
export const planEntitlementsAdminStrings = {
  pageTitle: 'Recursos por plano',
  pageSubtitle: 'Libere, bloqueie e ajuste os limites de cada plano. A mudança vale na hora para todos os clientes do plano.',
  listTitle: 'Recursos editáveis',
  /** Uma tabela por produto: cada uma só com as colunas dos planos daquele produto. */
  productName: { AFFILIATES: 'Afiliados', SAVER: 'Saver', WARMER: 'Aquecedor de Chip' } as Record<string, string>,
  tableAria: (product: string) => `Recursos editáveis: ${product}`,
  retry: 'Tentar de novo',
  empty: 'Nenhum recurso editável',
  emptyHint: 'A lista de recursos que podem ser alterados por plano está vazia.',
  columns: { feature: 'Recurso', audience: 'Só super admin' },

  /** Nome de exibição do plano (o mesmo da vitrine em `features/plans/catalog.ts`). */
  planName: {
    COPYSYNC_LITE: 'LITE', COPYSYNC_PRO: 'PRO', COPYSYNC_MAX: 'MAX',
    SAVER_LITE: 'Saver LITE', SAVER_PRO: 'Saver PRO', SAVER_MAX: 'Saver MAX',
    WARMER_LITE: 'Aquecedor LITE', WARMER_PRO: 'Aquecedor PRO', WARMER_MAX: 'Aquecedor MAX',
  } as Record<string, string>,

  /** Rótulo e descrição curta por chave; chave sem texto mostra o próprio nome técnico. */
  features: {
    marketplace_shein_enabled: {
      label: 'Afiliado Shein',
      description: 'Gerar ofertas com links de afiliado da Shein.',
    },
    offer_clean_image_enabled: {
      label: 'Foto oficial do produto',
      description: 'Trocar a foto capturada do grupo monitorado pela foto oficial da loja.',
    },
    offer_watermark_enabled: {
      label: "Marca d'água própria",
      description: 'Aplicar o logo ou o nome da marca do cliente nas fotos das ofertas enviadas.',
    },
    marketplace_kabum_enabled: {
      label: 'Afiliado Kabum',
      description: 'Gerar ofertas com links de afiliado da Kabum (Awin).',
    },
    marketplace_magalu_enabled: {
      label: 'Afiliado Magalu',
      description: 'Gerar ofertas com links da loja Magazine Você do cliente.',
    },
    marketplace_aliexpress_enabled: {
      label: 'Afiliado AliExpress',
      description: 'Gerar ofertas com links de afiliado do AliExpress.',
    },
    offer_hunter_enabled: {
      label: 'Caçador de Ofertas',
      description: 'Buscar ofertas automaticamente no catálogo da Shein.',
    },
    saver: {
      label: 'Saver',
      description: 'Produto Saver no menu. Com "Só super admin" ligado, as contas com o plano ativo continuam vendo; as demais não.',
    },
    warmer: {
      label: 'Aquecedor de Chip',
      description: 'Produto Aquecedor de Chip no menu. Com "Só super admin" ligado, as contas com o plano ativo continuam vendo; as demais não.',
    },
    offer_hunter_finds_per_day: {
      label: 'Achados por dia do Caçador',
      description: 'Quantas ofertas o Caçador pode encontrar por dia em cada cliente.',
    },
    saver_groups: {
      label: 'Grupos salvos',
      description: 'Quantos grupos cada conta pode manter salvos no Saver.',
    },
    saver_contacts: {
      label: 'Contatos salvos',
      description: 'Quantos contatos distintos cada conta pode guardar no Saver.',
    },
    saver_group_scans_per_day: {
      label: 'Leituras de grupo por dia',
      description: 'Leituras em 24 horas por conta. O máximo de 500 protege o número do cliente.',
    },
    saver_auto_refresh_enabled: {
      label: 'Atualização diária dos grupos',
      description: 'Reler os grupos salvos todo dia, sem o cliente pedir.',
    },
    warmer_numbers: {
      label: 'Números aquecendo',
      description: 'Vagas de número do plano. Os números extras de cada conta somam a este valor.',
    },
  } as Record<string, { label: string; description: string }>,

  /** Célula de plano de outro produto: a chave não se aplica (sem controle). */
  otherProduct: {
    text: '—',
    aria: (feature: string, plan: string) => `${feature} não se aplica ao plano ${plan}`,
    tooltip: 'Recurso de outro produto: não se aplica a este plano.',
  },

  notPresetHint: 'Sem valor gravado neste plano: conta como desligado.',
  notPresetHintNumber: 'Sem valor gravado neste plano: conta como 0.',
  switchAria: (feature: string, plan: string) => `${feature} no plano ${plan}`,
  switchTooltip: (feature: string, plan: string, on: boolean) =>
    on ? `${feature} liberado no ${plan}. Clique para bloquear.` : `${feature} bloqueado no ${plan}. Clique para liberar.`,

  /** Coluna "Só super admin": audiência do recurso (Caçador de Ofertas, Saver, Aquecedor e as lojas Kabum, Magalu e AliExpress). */
  audience: {
    none: '—',
    noneAria: 'Não se aplica a este recurso',
    aria: (feature: string) => `${feature}: só super admin`,
    tooltipOn: 'Só o super admin vê e usa este recurso, mesmo nos planos liberados',
    tooltipOff: 'Liberado para todos os clientes dos planos marcados',
    titleOn: (feature: string) => `Deixar ${feature} só para o super admin?`,
    titleOff: (feature: string) => `Liberar ${feature} para os clientes?`,
    descriptionOn: (feature: string) =>
      `${feature} deixa de aparecer para os clientes e só o super admin vê e usa, mesmo nos planos liberados. Vale na hora e fica registrado na auditoria.`,
    descriptionOff: (feature: string) =>
      `Todos os clientes dos planos marcados passam a ver e usar ${feature}, sem precisar entrar de novo. Vale na hora e fica registrado na auditoria.`,
    /** Recurso em que a conta com o plano ativo continua vendo com a opção ligada. */
    keepsActivePlan: ['warmer', 'saver'] as readonly string[],
    tooltipOnKeepsPlan: 'Só o super admin e as contas com o plano ativo veem este recurso',
    descriptionOnKeepsPlan: (feature: string) =>
      `${feature} some para quem não tem o plano. Contas com o plano ativo continuam vendo e usando. Vale na hora e fica registrado na auditoria.`,
    /** Desligada, o produto aparece no menu de toda conta (vitrine de planos); usar segue exigindo o plano. */
    tooltipOffKeepsPlan: 'Todas as contas veem este produto no menu; só usa quem tem o plano ativo',
    descriptionOffKeepsPlan: (feature: string) =>
      `${feature} passa a aparecer no menu de todas as contas, com a vitrine de planos. Só usa quem tem o plano ativo. Vale na hora e fica registrado na auditoria.`,
    savedKeepsPlan: (feature: string, on: boolean) =>
      on
        ? `${feature} agora aparece só para o super admin e para as contas com o plano ativo.`
        : `${feature} agora aparece para todas as contas. Só usa quem tem o plano ativo.`,
    confirmOn: 'Só super admin',
    confirmOff: 'Liberar para clientes',
    saved: (feature: string, on: boolean) =>
      on ? `${feature} agora é só do super admin.` : `${feature} liberado para os clientes dos planos marcados.`,
  },

  /** Chave numérica: campo de número com salvar explícito (nada grava a cada tecla). */
  number: {
    aria: (feature: string, plan: string) => `${feature} no plano ${plan}`,
    placeholder: '0',
    range: (min: number, max: number) => `Número inteiro de ${min.toLocaleString('pt-BR')} a ${max.toLocaleString('pt-BR')}.`,
    invalid: (min: number, max: number) => `Use um número inteiro de ${min.toLocaleString('pt-BR')} a ${max.toLocaleString('pt-BR')}.`,
    save: (feature: string, plan: string) => `Salvar ${feature} no plano ${plan}`,
    saveTooltip: 'Salvar valor',
  },

  /** Chave que aceita "sem limite": opção ao lado do campo; ligar pede confirmação, desligar libera o campo para digitar o número. */
  unlimited: {
    label: 'Ilimitado',
    aria: (feature: string, plan: string) => `${feature} ilimitado no plano ${plan}`,
    tooltipOn: 'Sem limite neste plano. Desligue para definir um número.',
    tooltipOff: 'Ligue para tirar o limite deste plano.',
    tooltipDraft: 'Digite o número e salve. Ligue de novo para manter ilimitado.',
  },

  /** O que acontece com quem já usa mais do que o novo valor: entra no fim da confirmação quando a mudança reduz ou bloqueia. */
  limitNotes: {
    saver_groups: 'Reduzir abaixo do que a conta já usa não apaga nada: os grupos salvos continuam, e a conta só não salva grupos novos enquanto estiver acima do limite.',
    saver_contacts: 'Reduzir abaixo do que a conta já usa não apaga nada: os contatos salvos continuam, e leituras que passariam do limite falham até a conta voltar a caber.',
    saver_group_scans_per_day: 'Leituras já feitas não são desfeitas: o novo valor vale para os próximos pedidos.',
    saver_auto_refresh_enabled: 'Bloquear não apaga grupos nem contatos: só a atualização diária deixa de estar disponível.',
    warmer_numbers: 'Reduzir pausa os números ativos acima do novo limite, começando pelos mais novos, sem apagar nada. Aumentar retoma os pausados por limite.',
  } as Record<string, string>,

  /** Quantas contas a mudança alcança agora (as que têm o plano ativo). */
  accounts: (n: number) =>
    n === 0 ? 'Nenhuma conta tem este plano ativo agora: vale para as próximas.'
      : n === 1 ? 'Muda agora para 1 conta com este plano ativo.'
        : `Muda agora para ${n} contas com este plano ativo.`,

  confirm: {
    titleNumber: (feature: string, plan: string) => `Alterar ${feature} no ${plan}?`,
    descriptionNumber: (from: number | null | 'unlimited', to: number, plan: string) =>
      `O valor passa de ${from === 'unlimited' ? 'ilimitado' : from ?? 'sem valor'} para ${to}. A mudança vale na hora para todos os clientes do plano ${plan}, sem precisar entrar de novo. Fica registrada na auditoria.`,
    confirmNumber: 'Salvar',
    titleUnlimited: (feature: string, plan: string) => `Deixar ${feature} ilimitado no ${plan}?`,
    descriptionUnlimited: (from: number | null, plan: string) =>
      `O valor passa de ${from ?? 'sem valor'} para ilimitado: as contas deixam de ter teto neste recurso. A mudança vale na hora para todos os clientes do plano ${plan}, sem precisar entrar de novo. Fica registrada na auditoria.`,
    confirmUnlimited: 'Deixar ilimitado',
    titleOn: (feature: string, plan: string) => `Liberar ${feature} no ${plan}?`,
    titleOff: (feature: string, plan: string) => `Bloquear ${feature} no ${plan}?`,
    description: (plan: string) =>
      `A mudança vale na hora para todos os clientes do plano ${plan}, sem precisar entrar de novo. Fica registrada na auditoria.`,
    confirmOn: 'Liberar',
    confirmOff: 'Bloquear',
    cancel: 'Cancelar',
  },

  saved: (feature: string, plan: string, on: boolean, tenants: number) => {
    const who = tenants === 1 ? '1 cliente atualizado' : `${tenants} clientes atualizados`;
    return `${feature} ${on ? 'liberado' : 'bloqueado'} no ${plan}. ${who}.`;
  },

  savedNumber: (feature: string, plan: string, value: number, tenants: number) => {
    const who = tenants === 1 ? '1 cliente atualizado' : `${tenants} clientes atualizados`;
    return `${feature} no ${plan} agora é ${value}. ${who}.`;
  },

  savedUnlimited: (feature: string, plan: string, tenants: number) => {
    const who = tenants === 1 ? '1 cliente atualizado' : `${tenants} clientes atualizados`;
    return `${feature} no ${plan} agora é ilimitado. ${who}.`;
  },

  errors: {
    generic: 'Não foi possível concluir. Tente de novo em instantes.',
    load: 'Não foi possível carregar os recursos por plano.',
    VALIDATION_ERROR: 'Recurso, plano ou valor não pode ser gravado por aqui.',
    FORBIDDEN: 'Só o administrador da plataforma pode alterar recursos por plano.',
    BAD_REQUEST: 'Este recurso não tem a opção "Só super admin".',
  } as Record<string, string>,
};

export function featureLabel(key: string): string {
  return planEntitlementsAdminStrings.features[key]?.label ?? key;
}

export function productName(product: string): string {
  return planEntitlementsAdminStrings.productName[product] ?? product;
}

/**
 * Confirmação completa: texto base + quantas contas mudam (quando a API informa) + efeito sobre quem já usa mais
 * (`reduces` = a mudança diminui o limite ou bloqueia; `key` sem nota não acrescenta nada).
 */
export function confirmDetails(base: string, accounts: number | undefined, reduces: boolean, key: string): string {
  const s = planEntitlementsAdminStrings;
  return [base, typeof accounts === 'number' ? s.accounts(accounts) : null, reduces ? s.limitNotes[key] ?? null : null].filter(Boolean).join(' ');
}

export function planName(slug: string): string {
  return planEntitlementsAdminStrings.planName[slug] ?? slug;
}

export function planEntitlementErrorMessage(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  const e = planEntitlementsAdminStrings.errors;
  return (typeof code === 'string' && e[code]) || e.generic;
}
