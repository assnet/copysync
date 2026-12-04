import type { WarmerAdminNumber, WarmerDailyCounters, WarmerExchange, WarmerRestriction } from './types';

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
  detectedAt: '2026-12-03T15:00:00.000Z', resolvedAt: null, resolvedByUserId: null, resolution: null, ...over,
});

export const exchange = (over: Partial<WarmerExchange> = {}): WarmerExchange => ({
  id: 'e1',
  initiator: { numberId: 'n1', tenantName: 'Loja Azul', sessionName: 'Vendas', phone: '5511999990001' },
  responder: { numberId: 'n2', tenantName: 'Loja Verde', sessionName: 'Chip 2', phone: '5521988880002' },
  strategy: 'COVERAGE', source: 'SCRIPT', status: 'DONE', abortReason: null, turns: 4, sent: 4, received: 4,
  startedAt: '2026-12-03T15:00:00.000Z', finishedAt: '2026-12-03T15:04:30.000Z', ...over,
});
