import type { WarmerAdminNumberDTO } from '../../application/use-cases/warmerAdminView';
import type { WarmerExchangeMapDTO, WarmerMapNodeDTO } from '../../application/use-cases/GetWarmerExchangeMapUseCase';
import type { WarmerEngineSettingsDTO } from '../../application/use-cases/WarmerEngineSettingsUseCases';
import type { WarmerMediaAssetView } from '../../application/use-cases/WarmerMediaAssetUseCases';
import type { WarmerExchangeRow } from '../../domain/contracts/IWarmerAdminReader';
import type { WarmerRestrictionRow } from '../../domain/contracts/IWarmerRestrictionEventRepository';
import type { WarmerMessage, WarmerScript } from '../../domain/entities/WarmerEntities';

const iso = (at: Date | null): string | null => at?.toISOString() ?? null;

const restriction = (r: WarmerAdminNumberDTO['openRestriction']) => r && { signal: r.signal, detectedAt: r.detectedAt.toISOString() };

/** Respostas de `/admin/warmer/*` (só super admin). */
export const WarmerAdminPresenter = {
  number(row: WarmerAdminNumberDTO) {
    const { number: n } = row;
    return {
      id: n.id,
      tenantId: n.tenantId,
      tenantName: row.tenantName,
      sessionId: n.sessionId,
      sessionName: row.sessionName,
      sessionStatus: row.sessionStatus,
      phone: n.phone,
      dedicated: n.dedicated,
      status: n.status,
      state: row.state,
      pauseReason: n.status === 'PAUSED' ? n.pauseReason : null,
      day: row.day,
      phase: row.phase,
      enrolledAt: n.enrolledAt.toISOString(),
      healthScore: n.healthScore,
      breaker: { state: n.breakerState, reason: n.breakerReason, until: iso(n.breakerUntil), consecutiveFailures: n.consecutiveFailures },
      ownerWorkerId: row.ownerWorkerId,
      nextPlanAt: iso(n.nextPlanAt),
      today: row.today,
      openRestriction: restriction(row.openRestriction),
    };
  },

  exchange({ dialogue: d, initiator, responder, sent, received }: WarmerExchangeRow) {
    return {
      id: d.id,
      initiator,
      responder,
      strategy: d.strategy,
      source: d.source,
      status: d.status,
      abortReason: d.abortReason,
      turns: d.turns,
      sent,
      received,
      startedAt: d.startedAt.toISOString(),
      finishedAt: iso(d.finishedAt),
    };
  },

  exchangeDetail(exchange: WarmerExchangeRow & { messages: WarmerMessage[] }) {
    return {
      ...WarmerAdminPresenter.exchange(exchange),
      messages: exchange.messages.map((m) => ({
        id: m.id,
        turn: m.turn,
        senderId: m.senderId,
        recipientId: m.recipientId,
        kind: m.kind,
        body: m.body,
        status: m.status,
        dueAt: iso(m.dueAt),
        sentAt: iso(m.sentAt),
        deliveredAt: iso(m.deliveredAt),
        receivedAt: iso(m.receivedAt),
        readAt: iso(m.readAt),
        errorCode: m.errorCode,
      })),
    };
  },

  restriction(r: WarmerRestrictionRow) {
    return {
      id: r.id,
      numberId: r.numberId,
      tenantId: r.tenantId,
      tenantName: r.tenantName,
      sessionName: r.sessionName,
      phone: r.phone,
      signal: r.signal,
      evidence: r.evidence,
      detectedAt: r.detectedAt.toISOString(),
      resolvedAt: iso(r.resolvedAt),
      resolvedByUserId: r.resolvedByUserId,
      resolvedByName: r.resolvedByName,
      resolution: r.resolution,
    };
  },

  mapNode(row: WarmerMapNodeDTO) {
    const { number: n } = row;
    return {
      id: n.id,
      tenantId: n.tenantId,
      tenantName: row.tenantName,
      sessionName: row.sessionName,
      phone: n.phone,
      dedicated: n.dedicated,
      state: row.state,
      pauseReason: n.status === 'PAUSED' ? n.pauseReason : null,
      day: row.day,
      phase: row.phase,
      healthScore: n.healthScore,
      ownerWorkerId: row.ownerWorkerId,
      restriction: restriction(row.openRestriction),
      ...row.stats,
      failed: row.failed,
    };
  },

  map({ nodes, from, to, ...map }: WarmerExchangeMapDTO) {
    return { ...map, from: from.toISOString(), to: to.toISOString(), nodes: nodes.map(WarmerAdminPresenter.mapNode) };
  },

  settings(dto: WarmerEngineSettingsDTO) {
    return { ...dto, updatedAt: iso(dto.updatedAt) };
  },

  script(s: WarmerScript) {
    return { id: s.id, title: s.title, turns: s.turns, enabled: s.enabled, updatedById: s.updatedById, updatedAt: s.updatedAt.toISOString() };
  },

  media(a: WarmerMediaAssetView) {
    return {
      id: a.id, kind: a.kind, url: a.url, mimeType: a.mimeType, sizeBytes: a.sizeBytes, enabled: a.enabled, createdAt: a.createdAt.toISOString(),
    };
  },
};
