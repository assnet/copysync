import type {
  SaverAdminAccountDetail, SaverAdminAccountRow, SaverAdminOverview, SaverEngineSettings, SaverEngineSettingsResponse, SaverExtractionStatus,
} from './adminTypes';

/** Dados de exemplo dos testes das abas (formato do contrato de `/admin/saver`). */
const noStatus: Record<SaverExtractionStatus, number> = { QUEUED: 0, RUNNING: 0, DONE: 0, PARTIAL: 0, FAILED: 0, CANCELLED: 0 };

export const overview = (over: Partial<SaverAdminOverview> = {}): SaverAdminOverview => ({
  generatedAt: '2026-12-04T15:00:00.000Z',
  engine: { workerEnabled: true, extractionPaused: false, queueRunning: true },
  accounts: {
    total: 3, active: 2, inactive: 1,
    byPlan: [{ planSlug: 'SAVER_LITE', active: 1, inactive: 1 }, { planSlug: 'SAVER_MAX', active: 1, inactive: 0 }],
    bySource: [{ source: 'ADMIN', active: 1, inactive: 0 }, { source: 'BILLING', active: 1, inactive: 1 }],
  },
  groups: { active: 42, removed: 3 },
  contacts: { total: 2145 },
  queue: { ready: 2, waiting: 1, running: 1, failedLast24h: 0 },
  pausedSessions: { total: 1, byReason: [{ reason: 'ENGINE_RATE_LIMITED', count: 1 }], nextResumeAt: '2026-12-04T15:10:00.000Z' },
  extractionsByDay: [
    { day: '2026-12-03', total: 5, byStatus: { ...noStatus, DONE: 4, FAILED: 1 } },
    { day: '2026-12-04', total: 3, byStatus: { ...noStatus, DONE: 2, RUNNING: 1 } },
  ],
  exportsByDay: [{ day: '2026-12-03', tenant: 0, platform: 0 }, { day: '2026-12-04', tenant: 2, platform: 1 }],
  ...over,
});

export const account = (over: Partial<SaverAdminAccountRow> = {}): SaverAdminAccountRow => ({
  id: 't1', tenantId: 't1', name: 'Loja Azul', slug: 'loja-azul', tenantStatus: 'ACTIVE',
  product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN', expiresAt: null, inactiveSince: null, updatedAt: '2026-12-01T12:00:00.000Z' },
  usage: { groups: { used: 7, limit: 50 }, contacts: { used: null, limit: 50_000 }, scansLast24h: { used: 3, limit: 100 } },
  autoRefreshEnabled: true,
  sessions: { total: 2, connected: 1 },
  lastExtractionAt: '2026-12-03T22:10:00.000Z',
  ...over,
});

export const accountDetail = (over: Partial<SaverAdminAccountDetail> = {}): SaverAdminAccountDetail => {
  const { id: _id, ...row } = account();
  const base = { ...row, usage: { ...row.usage, contacts: { used: 1830, limit: 50_000 } } };
  return {
    ...base,
    contactsUnavailable: false,
    planLimits: [
      { planSlug: 'SAVER_LITE', groups: 10, contacts: 10_000, groupScansPerDay: 20, autoRefreshEnabled: false },
      { planSlug: 'SAVER_PRO', groups: 50, contacts: 50_000, groupScansPerDay: 100, autoRefreshEnabled: true },
      { planSlug: 'SAVER_MAX', groups: null, contacts: null, groupScansPerDay: 500, autoRefreshEnabled: true },
    ],
    affiliatePlanSlug: null, queue: { pending: 0, failedLast24h: 0 }, pausedSessions: 0, recentExtractions: [], ...over,
  };
};

/** Iguais aos padrões da API. */
export const engineSettings = (over: Partial<SaverEngineSettings> = {}): SaverEngineSettings => ({
  extractionPaused: false, scanGapSeconds: [3, 5], pauseMinutes: 15, maxAttempts: 3, backoffBaseSeconds: 30, itemMaxAgeHours: 24,
  contactsAlertThreshold: 500_000, ...over,
});

export const settingsView = (over: Partial<SaverEngineSettingsResponse> = {}): SaverEngineSettingsResponse => ({
  settings: engineSettings(),
  defaults: engineSettings(),
  ranges: {
    scanGapSeconds: { min: 2, max: 600 }, pauseMinutes: { min: 5, max: 1440 }, maxAttempts: { min: 1, max: 10 },
    backoffBaseSeconds: { min: 10, max: 3600 }, itemMaxAgeHours: { min: 1, max: 168 }, contactsAlertThreshold: { min: 1000, max: 100_000_000 },
  },
  updatedAt: '2026-12-03T12:00:00.000Z',
  updatedById: 'u1',
  ...over,
});
