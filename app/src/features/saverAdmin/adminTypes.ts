/** Contrato das rotas novas de `/admin/saver` (visão geral, contas, liberação e motor). Datas em ISO. */
export type SaverPlanSlug = 'SAVER_LITE' | 'SAVER_PRO' | 'SAVER_MAX';
export type SaverExtractionStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
export type SaverProductSource = 'ADMIN' | 'BILLING';
export type SaverTenantStatus = 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type SaverProductStatus = 'ACTIVE' | 'INACTIVE';

export interface SaverExtractionDay {
  /** `YYYY-MM-DD` no fuso de Brasília. */
  day: string;
  total: number;
  byStatus: Record<SaverExtractionStatus, number>;
}

export interface SaverExportDay {
  day: string;
  /** Exportações feitas pelas contas. */
  tenant: number;
  /** Exportações da base da plataforma (super admin). */
  platform: number;
}

export interface SaverAdminOverview {
  generatedAt: string;
  engine: { workerEnabled: boolean; extractionPaused: boolean; queueRunning: boolean };
  accounts: {
    total: number;
    active: number;
    inactive: number;
    byPlan: { planSlug: string | null; active: number; inactive: number }[];
    bySource: { source: SaverProductSource; active: number; inactive: number }[];
  };
  groups: { active: number; removed: number };
  contacts: { total: number };
  queue: { ready: number; waiting: number; running: number; failedLast24h: number };
  pausedSessions: { total: number; byReason: { reason: string; count: number }[]; nextResumeAt: string | null };
  extractionsByDay: SaverExtractionDay[];
  exportsByDay: SaverExportDay[];
}

/** `limit: null` = ilimitado. */
export interface SaverUsage {
  used: number;
  limit: number | null;
}

export interface SaverAccountProduct {
  status: SaverProductStatus;
  planSlug: string | null;
  /** `ADMIN` = liberado pelo suporte; `BILLING` = cobrança. */
  source: SaverProductSource;
  expiresAt: string | null;
  inactiveSince: string | null;
  updatedAt: string;
}

export interface SaverAdminAccount {
  tenantId: string;
  name: string;
  slug: string;
  tenantStatus: SaverTenantStatus;
  /** `null` só no detalhe: a conta nunca teve o Saver. */
  product: SaverAccountProduct | null;
  /** `contacts.used` nulo = não calculado: sempre na lista; no detalhe, só com `contactsUnavailable`. */
  usage: { groups: SaverUsage; contacts: SaverContactsUsage; scansLast24h: SaverUsage };
  autoRefreshEnabled: boolean;
  sessions: { total: number; connected: number };
  lastExtractionAt: string | null;
}

export interface SaverContactsUsage {
  used: number | null;
  limit: number | null;
}

/** Limites que o plano dá hoje (preset gravado na API, editável em `/admin/plan-entitlements`). `null` = sem limite. */
export interface SaverPlanLimits {
  planSlug: string;
  groups: number | null;
  contacts: number | null;
  groupScansPerDay: number | null;
  autoRefreshEnabled: boolean;
}

/** Linha da lista: `id` = `tenantId`, que é a chave das listas por cursor. */
export type SaverAdminAccountRow = SaverAdminAccount & { id: string };

export interface SaverAdminAccountsPage {
  items: SaverAdminAccountRow[];
  nextCursor: string | null;
}

export interface SaverAccountFilters {
  search: string;
  plan: SaverPlanSlug | '';
  status: SaverProductStatus | '';
}

export interface SaverAdminAccountDetail extends SaverAdminAccount {
  /** A contagem de contatos passou do tempo máximo; o resto da conta é válido. */
  contactsUnavailable: boolean;
  /** LITE, PRO, MAX. */
  planLimits: SaverPlanLimits[];
  affiliatePlanSlug: string | null;
  queue: { pending: number; failedLast24h: number };
  pausedSessions: number;
  recentExtractions: {
    id: string;
    status: SaverExtractionStatus;
    trigger: 'MANUAL' | 'AUTO';
    totalGroups: number;
    doneGroups: number;
    failedGroups: number;
    membersFound: number;
    newContacts: number;
    createdAt: string;
    finishedAt: string | null;
  }[];
}

export interface SaverTenantMatch {
  id: string;
  name: string;
  slug: string;
  status: SaverTenantStatus;
  productActive: boolean;
  planSlug: string | null;
}

export interface SaverEngineSettings {
  extractionPaused: boolean;
  scanGapSeconds: [number, number];
  pauseMinutes: number;
  maxAttempts: number;
  backoffBaseSeconds: number;
  itemMaxAgeHours: number;
  contactsAlertThreshold: number;
}

export type SaverSettingsNumberKey = 'pauseMinutes' | 'maxAttempts' | 'backoffBaseSeconds' | 'itemMaxAgeHours' | 'contactsAlertThreshold';
export type SaverSettingsRanges = Record<SaverSettingsNumberKey | 'scanGapSeconds', { min: number; max: number }>;

export interface SaverEngineSettingsResponse {
  settings: SaverEngineSettings;
  defaults: SaverEngineSettings;
  ranges: SaverSettingsRanges;
  /** `null` = nunca gravada (valem os padrões). */
  updatedAt: string | null;
  updatedById: string | null;
}
