/*
 * Leituras do painel do super admin (visão geral e contas). Só contas, contagens e datas: nenhuma linha de contato
 * passa por aqui. Fora do escopo de tenant de propósito (plataforma); quem chama é sempre super admin.
 */

export interface SaverAdminProductCount {
  status: string;
  planSlug: string | null;
  source: string;
  count: number;
}

export interface SaverAdminDayCount {
  /** `YYYY-MM-DD` no fuso pedido. */
  day: string;
  /** Estado da extração ou ação de auditoria. */
  key: string;
  count: number;
}

export interface SaverAdminOverviewRead {
  products: SaverAdminProductCount[];
  groups: { active: number; removed: number };
  queue: { ready: number; waiting: number; running: number; failedLast24h: number };
  pausedSessions: { reason: string; count: number }[];
  nextResumeAt: Date | null;
  extractionsByDay: SaverAdminDayCount[];
  exportsByDay: SaverAdminDayCount[];
}

export interface SaverAdminOverviewInput {
  now: Date;
  /** Início da janela das séries por dia. */
  since: Date;
  /** Fuso IANA dos dias. */
  timeZone: string;
}

export interface SaverAdminAccountFilter {
  planSlug: string | null;
  status: 'ACTIVE' | 'INACTIVE' | null;
  /** Trecho do nome ou do slug. */
  search: string | null;
}

/** Chave keyset da lista de contas (ordem: nome, id). */
export interface SaverAdminAccountKey {
  name: string;
  id: string;
}

export interface SaverAdminAccountProduct {
  status: string;
  planSlug: string | null;
  source: string;
  expiresAt: Date | null;
  inactiveSince: Date | null;
  updatedAt: Date;
}

export interface SaverAdminAccountRow {
  tenantId: string;
  name: string;
  slug: string;
  tenantStatus: string;
  /** `Tenant.planSlug` (plano de Afiliados). */
  affiliatePlanSlug: string | null;
  /** null = conta sem linha `SAVER` (só no detalhe). */
  product: SaverAdminAccountProduct | null;
  groupsUsed: number;
  /** null = não calculado (lista) ou leitura que passou do tempo máximo (detalhe, com `contactsUnavailable`). */
  contactsUsed: number | null;
  scansLast24h: number;
  sessionsTotal: number;
  sessionsConnected: number;
  lastExtractionAt: Date | null;
  /** Snapshot das chaves `saver_*` da conta (ausente = 0, `null` = ilimitado; ver `saverLimits.ts`). */
  entitlements: Record<string, unknown>;
}

export interface SaverAdminExtractionRow {
  id: string;
  status: string;
  trigger: string;
  totalGroups: number;
  doneGroups: number;
  failedGroups: number;
  membersFound: number;
  newContacts: number;
  createdAt: Date;
  finishedAt: Date | null;
}

export interface SaverAdminAccountDetailRow extends SaverAdminAccountRow {
  /** A contagem de contatos passou do tempo máximo: `contactsUsed` vem null e o resto da conta segue. */
  contactsUnavailable: boolean;
  queuePending: number;
  queueFailedLast24h: number;
  pausedSessions: number;
  recentExtractions: SaverAdminExtractionRow[];
}

export interface ISaverAdminReader {
  /** Passou do tempo máximo: `SaverAdminReadUnavailableError`. */
  overview(input: SaverAdminOverviewInput): Promise<SaverAdminOverviewRead>;
  /** Contas com linha `SAVER`, por nome; `limit` linhas depois de `after`. Nunca conta contatos (`contactsUsed: null`). */
  listAccounts(filter: SaverAdminAccountFilter, after: SaverAdminAccountKey | null, limit: number, now: Date): Promise<SaverAdminAccountRow[]>;
  /** Qualquer conta, com ou sem o produto; null = conta inexistente. */
  findAccount(tenantId: string, now: Date, recentExtractions: number): Promise<SaverAdminAccountDetailRow | null>;
  /** Chaves `saver_*` (e as `extraKeys` pedidas) gravadas no preset de cada plano (`plan_entitlement_presets`, o que a concessão aplica). */
  planPresets(planSlugs: readonly string[], extraKeys?: readonly string[]): Promise<Record<string, Record<string, unknown>>>;
}
