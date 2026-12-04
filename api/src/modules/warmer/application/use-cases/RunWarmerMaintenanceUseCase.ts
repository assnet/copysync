import type { CreateAuditLogInput, IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerSettingsConflictError } from '../../../../shared/errors/internal/WarmerErrors';
import { logger } from '../../../../shared/logger/logger';
import type { IWarmerDailyRepository } from '../../domain/contracts/IWarmerDailyRepository';
import type { IWarmerDialogueRepository, WarmerAbortedDialogue } from '../../domain/contracts/IWarmerDialogueRepository';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerEvidenceReader } from '../../domain/contracts/IWarmerEvidenceReader';
import type { IWarmerMessageQueue } from '../../domain/contracts/IWarmerMessageQueue';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import type { IWarmerRestrictionEventRepository } from '../../domain/contracts/IWarmerRestrictionEventRepository';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerAbortReason, WarmerNotificationKind, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { isWithinActiveWindow, warmerDayKey } from '../../domain/services/activeWindow';
import { nextBreaker, shouldTripGlobalBreaker } from '../../domain/services/circuitBreaker';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';
import { computeHealthScore, healthLevel } from '../../domain/services/healthScore';
import type { Rng } from '../../domain/services/humanTiming';
import { deliveryPeersOf, type DirectionDelivery } from '../../domain/services/restrictionDetector';
import type { IWarmerNotificationTrigger } from '../ports/IWarmerNotificationTrigger';
import type { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';
import { drawRestUntil } from './warmerSchedule';
import { loadWarmerSlotLimit, type WarmerSlotSources } from './warmerSlotLimit';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const HEALTH_DAYS = 7;
const PURGE_BATCH = 200;
const MAX_PURGE_BATCHES = 10;

const EMPTY_COUNTERS = { sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0 };

export interface RunWarmerMaintenanceDeps extends WarmerSlotSources {
  numbers: Pick<
    IWarmerNumberRepository,
    | 'removeForDeletedSessions'
    | 'listTenantsWithActive'
    | 'listPausedByPlanLimit'
    | 'pauseExcess'
    | 'resume'
    | 'pause'
    | 'listActive'
    | 'updateBreaker'
    | 'saveHealth'
    | 'globalBreakerStats'
    | 'listDisconnectedSince'
  >;
  dialogues: Pick<IWarmerDialogueRepository, 'abortTimedOut' | 'purgeFinishedBefore'>;
  queue: Pick<IWarmerMessageQueue, 'closeStuck'>;
  daily: Pick<IWarmerDailyRepository, 'sumByNumber'>;
  evidence: Pick<IWarmerEvidenceReader, 'deliveryStats' | 'connectedNumberIds'>;
  restrictions: Pick<IWarmerRestrictionEventRepository, 'resumedNumberIdsSince'>;
  settingsStore: Pick<IWarmerEngineSettingsRepository, 'get' | 'save'>;
  settings: Pick<IWarmerEngineSettingsProvider, 'current' | 'refresh'>;
  detectRestriction: Pick<DetectWarmerRestrictionUseCase, 'execute'>;
  notifications: IWarmerNotificationTrigger;
  audit: IAuditLogRepository;
  rng?: Rng;
  log?: Pick<typeof logger, 'info' | 'warn' | 'error'>;
}

/**
 * `FREQUENT` (≈ 1 min): prazos, detector e disjuntores, com custo fixo. `HOUSEKEEPING`: passos que consultam por conta ou
 * por número (limite do plano, nota, avisos, retenção).
 */
export type WarmerMaintenanceScope = 'FREQUENT' | 'HOUSEKEEPING';

/** Passos que falharam neste ciclo (já logados). */
export interface RunWarmerMaintenanceResult {
  failedSteps: string[];
}

/**
 * Um ciclo de manutenção (sob lease de job). Cada passo é idempotente e isolado: falha em um não impede os demais e o
 * próximo ciclo tenta de novo. Roda também com o motor desligado.
 */
export class RunWarmerMaintenanceUseCase {
  private readonly rng: Rng;
  private readonly log: Pick<typeof logger, 'info' | 'warn' | 'error'>;

  constructor(private readonly deps: RunWarmerMaintenanceDeps) {
    this.rng = deps.rng ?? Math.random;
    this.log = deps.log ?? logger;
  }

  /** Sem `scope` = todos os passos. */
  async execute({ now, scope }: { now: Date; scope?: WarmerMaintenanceScope }): Promise<RunWarmerMaintenanceResult> {
    const failedSteps: string[] = [];
    const steps: [WarmerMaintenanceScope, string, () => Promise<void>][] = [
      ['FREQUENT', 'stuck', () => this.closeStuck(now)],
      ['FREQUENT', 'deletedSessions', () => this.removeDeleted(now)],
      ['HOUSEKEEPING', 'planLimits', () => this.applyPlanLimits(now)],
      ['FREQUENT', 'timeouts', () => this.abortTimedOut(now)],
      ['FREQUENT', 'delivery', () => this.judgeDelivery(now)],
      ['HOUSEKEEPING', 'health', () => this.scoreHealth(now)],
      ['FREQUENT', 'globalBreaker', () => this.checkGlobalBreaker(now)],
      ['HOUSEKEEPING', 'disconnected', () => this.notifyDisconnected(now)],
      ['HOUSEKEEPING', 'retention', () => this.purge(now)],
    ];
    for (const [stepScope, step, run] of steps) {
      if (scope && stepScope !== scope) continue;
      try {
        await run();
      } catch (err) {
        failedSteps.push(step);
        this.log.error({ err, step }, 'warmer: passo da manutenção falhou');
      }
    }
    return { failedSteps };
  }

  /** Worker morreu no meio do envio: fecha sem reenviar e sem culpar o número no disjuntor. */
  private async closeStuck(now: Date): Promise<void> {
    const settings = this.deps.settings.current();
    const { failed, recovered } = await this.deps.queue.closeStuck({
      claimedBefore: new Date(now.getTime() - settings.timeouts.sendingSeconds * 1_000),
      now,
      dayKey: warmerDayKey(now),
      nextPlanAt: drawRestUntil(now, settings, this.rng),
    });
    if (failed.length > 0 || recovered > 0) this.log.warn({ failed: failed.length, recovered }, 'warmer: turnos presos fechados');
  }

  private async removeDeleted(now: Date): Promise<void> {
    for (const number of await this.deps.numbers.removeForDeletedSessions(now)) {
      await this.record({
        tenantId: number.tenantId,
        action: 'WARMER_NUMBER_REMOVED',
        meta: { numberId: number.id, sessionId: number.sessionId, reason: 'SESSION_DELETED' },
      });
    }
  }

  /** Acima do limite (ou sem produto) pausa os mais novos; quando volta a caber, retoma só quem parou por isso. */
  private async applyPlanLimits(now: Date): Promise<void> {
    const { numbers } = this.deps;
    const waiting = await numbers.listPausedByPlanLimit();
    const tenantIds = new Set([...(await numbers.listTenantsWithActive()), ...waiting.map((n) => n.tenantId)]);
    for (const tenantId of tenantIds) {
      try {
        // Falha de leitura não é "sem plano": a conta fica como está até o próximo ciclo.
        const limit = await loadWarmerSlotLimit(this.deps, tenantId);
        for (const paused of await numbers.pauseExcess(tenantId, limit, now)) {
          await this.auditPause(paused, WarmerPauseReason.PLAN_LIMIT);
        }
        if (limit > 0) await this.resumeWaiting(waiting.filter((n) => n.tenantId === tenantId), limit, now);
      } catch (err) {
        this.log.warn({ err, tenantId }, 'warmer: limite da conta não aplicado neste ciclo');
      }
    }
  }

  private async resumeWaiting(waiting: readonly WarmerNumber[], limit: number, now: Date): Promise<void> {
    for (const { id: numberId, tenantId } of waiting) {
      try {
        await this.deps.numbers.resume({ tenantId, numberId, allowedReasons: [WarmerPauseReason.PLAN_LIMIT], now }, limit);
      } catch (err) {
        if (err instanceof PlanLimitReachedError) return;
        throw err;
      }
    }
  }

  private async abortTimedOut(now: Date): Promise<void> {
    const settings = this.deps.settings.current();
    const { timeouts } = settings;
    const replyCutoff = new Date(now.getTime() - timeouts.replySeconds * 1_000);
    const aborted = await this.deps.dialogues.abortTimedOut({
      now,
      undeliveredSentBefore: new Date(now.getTime() - timeouts.deliverySeconds * 1_000),
      // Turno que venceu com a janela fechada ainda tem o prazo inteiro depois da abertura.
      unansweredBefore: bothInWindow(replyCutoff, now, settings) ? replyCutoff : null,
      nextPlanAt: drawRestUntil(now, settings, this.rng),
    });
    if (settings.enabled && aborted.length > 0) await this.failTrials(aborted, settings, now);
  }

  /** Conversa de teste que não andou reabre o disjuntor, se os dois lados estavam no ar (senão não prova nada). */
  private async failTrials(aborted: readonly WarmerAbortedDialogue[], settings: WarmerEngineSettings, now: Date): Promise<void> {
    const sides = aborted.map((d) => [d.initiatorId, d.responderId] as const);
    const connected = await this.deps.evidence.connectedNumberIds([...new Set(sides.flat())]);
    for (const [initiatorId, responderId] of sides) {
      if (!connected.has(initiatorId) || !connected.has(responderId)) continue;
      for (const numberId of [initiatorId, responderId]) {
        const outcome = await this.deps.numbers.updateBreaker(numberId, now, (b) =>
          nextBreaker(b, { type: 'DIALOGUE_ABORTED' }, now, settings.breaker),
        );
        if (outcome?.opened) this.notifyPaused(outcome.number, now);
      }
    }
  }

  /** Detector de restrição pela entrega e, para quem não foi acusado, disjuntor por taxa de entrega. */
  private async judgeDelivery(now: Date): Promise<void> {
    const settings = this.deps.settings.current();
    const { numbers, evidence } = this.deps;
    const active = new Map((await numbers.listActive()).map((n) => [n.id, n]));
    if (active.size === 0) return;

    const undeliveredBefore = new Date(now.getTime() - settings.timeouts.deliverySeconds * 1_000);
    const restrictionFrom = new Date(now.getTime() - settings.restriction.windowMinutes * MINUTE_MS);
    const stats = await evidence.deliveryStats({ from: restrictionFrom, undeliveredBefore });
    const restricted = await this.detectByDelivery(stats, active, restrictionFrom, now);

    // Menor que o prazo aberto: senão a mesma falha reabriria o disjuntor que acabou de fechar.
    const breakerMinutes = Math.min(settings.restriction.windowMinutes, settings.breaker.openMinutes - 1);
    const breakerFrom = new Date(now.getTime() - breakerMinutes * MINUTE_MS);
    if (breakerFrom >= undeliveredBefore) return;
    const measured =
      breakerMinutes === settings.restriction.windowMinutes
        ? stats
        : await evidence.deliveryStats({ from: breakerFrom, undeliveredBefore });
    await this.measureDelivery(measured, active, restricted, breakerFrom, settings, now);
  }

  private async detectByDelivery(
    stats: readonly DirectionDelivery[],
    active: ReadonlyMap<string, WarmerNumber>,
    from: Date,
    now: Date,
  ): Promise<Set<string>> {
    const restricted = new Set<string>();
    const failing = stats.filter((s) => s.undelivered > 0);
    const suspects = [...new Set(failing.flatMap((s) => [s.senderId, s.recipientId]))].filter((id) => active.has(id)).sort();
    if (suspects.length === 0) return restricted;

    const connected = await this.deps.evidence.connectedNumberIds(suspects);
    // Retomado há pouco: as falhas antigas ainda estão na janela e pausariam de novo na hora.
    const resumed = new Set(await this.deps.restrictions.resumedNumberIdsSince(from));
    for (const numberId of suspects) {
      if (resumed.has(numberId)) continue;
      const cause = { type: 'DELIVERY', ...deliveryPeersOf(numberId, stats), sessionConnected: connected.has(numberId) } as const;
      if (await this.deps.detectRestriction.execute({ numberId, cause, now })) restricted.add(numberId);
    }
    return restricted;
  }

  private async measureDelivery(
    stats: readonly DirectionDelivery[],
    active: ReadonlyMap<string, WarmerNumber>,
    restricted: ReadonlySet<string>,
    from: Date,
    settings: WarmerEngineSettings,
    now: Date,
  ): Promise<void> {
    const totals = new Map<string, { sent: number; delivered: number }>();
    for (const s of stats) {
      const sender = active.get(s.senderId);
      // Não receber por estar pausado ou restrito é problema do destinatário, não de quem enviou.
      if (!sender || restricted.has(s.senderId) || !active.has(s.recipientId) || restricted.has(s.recipientId)) continue;
      // Já abriu dentro desta janela (rearmado pelo super admin): estas falhas já foram julgadas.
      if (sender.breakerOpenedAt && sender.breakerOpenedAt >= from) continue;
      const total = totals.get(s.senderId) ?? { sent: 0, delivered: 0 };
      total.sent += s.delivered + s.undelivered;
      total.delivered += s.delivered;
      totals.set(s.senderId, total);
    }
    for (const [numberId, total] of totals) {
      if (total.delivered === total.sent) continue;
      const outcome = await this.deps.numbers.updateBreaker(numberId, now, (b) =>
        nextBreaker(b, { type: 'DELIVERY_MEASURED', ...total }, now, settings.breaker),
      );
      if (outcome?.opened) this.notifyPaused(outcome.number, now);
    }
  }

  /** Nota por hora e na virada do dia. */
  private async scoreHealth(now: Date): Promise<void> {
    const settings = this.deps.settings.current();
    const today = warmerDayKey(now);
    const due = (await this.deps.numbers.listActive()).filter(
      ({ healthAt }) => !healthAt || now.getTime() - healthAt.getTime() >= HOUR_MS || warmerDayKey(healthAt) !== today,
    );
    if (due.length === 0) return;

    const range = { from: warmerDayKey(new Date(now.getTime() - (HEALTH_DAYS - 1) * DAY_MS)), to: today };
    const totals = await this.deps.daily.sumByNumber(range, due.map((n) => n.id));
    for (const number of due) {
      const score = computeHealthScore(totals.get(number.id) ?? EMPTY_COUNTERS);
      // Só na queda para crítica: os 7 dias ruins ainda pesam depois que alguém retoma o número.
      const turnedCritical =
        healthLevel(score, settings.health) === 'CRITICAL' && healthLevel(number.healthScore, settings.health) !== 'CRITICAL';
      if (turnedCritical) await this.pauseByHealth(number, settings, now);
      await this.deps.numbers.saveHealth(number.id, today, score, now);
    }
  }

  private async pauseByHealth(number: WarmerNumber, settings: WarmerEngineSettings, now: Date): Promise<void> {
    const paused = await this.deps.numbers.pause({
      tenantId: number.tenantId,
      numberId: number.id,
      reason: WarmerPauseReason.PROTECTION,
      abort: { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: drawRestUntil(now, settings, this.rng) },
      now,
    });
    if (!paused) return;
    this.notifyPaused(paused, now);
    await this.auditPause(paused, WarmerPauseReason.PROTECTION);
  }

  /** Muitos números parando ao mesmo tempo = problema geral: desliga o motor. Religar é sempre manual. */
  private async checkGlobalBreaker(now: Date): Promise<void> {
    const { settingsStore, settings, numbers } = this.deps;
    const record = await settingsStore.get();
    if (!record?.settings.enabled) return;

    // Conta só desde a última gravação: quem religou já viu as aberturas anteriores.
    const since = new Date(Math.max(now.getTime() - HOUR_MS, record.updatedAt.getTime()));
    const stats = await numbers.globalBreakerStats(since);
    if (!shouldTripGlobalBreaker(stats, record.settings.globalBreaker)) return;

    try {
      await settingsStore.save({ ...record.settings, enabled: false }, null, record.updatedAt);
    } catch (err) {
      // Alguém gravou agora: o próximo ciclo decide com a configuração nova.
      if (err instanceof WarmerSettingsConflictError) return;
      throw err;
    }
    this.log.error(stats, 'warmer: disjuntor geral desligou o motor');
    await settings.refresh();
    await this.record({ action: 'WARMER_GLOBAL_BREAKER_TRIPPED', meta: { ...stats } });
  }

  private async notifyDisconnected(now: Date): Promise<void> {
    const { notifications } = this.deps.settings.current();
    if (!notifications.enabled) return;
    const before = new Date(now.getTime() - notifications.disconnectedMinutes * MINUTE_MS);
    for (const { number, disconnectedAt } of await this.deps.numbers.listDisconnectedSince(before)) {
      this.deps.notifications.notify({
        kind: WarmerNotificationKind.DISCONNECTED,
        numberId: number.id,
        tenantId: number.tenantId,
        sessionId: number.sessionId,
        at: disconnectedAt,
      });
    }
  }

  private async purge(now: Date): Promise<void> {
    const before = new Date(now.getTime() - this.deps.settings.current().retentionDays * DAY_MS);
    for (let batch = 0; batch < MAX_PURGE_BATCHES; batch += 1) {
      if ((await this.deps.dialogues.purgeFinishedBefore(before, PURGE_BATCH)) < PURGE_BATCH) return;
    }
  }

  private notifyPaused(number: WarmerNumber, at: Date): void {
    this.deps.notifications.notify({
      kind: WarmerNotificationKind.PAUSED,
      numberId: number.id,
      tenantId: number.tenantId,
      sessionId: number.sessionId,
      at,
    });
  }

  private auditPause(number: WarmerNumber, reason: WarmerPauseReason): Promise<void> {
    return this.record({ tenantId: number.tenantId, action: 'WARMER_NUMBER_PAUSED', meta: { numberId: number.id, reason } });
  }

  /** O estado já mudou: falha na auditoria não pode interromper o passo. */
  private async record(entry: CreateAuditLogInput): Promise<void> {
    try {
      await this.deps.audit.create(entry);
    } catch (err) {
      this.log.error({ err, action: entry.action }, 'warmer: falha ao auditar manutenção');
    }
  }
}

function bothInWindow(a: Date, b: Date, { activeHours }: WarmerEngineSettings): boolean {
  return isWithinActiveWindow(a, activeHours) && isWithinActiveWindow(b, activeHours);
}
