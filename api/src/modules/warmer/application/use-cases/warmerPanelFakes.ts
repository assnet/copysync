// Dublês só para os testes dos use cases do painel do Aquecedor.
import { vi } from 'vitest';
import type { CreateAuditLogInput } from '../../../../shared/audit/IAuditLogRepository';
import type { WarmerAdminNumberRow } from '../../domain/contracts/IWarmerAdminReader';
import type { WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';
import type { WarmerDailyCounters, WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerBreakerState, WarmerNumberStatus } from '../../domain/enums/WarmerEnums';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';
import { fixtureEngineSettings } from '../../domain/services/engineSettingsFixture';
import type { WarmerActor } from './warmerActor';

/** 12h em São Paulo: longe da virada do dia. */
export const NOW = new Date('2026-12-03T15:00:00.000Z');

export const actorOf = (role: WarmerActor['role'] = 'ADMIN', tenantId = 't1'): WarmerActor => ({ tenantId, userId: 'u1', role });

export const warmerNumber = (over: Partial<WarmerNumber> = {}): WarmerNumber => ({
  id: 'n1', tenantId: 't1', sessionId: 's1', phone: '5511999990001', dedicated: false,
  status: WarmerNumberStatus.ACTIVE, pauseReason: null, enrolledAt: new Date('2026-12-01T12:00:00.000Z'),
  activeDays: 0, lastActiveDayKey: null, nextPlanAt: null, dialoguesInitiated: 0,
  breakerState: WarmerBreakerState.CLOSED, breakerUntil: null, breakerReason: null, consecutiveFailures: 0, breakerOpenedAt: null,
  healthScore: null, healthAt: null, removedAt: null, ...over,
});

export const sessionRef = (over: Partial<WarmerSessionRef> = {}): WarmerSessionRef => ({
  id: 's1', name: 'Vendas', phone: '5511999990001', status: 'CONNECTED', engine: 'baileys', dedicated: false,
  lastDisconnectedAt: null, ...over,
});

export const counters = (over: Partial<WarmerDailyCounters> = {}): WarmerDailyCounters => ({
  sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0, ...over,
});

export const engineSettings = (over: Partial<WarmerEngineSettings> = {}): WarmerEngineSettings => ({
  ...fixtureEngineSettings(), enabled: true, ...over,
});

export const settingsRepo = (settings: WarmerEngineSettings | null = engineSettings()) => ({
  get: vi.fn(async () => (settings ? { settings, updatedAt: NOW, updatedById: 'root' } : null)),
});

export const fakeAudit = () => {
  const entries: CreateAuditLogInput[] = [];
  return { entries, create: vi.fn(async (input: CreateAuditLogInput) => { entries.push(input); }) };
};

export const slotSources = (snapshot: Record<string, unknown> = { warmer_numbers: 5 }, hasProduct = true) => ({
  entitlements: { readAll: vi.fn(async () => snapshot) },
  products: { has: vi.fn(async () => hasProduct) },
});

export const fakeTerms = (accepted = true) => ({
  find: vi.fn(async (tenantId: string, noticeVersion: string) =>
    accepted ? { tenantId, noticeVersion, acceptedByUserId: 'u1', acceptedAt: NOW } : null),
  accept: vi.fn(async (input: { tenantId: string; noticeVersion: string; acceptedByUserId: string; acceptedAt: Date }) => input),
});

export const platformActor = (isSuperAdmin = true) => ({ userId: 'root', isSuperAdmin });

export const adminRow = (number: WarmerNumber = warmerNumber(), over: Partial<WarmerAdminNumberRow> = {}): WarmerAdminNumberRow => ({
  number, tenantName: 'Loja', sessionName: 'Vendas', sessionStatus: 'CONNECTED', sessionPhone: number.phone,
  ownerWorkerId: 'w1', today: counters(), openRestriction: null, ...over,
});
