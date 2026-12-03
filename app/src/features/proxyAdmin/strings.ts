import type { ProxyMarketplace } from './types';

/** Textos da tela de configuração do proxy de leitura (super admin). pt-BR, sem nome de marca. */
export const proxyAdminStrings = {
  navLabel: 'Proxy',
  pageTitle: 'Proxy',
  pageSubtitle: 'Proxy HTTP usado para ler os dados dos produtos nos marketplaces. Vale para toda a plataforma.',
  loading: 'Carregando a configuração',
  retry: 'Tentar de novo',
  helpAria: (label: string) => `Ajuda: ${label}`,

  sections: {
    connection: {
      title: 'Conexão',
      subtitle: 'Endereço e autenticação do proxy. Use um teste antes de salvar.',
    },
    marketplaces: {
      title: 'Marketplaces',
      subtitle: 'Onde o proxy é aplicado. Sem nenhum selecionado, vale para todos.',
    },
  },

  fields: {
    enabled: {
      label: 'Usar proxy',
      help: 'Liga ou desliga o uso do proxy nas leituras de produto. Desligado, as leituras vão diretas.',
      ariaLabel: 'Usar proxy',
    },
    url: {
      label: 'URL do proxy',
      help: 'Endereço do proxy, começando com http:// ou https://.',
      placeholder: 'http://host:porta',
      required: 'Informe a URL do proxy.',
      protocol: 'A URL precisa começar com http:// ou https://.',
    },
    username: {
      label: 'Usuário',
      help: 'Opcional. Usuário de autenticação do proxy.',
    },
    password: {
      label: 'Senha',
      help: 'Opcional. Senha de autenticação do proxy. A senha salva nunca é exibida de volta.',
      newLabel: 'Nova senha',
      set: 'Senha configurada',
      change: 'Alterar',
      keep: 'Manter a atual',
      remove: 'Remover senha',
      removed: 'A senha será removida ao salvar.',
      undoRemove: 'Desfazer',
    },
  },

  marketplaces: {
    legend: 'Marketplaces com proxy',
    help: 'Marque os marketplaces em que o proxy deve ser usado. Nenhum marcado = todos.',
    all: 'Sem seleção: o proxy vale para todos os marketplaces.',
    labels: {
      SHOPEE: 'Shopee',
      MERCADO_LIVRE: 'Mercado Livre',
      AMAZON: 'Amazon',
      SHEIN: 'Shein',
      KABUM: 'Kabum',
      MAGALU: 'Magalu',
      ALIEXPRESS: 'AliExpress',
    } as Record<ProxyMarketplace, string>,
  },

  actions: {
    save: 'Salvar',
    saving: 'Salvando…',
    discard: 'Descartar alterações',
    test: 'Testar conexão',
    testing: 'Testando…',
  },

  test: {
    title: 'Teste de conexão',
    ok: 'Conexão bem-sucedida pelo proxy.',
    latency: (ms: number) => `Latência: ${ms.toLocaleString('pt-BR')} ms.`,
    ip: (ip: string) => `IP de saída: ${ip}.`,
    failure: (error?: string) => (error
      ? `Não foi possível conectar pelo proxy: ${error}`
      : 'Não foi possível conectar pelo proxy.'),
  },

  lastSaved: (when: string) => `Salvo em ${when}`,
  neverSaved: 'Nunca salvo.',
  saved: 'Configuração salva.',

  errors: {
    loadFailed: 'Não foi possível carregar a configuração.',
    saveFailed: 'Não foi possível salvar a configuração.',
    invalid: 'A configuração foi recusada. Confira os campos marcados.',
    conflict: 'Outro administrador salvou antes. Os valores atuais foram recarregados.',
    testFailed: 'Não foi possível testar a conexão. Tente de novo.',
  },
} as const;
