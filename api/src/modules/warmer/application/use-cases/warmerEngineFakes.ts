import type { CreateAuditLogInput } from '../../../../shared/audit/IAuditLogRepository';
import { SessionNotConnectedError } from '../../../../shared/errors/internal/SessionErrors';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerSettingsConflictError } from '../../../../shared/errors/internal/WarmerErrors';
import type { IMessagingEngine } from '../../../messaging/domain/contracts/IMessagingEngine';
import type { CreateWarmerDialogueInput, WarmerAbortedDialogue } from '../../domain/contracts/IWarmerDialogueRepository';
import type {
  ConfirmWarmerReceivedInput,
  ConfirmWarmerSentInput,
  FailWarmerSendInput,
  FindWarmerInboundInput,
  RejectWarmerSentInput,
  WarmerReceiptInput,
  WarmerReceivedOutcome,
  WarmerSendJob,
} from '../../domain/contracts/IWarmerMessageQueue';
import type { WarmerBreakerOutcome, WarmerBreakerTransition } from '../../domain/contracts/IWarmerNumberRepository';
import type {
  WarmerDailyCounters,
  WarmerDialogue,
  WarmerMediaAsset,
  WarmerMessage,
  WarmerNumber,
  WarmerRestrictionEvent,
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
} from '../../domain/enums/WarmerEnums';
import { CLOSED_BREAKER } from '../../domain/services/circuitBreaker';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';
import { fixtureEngineSettings } from '../../domain/services/engineSettingsFixture';
import type { ComposeWarmerDialogueInput, WarmerDialogueContentResult } from '../ports/IWarmerDialogueContent';
import type { WarmerNotificationRequest } from '../ports/IWarmerNotificationTrigger';
import { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';

/** 2026-12-07 é segunda-feira; 15:00Z = meio-dia em Brasília, dentro da janela padrão. */
export const NOON = new Date('2026-12-07T15:00:00.000Z');
export const NIGHT = new Date('2026-12-08T03:00:00.000Z');
export const DAY = '2026-12-07';

export const addSeconds = (at: Date, seconds: number) => new Date(at.getTime() + seconds * 1_000);

export const silentLog = { info: () => undefined, warn: () => undefined, error: () => undefined };

const ZERO: WarmerDailyCounters = { sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0 };
const { ACTIVE, PAUSED, REMOVED } = WarmerNumberStatus;

export interface FakeSession {
  id: string;
  tenantId: string;
  status: string;
  ownerWorkerId: string;
  connectedAt: Date;
  disconnectedAt: Date | null;
}

const later = (a: Date | null, b: Date) => (a && a > b ? a : b);

/**
 * "Banco" do motor em memória, com as mesmas promessas dos contratos (claim único, idempotência, contadores uma vez por
 * mensagem). Os fakes devolvem cópias: use case que mutar o que leu não altera o estado.
 */
export class WarmerWorld {
  now = NOON;
  settings: WarmerEngineSettings = fixtureEngineSettings({ enabled: true });
  settingsUpdatedAt = new Date(0);
  numbers = new Map<string, WarmerNumber>();
  sessions = new Map<string, FakeSession>();
  dialogues: WarmerDialogue[] = [];
  messages: WarmerMessage[] = [];
  days = new Map<string, WarmerDailyCounters>();
  events: WarmerRestrictionEvent[] = [];
  audits: CreateAuditLogInput[] = [];
  notices: WarmerNotificationRequest[] = [];
  assets = new Map<string, WarmerMediaAsset>();
  /** Contas sem produto; `limits` = `warmer_numbers` da conta (padrão 15). */
  withoutProduct = new Set<string>();
  limits = new Map<string, number>();
  private sequence = 0;

  id(prefix: string): string {
    this.sequence += 1;
    return `${prefix}${this.sequence}`;
  }

  addNumber(id: string, over: Partial<WarmerNumber> & { worker?: string } = {}): WarmerNumber {
    const { worker = 'w1', ...fields } = over;
    const sessionId = `s-${id}`;
    const number: WarmerNumber = {
      ...CLOSED_BREAKER,
      id,
      tenantId: `t-${id}`,
      sessionId,
      phone: `55119000${id.padStart(5, '0')}`,
      dedicated: false,
      status: ACTIVE,
      pauseReason: null,
      enrolledAt: new Date(this.now.getTime() - 3_600_000),
      activeDays: 0,
      lastActiveDayKey: null,
      nextPlanAt: null,
      dialoguesInitiated: 0,
      breakerOpenedAt: null,
      healthScore: null,
      healthAt: null,
      removedAt: null,
      ...fields,
    };
    this.numbers.set(id, number);
    this.sessions.set(sessionId, {
      id: sessionId, tenantId: number.tenantId, status: 'CONNECTED', ownerWorkerId: worker, connectedAt: new Date(0), disconnectedAt: null,
    });
    return number;
  }

  number(id: string): WarmerNumber {
    return this.numbers.get(id)!;
  }

  sessionOf(numberId: string): FakeSession {
    return this.sessions.get(this.number(numberId).sessionId)!;
  }

  day(numberId: string, dayKey = DAY): WarmerDailyCounters {
    return this.days.get(`${numberId}:${dayKey}`) ?? ZERO;
  }

  bump(numberId: string, dayKey: string, delta: Partial<WarmerDailyCounters>): void {
    const next = { ...this.day(numberId, dayKey) };
    for (const key of Object.keys(delta) as (keyof WarmerDailyCounters)[]) next[key] += delta[key] ?? 0;
    this.days.set(`${numberId}:${dayKey}`, next);
  }

  isLive(numberId: string, workerId?: string): boolean {
    const session = this.sessionOf(numberId);
    return session.status === 'CONNECTED' && (workerId === undefined || session.ownerWorkerId === workerId);
  }

  runningOf(numberId: string): WarmerDialogue[] {
    return this.dialogues.filter(
      (d) => d.status === WarmerDialogueStatus.RUNNING && (d.initiatorId === numberId || d.responderId === numberId),
    );
  }

  applyBreaker(numberId: string, now: Date, transition: WarmerBreakerTransition): WarmerBreakerOutcome {
    const number = this.number(numberId);
    const { breakerState, breakerUntil, breakerReason, consecutiveFailures } = number;
    const current = { breakerState, breakerUntil, breakerReason, consecutiveFailures };
    const next = transition(current);
    const opened = next !== current && next.breakerState === WarmerBreakerState.OPEN && breakerState !== WarmerBreakerState.OPEN;
    Object.assign(number, next, opened ? { breakerOpenedAt: now } : {});
    return { number: { ...number }, opened };
  }

  abort(dialogues: WarmerDialogue[], reason: WarmerAbortReason, now: Date, nextPlanAt: Date | null): WarmerAbortedDialogue[] {
    return dialogues.map((d) => {
      const turns = this.messages.filter((m) => m.dialogueId === d.id);
      const stopped = turns.filter((m) => m.status !== WarmerMessageStatus.PLANNED).at(-1);
      const stoppedAt = stopped
        ? { senderId: stopped.senderId, recipientId: stopped.recipientId, messageId: stopped.id, status: stopped.status }
        : null;
      Object.assign(d, { status: WarmerDialogueStatus.ABORTED, abortReason: reason, finishedAt: now });
      for (const m of turns) {
        if (m.status === WarmerMessageStatus.PLANNED || m.status === WarmerMessageStatus.DUE) m.status = WarmerMessageStatus.SKIPPED;
      }
      if (nextPlanAt) {
        for (const id of [d.initiatorId, d.responderId]) this.number(id).nextPlanAt = later(this.number(id).nextPlanAt, nextPlanAt);
      }
      return { dialogueId: d.id, reason, initiatorId: d.initiatorId, responderId: d.responderId, stoppedAt };
    });
  }

  /** Conversa pronta, com o 1º turno vencendo agora. */
  openDialogue(initiatorId: string, responderId: string, turns = 2, over: Partial<WarmerMessage> = {}): WarmerMessage[] {
    const dialogue = this.createDialogue({
      initiatorId,
      responderId,
      strategy: this.settings.strategy,
      source: WarmerDialogueSource.SCRIPT,
      scriptId: null,
      turns: Array.from({ length: turns }, (_, i) => ({ kind: WarmerMessageKind.TEXT, body: `turno ${i}`, mediaAssetId: null, typingMs: 1_000 })),
      firstDueAt: this.now,
      now: this.now,
      dayKey: DAY,
    });
    const messages = this.messages.filter((m) => m.dialogueId === dialogue!.id);
    Object.assign(messages[0]!, over);
    return messages;
  }

  createDialogue(input: CreateWarmerDialogueInput): WarmerDialogue | null {
    const sides = [this.number(input.initiatorId), this.number(input.responderId)];
    if (sides.some((n) => n.status !== ACTIVE || n.breakerState === WarmerBreakerState.OPEN || this.runningOf(n.id).length > 0)) return null;
    const [low, high] = [input.initiatorId, input.responderId].sort();
    const pairId = `${low}|${high}`;
    if (!this.dialogues.some((d) => d.pairId === pairId)) {
      for (const n of sides) this.bump(n.id, input.dayKey, { newPartners: 1 });
    }
    const dialogue: WarmerDialogue = {
      id: this.id('d'), pairId, initiatorId: input.initiatorId, responderId: input.responderId, strategy: input.strategy,
      source: input.source, scriptId: input.scriptId, turns: input.turns.length, status: WarmerDialogueStatus.RUNNING,
      abortReason: null, startedAt: input.now, finishedAt: null,
    };
    this.dialogues.push(dialogue);
    sides[0]!.dialoguesInitiated += 1;
    input.turns.forEach((turn, i) => {
      const [sender, recipient] = i % 2 === 0 ? sides : [...sides].reverse();
      this.messages.push({
        id: this.id('m'), dialogueId: dialogue.id, turn: i, senderId: sender!.id, recipientId: recipient!.id,
        senderSessionId: sender!.sessionId, recipientSessionId: recipient!.sessionId, ...turn,
        status: i === 0 ? WarmerMessageStatus.DUE : WarmerMessageStatus.PLANNED, dueAt: i === 0 ? input.firstDueAt : null,
        claimToken: null, claimedAt: null, externalMessageId: null, inboundExternalId: null, sentAt: null, deliveredAt: null,
        receivedAt: null, readDueAt: null, readAt: null, errorCode: null, createdAt: input.now,
      });
    });
    return { ...dialogue };
  }
}

const isSent = (m: WarmerMessage) => m.status === WarmerMessageStatus.SENT;
const arrived = (m: WarmerMessage) => Boolean(m.receivedAt ?? m.deliveredAt ?? m.readAt);

export function settingsFake(world: WarmerWorld) {
  return {
    provider: { current: () => world.settings, refresh: async () => undefined },
    store: {
      get: async () => ({ settings: structuredClone(world.settings), updatedAt: world.settingsUpdatedAt, updatedById: null }),
      save: async (settings: WarmerEngineSettings, actorId: string | null, expected: Date | null) => {
        if (expected?.getTime() !== world.settingsUpdatedAt.getTime()) throw new WarmerSettingsConflictError();
        world.settings = settings;
        world.settingsUpdatedAt = world.now;
        return { settings, updatedAt: world.now, updatedById: actorId };
      },
    },
  };
}

export function numbersFake(world: WarmerWorld) {
  const all = () => [...world.numbers.values()];
  const activeOf = (tenantId: string) =>
    all()
      .filter((n) => n.tenantId === tenantId && n.status === ACTIVE)
      .sort((a, b) => a.enrolledAt.getTime() - b.enrolledAt.getTime());
  const pause = (n: WarmerNumber, reason: WarmerPauseReason, abortReason: WarmerAbortReason, now: Date, nextPlanAt: Date | null) => {
    world.abort(world.runningOf(n.id), abortReason, now, nextPlanAt);
    return { ...Object.assign(n, { status: PAUSED, pauseReason: reason }) };
  };
  return {
    findBySession: async (sessionId: string) => {
      const found = all().find((n) => n.sessionId === sessionId && n.status !== REMOVED);
      return found ? { ...found } : null;
    },
    updateBreaker: async (numberId: string, now: Date, transition: WarmerBreakerTransition) =>
      world.numbers.has(numberId) && world.number(numberId).status !== REMOVED ? world.applyBreaker(numberId, now, transition) : null,
    listPlannable: async (now: Date, dayKey: string) =>
      all()
        .filter(
          (n) =>
            n.status === ACTIVE && world.isLive(n.id) && (!n.nextPlanAt || n.nextPlanAt <= now) && world.runningOf(n.id).length === 0 &&
            (n.breakerState !== WarmerBreakerState.OPEN || (n.breakerUntil !== null && n.breakerUntil <= now)),
        )
        .map((n) => ({ ...n, ownerWorkerId: world.sessionOf(n.id).ownerWorkerId, today: world.day(n.id, dayKey) })),
    listActive: async () => all().filter((n) => n.status === ACTIVE).map((n) => ({ ...n })),
    listTenantsWithActive: async () => [...new Set(all().filter((n) => n.status === ACTIVE).map((n) => n.tenantId))],
    listPausedByPlanLimit: async () =>
      all()
        .filter((n) => n.status === PAUSED && n.pauseReason === WarmerPauseReason.PLAN_LIMIT)
        .sort((a, b) => a.enrolledAt.getTime() - b.enrolledAt.getTime())
        .map((n) => ({ ...n })),
    pauseExcess: async (tenantId: string, limit: number, now: Date) =>
      activeOf(tenantId).slice(limit).map((n) => pause(n, WarmerPauseReason.PLAN_LIMIT, WarmerAbortReason.NUMBER_UNAVAILABLE, now, null)),
    pause: async (input: { tenantId: string; numberId: string; reason: WarmerPauseReason; abort: { reason: WarmerAbortReason; nextPlanAt: Date | null }; now: Date }) => {
      const n = world.number(input.numberId);
      if (n.tenantId !== input.tenantId || n.status !== ACTIVE) return null;
      return pause(n, input.reason, input.abort.reason, input.now, input.abort.nextPlanAt);
    },
    resume: async (input: { tenantId: string; numberId: string; allowedReasons: readonly WarmerPauseReason[]; now: Date }, limit: number) => {
      const n = world.number(input.numberId);
      if (n.tenantId !== input.tenantId || n.status !== PAUSED || !n.pauseReason || !input.allowedReasons.includes(n.pauseReason)) return null;
      if (activeOf(input.tenantId).length >= limit) throw new PlanLimitReachedError('warmer_numbers', limit);
      return { ...Object.assign(n, { status: ACTIVE, pauseReason: null }) };
    },
    removeForDeletedSessions: async () => {
      const orphans = all().filter((n) => n.status !== REMOVED && !world.sessions.has(n.sessionId));
      return orphans.map((n) => ({ ...Object.assign(n, { status: REMOVED, removedAt: world.now }) }));
    },
    saveHealth: async (numberId: string, _dayKey: string, score: number | null, at: Date) => {
      Object.assign(world.number(numberId), { healthScore: score, healthAt: at });
    },
    globalBreakerStats: async (since: Date) => {
      const restricted = new Set(world.events.filter((e) => e.detectedAt >= since).map((e) => e.numberId));
      const counted = all().filter((n) => n.status === ACTIVE || restricted.has(n.id));
      const opened = counted.filter((n) => restricted.has(n.id) || (n.breakerOpenedAt !== null && n.breakerOpenedAt >= since));
      return { activeNumbers: counted.length, openedInLastHour: opened.length };
    },
    listDisconnectedSince: async (before: Date) =>
      all().flatMap((n) => {
        const session = world.sessionOf(n.id);
        if (n.status !== ACTIVE || session.status === 'CONNECTED' || !session.disconnectedAt || session.disconnectedAt > before) return [];
        return [{ number: { ...n }, sessionName: n.id, disconnectedAt: session.disconnectedAt }];
      }),
  };
}

export function dialoguesFake(world: WarmerWorld) {
  return {
    create: async (input: CreateWarmerDialogueInput) => world.createDialogue(input),
    recentScriptIds: async (): Promise<string[]> => [],
    abortRunning: async (input: { numberIds: readonly string[]; reason: WarmerAbortReason; now: Date; nextPlanAt: Date | null }) =>
      world.abort([...new Set(input.numberIds.flatMap((id) => world.runningOf(id)))], input.reason, input.now, input.nextPlanAt),
    abortTimedOut: async (input: { now: Date; undeliveredSentBefore: Date; unansweredBefore: Date | null; nextPlanAt: Date }) => {
      const out: WarmerAbortedDialogue[] = [];
      for (const d of world.dialogues.filter((x) => x.status === WarmerDialogueStatus.RUNNING)) {
        const turn = world.messages.filter((m) => m.dialogueId === d.id && m.status !== WarmerMessageStatus.PLANNED).at(-1)!;
        const undelivered = isSent(turn) && !arrived(turn) && turn.sentAt! <= input.undeliveredSentBefore;
        const reference = turn.status === WarmerMessageStatus.DUE ? turn.dueAt : isSent(turn) && arrived(turn) && !turn.receivedAt ? turn.sentAt : null;
        const unanswered = input.unansweredBefore !== null && reference !== null && reference <= input.unansweredBefore;
        if (!undelivered && !unanswered) continue;
        const reason = undelivered ? WarmerAbortReason.DELIVERY_TIMEOUT : WarmerAbortReason.REPLY_TIMEOUT;
        out.push(...world.abort([d], reason, input.now, input.nextPlanAt));
      }
      return out;
    },
    purgeFinishedBefore: async (before: Date, limit: number) => {
      const old = world.dialogues.filter((d) => d.status !== WarmerDialogueStatus.RUNNING && d.startedAt < before).slice(0, limit);
      const ids = new Set(old.map((d) => d.id));
      world.dialogues = world.dialogues.filter((d) => !ids.has(d.id));
      world.messages = world.messages.filter((m) => !ids.has(m.dialogueId));
      return old.length;
    },
  };
}

export function queueFake(world: WarmerWorld) {
  const dialogueOf = (m: WarmerMessage) => world.dialogues.find((d) => d.id === m.dialogueId)!;
  const claimed = (messageId: string, claimToken: string) =>
    world.messages.find((m) => m.id === messageId && m.claimToken === claimToken && m.status === WarmerMessageStatus.SENDING);
  const nextOf = (m: WarmerMessage) => world.messages.find((x) => x.dialogueId === m.dialogueId && x.turn === m.turn + 1) ?? null;
  return {
    claimDueSend: async (workerId: string, now: Date): Promise<WarmerSendJob | null> => {
      const m = world.messages
        .filter((x) => x.status === WarmerMessageStatus.DUE && x.dueAt! <= now && world.isLive(x.senderId, workerId))
        .sort((a, b) => a.dueAt!.getTime() - b.dueAt!.getTime())[0];
      if (!m) return null;
      const claimToken = world.id('claim');
      Object.assign(m, { status: WarmerMessageStatus.SENDING, claimToken, claimedAt: now });
      const previous = world.messages.find((x) => x.dialogueId === m.dialogueId && x.turn === m.turn - 1);
      const unread = previous?.readDueAt ? previous : undefined;
      if (unread) unread.readDueAt = null;
      return {
        message: { ...m, claimToken },
        sender: { ...world.number(m.senderId) },
        recipient: { ...world.number(m.recipientId) },
        asset: m.mediaAssetId ? (world.assets.get(m.mediaAssetId) ?? null) : null,
        pendingRead: unread ? { externalMessageId: unread.inboundExternalId! } : null,
      };
    },
    canStillSend: async (messageId: string, claimToken: string, workerId: string) => {
      const m = claimed(messageId, claimToken);
      return Boolean(
        m && dialogueOf(m).status === WarmerDialogueStatus.RUNNING && world.isLive(m.senderId, workerId) &&
          [m.senderId, m.recipientId].every((id) => world.number(id).status === ACTIVE),
      );
    },
    attachExternalId: async (messageId: string, claimToken: string, externalMessageId: string) =>
      Boolean(Object.assign(claimed(messageId, claimToken) ?? {}, { externalMessageId }) && claimed(messageId, claimToken)),
    releaseSend: async ({ messageId, claimToken, dueAt }: { messageId: string; claimToken: string; dueAt: Date }) => {
      const m = claimed(messageId, claimToken);
      if (!m || m.externalMessageId || dialogueOf(m).status !== WarmerDialogueStatus.RUNNING) return false;
      Object.assign(m, { status: WarmerMessageStatus.DUE, dueAt, claimToken: null, claimedAt: null });
      return true;
    },
    confirmSent: async (input: ConfirmWarmerSentInput) => {
      const m = claimed(input.messageId, input.claimToken);
      if (!m) return null;
      Object.assign(m, { status: WarmerMessageStatus.SENT, externalMessageId: input.externalMessageId, sentAt: input.sentAt });
      world.bump(m.senderId, input.dayKey, { sent: 1 });
      const sender = world.number(m.senderId);
      if (sender.lastActiveDayKey !== input.dayKey) {
        sender.activeDays += 1;
        sender.lastActiveDayKey = input.dayKey;
      }
      return world.applyBreaker(m.senderId, input.sentAt, input.breaker);
    },
    failSend: async (input: FailWarmerSendInput) => {
      const m = claimed(input.messageId, input.claimToken);
      if (!m) return null;
      Object.assign(m, { status: input.outcome, errorCode: input.errorCode });
      const dialogue = dialogueOf(m);
      if (dialogue.status === WarmerDialogueStatus.RUNNING) world.abort([dialogue], input.abortReason, input.now, input.nextPlanAt);
      if (input.outcome === 'FAILED') world.bump(m.senderId, input.dayKey, { failed: 1, rateLimited: input.rateLimited ? 1 : 0 });
      return world.applyBreaker(m.senderId, input.now, input.breaker);
    },
    rejectSent: async (input: RejectWarmerSentInput) => {
      const m = world.messages.find(
        (x) =>
          x.senderSessionId === input.senderSessionId && x.externalMessageId === input.externalMessageId && !arrived(x) &&
          (isSent(x) || x.status === WarmerMessageStatus.SENDING),
      );
      if (!m) return null;
      if (isSent(m)) world.bump(m.senderId, input.dayKey, { sent: -1 });
      world.bump(m.senderId, input.dayKey, { failed: 1 });
      Object.assign(m, { status: WarmerMessageStatus.FAILED, errorCode: input.errorCode, sentAt: null });
      const dialogue = dialogueOf(m);
      if (dialogue.status === WarmerDialogueStatus.RUNNING) world.abort([dialogue], input.abortReason, input.now, input.nextPlanAt);
      return { senderId: m.senderId };
    },
    claimDueRead: async (workerId: string, now: Date, limit: number) =>
      world.messages
        .filter((m) => m.readDueAt && m.readDueAt <= now && world.isLive(m.recipientId, workerId))
        .slice(0, limit)
        .map((m) => {
          m.readDueAt = null;
          const recipient = world.number(m.recipientId);
          return {
            messageId: m.id, tenantId: recipient.tenantId, sessionId: recipient.sessionId,
            senderPhone: world.number(m.senderId).phone, externalMessageId: m.inboundExternalId!,
          };
        }),
    findInbound: async (input: FindWarmerInboundInput) => {
      const candidates = world.messages.filter(
        (m) => m.recipientSessionId === input.recipientSessionId && world.number(m.senderId).phone === input.senderPhone,
      );
      const id = input.externalMessageId;
      const m =
        candidates.find((x) => id !== null && (x.externalMessageId === id || x.inboundExternalId === id)) ??
        candidates.find((x) => (isSent(x) || x.status === WarmerMessageStatus.SENDING) && !x.receivedAt && x.body === input.body);
      return m ? { message: { ...m }, next: nextOf(m) } : null;
    },
    confirmReceived: async (input: ConfirmWarmerReceivedInput): Promise<WarmerReceivedOutcome> => {
      const m = world.messages.find((x) => x.id === input.messageId)!;
      if (m.receivedAt) return 'DUPLICATE';
      if (!arrived(m)) world.bump(m.senderId, input.dayKey, { delivered: 1 });
      world.bump(m.recipientId, input.dayKey, { received: 1 });
      Object.assign(m, {
        receivedAt: input.receivedAt, deliveredAt: m.deliveredAt ?? input.receivedAt, readDueAt: input.readDueAt,
        inboundExternalId: input.inboundExternalId,
      });
      const dialogue = dialogueOf(m);
      if (dialogue.status !== WarmerDialogueStatus.RUNNING) return 'RECORDED';
      const next = nextOf(m);
      if (next) {
        Object.assign(next, { status: WarmerMessageStatus.DUE, dueAt: input.nextDueAt });
        return 'SCHEDULED';
      }
      Object.assign(dialogue, { status: WarmerDialogueStatus.DONE, finishedAt: input.receivedAt });
      world.number(m.senderId).nextPlanAt = input.restUntil.sender;
      world.number(m.recipientId).nextPlanAt = input.restUntil.recipient;
      return 'FINISHED';
    },
    recordReceipt: async (input: WarmerReceiptInput) => {
      const m = world.messages.find((x) => x.senderSessionId === input.senderSessionId && x.externalMessageId === input.externalMessageId);
      if (!m || m.readAt || (input.kind === 'DELIVERED' && m.deliveredAt)) return false;
      if (!arrived(m)) world.bump(m.senderId, input.dayKey, { delivered: 1 });
      m.deliveredAt ??= input.at;
      if (input.kind === 'READ') {
        m.readAt = input.at;
        world.bump(m.senderId, input.dayKey, { read: 1 });
      }
      return true;
    },
    closeStuck: async (input: { claimedBefore: Date; now: Date; dayKey: string; nextPlanAt: Date }) => {
      const stuck = world.messages.filter((m) => m.status === WarmerMessageStatus.SENDING && m.claimedAt! <= input.claimedBefore);
      const failed = stuck.filter((m) => !m.receivedAt);
      for (const m of stuck) {
        if (m.receivedAt) {
          Object.assign(m, { status: WarmerMessageStatus.SENT, sentAt: m.claimedAt });
          continue;
        }
        Object.assign(m, { status: WarmerMessageStatus.FAILED, errorCode: 'STUCK' });
        world.bump(m.senderId, input.dayKey, { failed: 1 });
        world.abort([dialogueOf(m)], WarmerAbortReason.STUCK, input.now, input.nextPlanAt);
      }
      return { failed: failed.map((m) => ({ messageId: m.id, senderId: m.senderId })), recovered: stuck.length - failed.length };
    },
  };
}

export function readersFake(world: WarmerWorld) {
  return {
    pairs: {
      listHistory: async (numberIds: readonly string[], dayStart: Date) =>
        [...new Set(world.dialogues.map((d) => d.pairId))].flatMap((pairId) => {
          const [lowNumberId, highNumberId] = pairId.split('|') as [string, string];
          if (!numberIds.includes(lowNumberId) || !numberIds.includes(highNumberId)) return [];
          const own = world.dialogues.filter((d) => d.pairId === pairId);
          return [{
            lowNumberId, highNumberId, dialogues: own.length, lastDialogueAt: own.at(-1)!.startedAt,
            dialoguesToday: own.filter((d) => d.startedAt >= dayStart).length,
          }];
        }),
    },
    daily: {
      find: async (numberId: string, dayKey: string) => ({ numberId, dayKey, healthScore: null, ...world.day(numberId, dayKey) }),
      increment: async (numberId: string, dayKey: string, delta: Partial<WarmerDailyCounters>) => world.bump(numberId, dayKey, delta),
      sumByNumber: async (range: { from: string; to: string }, numberIds: readonly string[]) => {
        const out = new Map<string, WarmerDailyCounters>();
        for (const [key, counters] of world.days) {
          const [numberId, dayKey] = key.split(':') as [string, string];
          if (!numberIds.includes(numberId) || dayKey < range.from || dayKey > range.to) continue;
          const total = { ...(out.get(numberId) ?? ZERO) };
          for (const k of Object.keys(total) as (keyof WarmerDailyCounters)[]) total[k] += counters[k];
          out.set(numberId, total);
        }
        return out;
      },
    },
    evidence: {
      deliveryStats: async ({ from, undeliveredBefore }: { from: Date; undeliveredBefore: Date }) => {
        const stats = new Map<string, { senderId: string; recipientId: string; delivered: number; undelivered: number; undeliveredMessageIds: string[] }>();
        for (const m of world.messages.filter((x) => isSent(x) && x.sentAt! >= from)) {
          const key = `${m.senderId}>${m.recipientId}`;
          const s = stats.get(key) ?? { senderId: m.senderId, recipientId: m.recipientId, delivered: 0, undelivered: 0, undeliveredMessageIds: [] };
          if (arrived(m)) s.delivered += 1;
          else if (m.sentAt! <= undeliveredBefore && world.isLive(m.recipientId) && world.sessionOf(m.recipientId).connectedAt <= m.sentAt!) {
            s.undelivered += 1;
            s.undeliveredMessageIds.push(m.id);
          }
          stats.set(key, s);
        }
        return [...stats.values()];
      },
      connectedNumberIds: async (ids: readonly string[]) => new Set(ids.filter((id) => world.isLive(id))),
      consecutiveRejections: async (numberId: string, _since: Date, limit: number) => {
        const errorCodes: string[] = [];
        const messageIds: string[] = [];
        for (const m of world.messages.filter((x) => x.senderId === numberId).reverse()) {
          if (isSent(m)) break;
          if (m.status !== WarmerMessageStatus.FAILED || errorCodes.length >= limit) continue;
          errorCodes.push(m.errorCode!);
          messageIds.push(m.id);
        }
        return { errorCodes, messageIds };
      },
    },
    sessions: {
      findById: async (tenantId: string, sessionId: string) => {
        const s = world.sessions.get(sessionId);
        if (!s || s.tenantId !== tenantId) return null;
        return { id: s.id, name: s.id, phone: null, status: s.status, engine: 'baileys', dedicated: false, lastDisconnectedAt: s.disconnectedAt };
      },
    },
    restrictions: restrictionsFake(world),
    products: { has: async (tenantId: string) => !world.withoutProduct.has(tenantId) },
    entitlements: { readAll: async (tenantId: string): Promise<Record<string, unknown>> => ({ warmer_numbers: world.limits.get(tenantId) ?? 15 }) },
    audit: { create: async (entry: CreateAuditLogInput) => void world.audits.push(entry) },
    notifications: { notify: (request: WarmerNotificationRequest) => void world.notices.push(request) },
    content: {
      compose: async ({ turns }: ComposeWarmerDialogueInput): Promise<WarmerDialogueContentResult | null> => ({
        source: WarmerDialogueSource.SCRIPT,
        scriptId: 'script',
        turns: Array.from({ length: turns }, (_, i) => ({ kind: WarmerMessageKind.TEXT, body: `oi ${i}`, mediaAssetId: null })),
      }),
    },
  };
}

function restrictionsFake(world: WarmerWorld) {
  return {
    openAndPause: async (input: Pick<WarmerRestrictionEvent, 'numberId' | 'signal' | 'evidence'> & { now: Date; partnersNextPlanAt: Date | null }) => {
      const number = world.number(input.numberId);
      if (number.status !== ACTIVE || world.events.some((e) => e.numberId === number.id && !e.resolvedAt)) return null;
      world.abort(world.runningOf(number.id), WarmerAbortReason.RESTRICTION, input.now, input.partnersNextPlanAt);
      Object.assign(number, { status: PAUSED, pauseReason: WarmerPauseReason.RESTRICTION });
      const event: WarmerRestrictionEvent = {
        id: world.id('e'), numberId: number.id, tenantId: number.tenantId, signal: input.signal, evidence: input.evidence,
        detectedAt: input.now, resolvedAt: null, resolvedByUserId: null, resolution: null,
      };
      world.events.push(event);
      return { event: { ...event }, number: { ...number } };
    },
    resolveAndResume: async (input: { tenantId: string; numberId: string; userId: string; now: Date }, limit: number) => {
      const event = world.events.find((e) => e.numberId === input.numberId && e.tenantId === input.tenantId && !e.resolvedAt);
      if (!event) return null;
      const active = [...world.numbers.values()].filter((n) => n.tenantId === input.tenantId && n.status === ACTIVE).length;
      if (active >= limit) throw new PlanLimitReachedError('warmer_numbers', limit);
      Object.assign(event, { resolvedAt: input.now, resolvedByUserId: input.userId, resolution: WarmerRestrictionResolution.RESUMED });
      const trial = { ...CLOSED_BREAKER, breakerState: WarmerBreakerState.HALF_OPEN };
      return { ...Object.assign(world.number(input.numberId), { status: ACTIVE, pauseReason: null }, trial) };
    },
    resumedNumberIdsSince: async (since: Date) =>
      world.events.filter((e) => e.resolution === WarmerRestrictionResolution.RESUMED && e.resolvedAt! >= since).map((e) => e.numberId),
  };
}

export interface FakeSend {
  sessionId: string;
  to: string;
  body: string | null;
  messageId: string;
  at: Date;
}

type EnginePort = Pick<
  IMessagingEngine,
  'sendPresence' | 'markMessagesRead' | 'sendTextMessage' | 'createOutboundMessageId' | 'sendMediaMessage'
>;

/** Engine que registra a ordem das chamadas. `onSend` pode lançar (falha) ou entregar a mensagem. */
export function engineFake(world: WarmerWorld, onSend: (send: FakeSend) => void | Promise<void> = () => undefined) {
  const calls: string[] = [];
  const sends: FakeSend[] = [];
  const send = async (sessionId: string, to: string, body: string | null, messageId: string) => {
    if (world.sessions.get(sessionId)?.status !== 'CONNECTED') throw new SessionNotConnectedError(sessionId);
    const record = { sessionId, to, body, messageId, at: world.now };
    sends.push(record);
    await onSend(record);
    return { messageId, sentAt: world.now };
  };
  const engine: EnginePort = {
    sendPresence: async (_sessionId, _to, presence) => void calls.push(presence),
    markMessagesRead: async (input) => void calls.push(`read:${input.messageIds.join()}`),
    sendTextMessage: async (input) => {
      calls.push('text');
      return send(input.sessionId, input.to, input.body, world.id('wa'));
    },
    createOutboundMessageId: async () => world.id('wa'),
    sendMediaMessage: async (input) => {
      calls.push(`media:${input.media.kind}:${input.messageId}`);
      return send(input.sessionId, input.to, null, input.messageId);
    },
  };
  return { engine, calls, sends };
}

/** Dependências de todos os use cases do motor sobre o mesmo "banco"; cada teste troca só o que interessa. */
export function engineDeps(world: WarmerWorld, rng: () => number = () => 0.5) {
  const { provider, store } = settingsFake(world);
  const shared = {
    ...readersFake(world),
    numbers: numbersFake(world),
    dialogues: dialoguesFake(world),
    queue: queueFake(world),
    settings: provider,
    settingsStore: store,
    rng,
    log: silentLog,
  };
  return { ...shared, detectRestriction: new DetectWarmerRestrictionUseCase(shared) };
}
