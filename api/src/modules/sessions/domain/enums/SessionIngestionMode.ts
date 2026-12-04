/** Quanto a sessão sincroniza e ingere. Coluna texto `sessions.ingestionMode`. */
export enum SessionIngestionMode {
  /** Sessão completa: chat, grupos, contatos, histórico. */
  FULL = 'FULL',
  /** Só aquecimento: conversas 1:1 de texto, sem histórico, grupos, contatos nem mídia recebida. */
  WARMER = 'WARMER',
}

/** Valor desconhecido no banco = sessão completa (nunca perder mensagem por engano). */
export function parseSessionIngestionMode(value: string | null | undefined): SessionIngestionMode {
  return value === SessionIngestionMode.WARMER ? SessionIngestionMode.WARMER : SessionIngestionMode.FULL;
}
