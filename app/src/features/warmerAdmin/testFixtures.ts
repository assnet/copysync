import type { WarmerAdminNumber, WarmerDailyCounters, WarmerEngineSettings, WarmerExchange, WarmerRestriction } from './types';

/** Dados de exemplo dos testes das abas. */
export const counters = (over: Partial<WarmerDailyCounters> = {}): WarmerDailyCounters => ({
  sent: 12, received: 9, delivered: 11, read: 7, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 2, ...over,
});

export const adminNumber = (over: Partial<WarmerAdminNumber> = {}): WarmerAdminNumber => ({
  id: 'n1', tenantId: 't1', tenantName: 'Loja Azul', sessionId: 's1', sessionName: 'Vendas', sessionStatus: 'CONNECTED',
  phone: '5511999990001', dedicated: false, status: 'ACTIVE', state: 'WARMING', pauseReason: null, day: 4, phase: 2,
  enrolledAt: '2026-11-29T12:00:00.000Z', healthScore: 82,
  breaker: { state: 'CLOSED', reason: null, until: null, consecutiveFailures: 0 },
  ownerWorkerId: 'worker-1', nextPlanAt: null, today: counters(), openRestriction: null, ...over,
});

export const restriction = (over: Partial<WarmerRestriction> = {}): WarmerRestriction => ({
  id: 'r1', numberId: 'n1', tenantId: 't1', tenantName: 'Loja Azul', sessionName: 'Vendas', phone: '5511999990001',
  signal: 'UNDELIVERED_OUTBOUND', evidence: { windowMinutes: 180, peers: 3, undelivered: 5 },
  detectedAt: '2026-12-03T15:00:00.000Z', resolvedAt: null, resolvedByUserId: null, resolvedByName: null, resolution: null, ...over,
});

export const exchange = (over: Partial<WarmerExchange> = {}): WarmerExchange => ({
  id: 'e1',
  initiator: { numberId: 'n1', tenantName: 'Loja Azul', sessionName: 'Vendas', phone: '5511999990001' },
  responder: { numberId: 'n2', tenantName: 'Loja Verde', sessionName: 'Chip 2', phone: '5521988880002' },
  strategy: 'COVERAGE', source: 'SCRIPT', status: 'DONE', abortReason: null, turns: 4, sent: 4, received: 4,
  startedAt: '2026-12-03T15:00:00.000Z', finishedAt: '2026-12-03T15:04:30.000Z', ...over,
});

/** Iguais a `DEFAULT_ENGINE_SETTINGS` da API. */
export const engineSettings = (over: Partial<WarmerEngineSettings> = {}): WarmerEngineSettings => ({
  enabled: false,
  strategy: 'COVERAGE',
  allowSameTenantPairs: true,
  activeHours: { startMinute: 480, endMinute: 1320, weekdaysMask: 127 },
  turnsPerDialogue: [2, 8],
  delays: { readSeconds: [4, 90], replySeconds: [8, 240], typingCharsPerSecond: [3, 7], betweenDialoguesMinutes: [12, 90] },
  phases: [
    { untilDay: 3, messagesPerDay: [8, 16], newPartnersPerDay: 2, mediaPercent: 0 },
    { untilDay: 7, messagesPerDay: [16, 35], newPartnersPerDay: 4, mediaPercent: 5 },
    { untilDay: 14, messagesPerDay: [30, 60], newPartnersPerDay: 6, mediaPercent: 10 },
    { untilDay: null, messagesPerDay: [20, 45], newPartnersPerDay: 4, mediaPercent: 10 },
  ],
  maxDialoguesPerPairPerDay: 2,
  timeouts: { deliverySeconds: 600, replySeconds: 1800, sendingSeconds: 180 },
  breaker: { consecutiveFailures: 3, minDeliveryRate: 0.6, openMinutes: 360, rateLimitOpenMinutes: 720 },
  globalBreaker: { openSharePercent: 25, minNumbers: 8 },
  health: { reduceBelow: 60, pauseBelow: 30, reduceFactor: 0.5 },
  content: { aiPercent: 30, aiDialoguesPerDay: 200, maxChars: 220 },
  media: { enabled: false, maxBytes: 307_200 },
  restriction: { enabled: true, windowMinutes: 180, minUndelivered: 3, minDistinctPeers: 2, rateLimitsPerDay: 2, sendRejections: 3 },
  notifications: { enabled: false, disconnectedMinutes: 30, platformEmails: [] },
  retentionDays: 30,
  ...over,
});
