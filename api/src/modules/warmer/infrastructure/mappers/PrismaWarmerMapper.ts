import type {
  WarmerDialogue as PrismaWarmerDialogue,
  WarmerMediaAsset as PrismaWarmerMediaAsset,
  WarmerMessage as PrismaWarmerMessage,
  WarmerNumber as PrismaWarmerNumber,
  WarmerNumberDaily as PrismaWarmerNumberDaily,
  WarmerRestrictionEvent as PrismaWarmerRestrictionEvent,
  WarmerScript as PrismaWarmerScript,
} from '@prisma/client';
import type {
  WarmerDailyCounters,
  WarmerDialogue,
  WarmerMediaAsset,
  WarmerMediaKind,
  WarmerMessage,
  WarmerNumber,
  WarmerNumberDaily,
  WarmerRestrictionEvent,
  WarmerScript,
} from '../../domain/entities/WarmerEntities';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerDialogueSource,
  WarmerDialogueStatus,
  WarmerMessageKind,
  WarmerMessageStatus,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionResolution,
  WarmerRestrictionSignal,
  WarmerStrategy,
} from '../../domain/enums/WarmerEnums';
import type { RestrictionEvidence } from '../../domain/services/restrictionDetector';

function known<T extends string>(values: Record<string, T>, value: string | null): T | null {
  return value !== null && (Object.values(values) as string[]).includes(value) ? (value as T) : null;
}

/** Roteiro com formato quebrado vira lista vazia: nunca sai conversa a partir dele. */
function scriptTurns(value: unknown): string[][] {
  const ok =
    Array.isArray(value) &&
    value.every((turn) => Array.isArray(turn) && turn.length > 0 && turn.every((text) => typeof text === 'string'));
  return ok ? (value as string[][]) : [];
}

/** Prisma ↔ domínio do Aquecedor. Colunas de estado são texto: valor desconhecido cai no estado que NÃO envia. */
export const PrismaWarmerMapper = {
  number(row: PrismaWarmerNumber): WarmerNumber {
    return {
      id: row.id,
      tenantId: row.tenantId,
      sessionId: row.sessionId,
      phone: row.phone,
      dedicated: row.dedicated,
      status: known(WarmerNumberStatus, row.status) ?? WarmerNumberStatus.PAUSED,
      pauseReason: known(WarmerPauseReason, row.pauseReason),
      enrolledAt: row.enrolledAt,
      activeDays: row.activeDays,
      lastActiveDayKey: row.lastActiveDayKey,
      nextPlanAt: row.nextPlanAt,
      dialoguesInitiated: row.dialoguesInitiated,
      breakerState: known(WarmerBreakerState, row.breakerState) ?? WarmerBreakerState.OPEN,
      breakerUntil: row.breakerUntil,
      breakerReason: row.breakerReason,
      breakerOpenedAt: row.breakerOpenedAt,
      consecutiveFailures: row.consecutiveFailures,
      healthScore: row.healthScore,
      healthAt: row.healthAt,
      removedAt: row.removedAt,
    };
  },

  dialogue(row: PrismaWarmerDialogue): WarmerDialogue {
    return {
      id: row.id,
      pairId: row.pairId,
      initiatorId: row.initiatorId,
      responderId: row.responderId,
      strategy: known(WarmerStrategy, row.strategy) ?? WarmerStrategy.COVERAGE,
      source: known(WarmerDialogueSource, row.source) ?? WarmerDialogueSource.SCRIPT,
      scriptId: row.scriptId,
      turns: row.turns,
      status: known(WarmerDialogueStatus, row.status) ?? WarmerDialogueStatus.ABORTED,
      abortReason: known(WarmerAbortReason, row.abortReason),
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
    };
  },

  message(row: PrismaWarmerMessage): WarmerMessage {
    return {
      id: row.id,
      dialogueId: row.dialogueId,
      turn: row.turn,
      senderId: row.senderId,
      recipientId: row.recipientId,
      senderSessionId: row.senderSessionId,
      recipientSessionId: row.recipientSessionId,
      kind: known(WarmerMessageKind, row.kind) ?? WarmerMessageKind.TEXT,
      body: row.body,
      mediaAssetId: row.mediaAssetId,
      status: known(WarmerMessageStatus, row.status) ?? WarmerMessageStatus.SKIPPED,
      dueAt: row.dueAt,
      typingMs: row.typingMs,
      claimToken: row.claimToken,
      claimedAt: row.claimedAt,
      externalMessageId: row.externalMessageId,
      inboundExternalId: row.inboundExternalId,
      sentAt: row.sentAt,
      deliveredAt: row.deliveredAt,
      receivedAt: row.receivedAt,
      readDueAt: row.readDueAt,
      readAt: row.readAt,
      errorCode: row.errorCode,
      createdAt: row.createdAt,
    };
  },

  counters(row: WarmerDailyCounters): WarmerDailyCounters {
    return {
      sent: row.sent,
      received: row.received,
      delivered: row.delivered,
      read: row.read,
      failed: row.failed,
      rateLimited: row.rateLimited,
      disconnects: row.disconnects,
      newPartners: row.newPartners,
    };
  },

  daily(row: PrismaWarmerNumberDaily): WarmerNumberDaily {
    return { ...PrismaWarmerMapper.counters(row), numberId: row.numberId, dayKey: row.dayKey, healthScore: row.healthScore };
  },

  script(row: PrismaWarmerScript): WarmerScript {
    return {
      id: row.id,
      title: row.title,
      turns: scriptTurns(row.turns),
      enabled: row.enabled,
      updatedById: row.updatedById,
      updatedAt: row.updatedAt,
    };
  },

  mediaAsset(row: PrismaWarmerMediaAsset): WarmerMediaAsset {
    return {
      id: row.id,
      kind: row.kind as WarmerMediaKind,
      storageKey: row.storageKey,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      sha256: row.sha256,
      enabled: row.enabled,
      createdById: row.createdById,
      createdAt: row.createdAt,
    };
  },

  restrictionEvent(row: PrismaWarmerRestrictionEvent): WarmerRestrictionEvent {
    return {
      id: row.id,
      numberId: row.numberId,
      tenantId: row.tenantId,
      signal: row.signal as WarmerRestrictionSignal,
      evidence: (row.evidence ?? {}) as RestrictionEvidence,
      detectedAt: row.detectedAt,
      resolvedAt: row.resolvedAt,
      resolvedByUserId: row.resolvedByUserId,
      resolution: known(WarmerRestrictionResolution, row.resolution),
    };
  },
};
