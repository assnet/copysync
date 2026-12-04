import { PrismaAuditLogRepository } from '../../../shared/audit/PrismaAuditLogRepository';
import { env } from '../../../shared/config/env';
import { prisma } from '../../../shared/database/prisma.client';
import { internalEventBus } from '../../../shared/events/InternalEventBus';
import { PrismaJobLease } from '../../../shared/infrastructure/jobs/PrismaJobLease';
import { assistantsContainer } from '../../assistants/infrastructure/assistantsContainer';
import { createEmailSenderFromEnv } from '../../integrations/infrastructure/email/EmailSenderFactory';
import { mediaContainer } from '../../media/infrastructure/mediaContainer';
import type { IMessagingEngine } from '../../messaging/domain/contracts/IMessagingEngine';
import { PrismaEntitlementReader } from '../../tenants/infrastructure/repositories/PrismaEntitlementReader';
import type { IWarmerDialogueContent } from '../application/ports/IWarmerDialogueContent';
import type { IWarmerNotificationTrigger } from '../application/ports/IWarmerNotificationTrigger';
import { WarmerDialogueContent } from '../application/services/WarmerDialogueContent';
import { DetectWarmerRestrictionUseCase } from '../application/use-cases/DetectWarmerRestrictionUseCase';
import { ExecuteDueWarmerReadUseCase } from '../application/use-cases/ExecuteDueWarmerReadUseCase';
import { ExecuteDueWarmerSendUseCase } from '../application/use-cases/ExecuteDueWarmerSendUseCase';
import { HandleWarmerSessionDownUseCase } from '../application/use-cases/HandleWarmerSessionDownUseCase';
import { NotifyWarmerUseCase } from '../application/use-cases/NotifyWarmerUseCase';
import { PlanWarmerDialoguesUseCase } from '../application/use-cases/PlanWarmerDialoguesUseCase';
import { RecordWarmerInboundUseCase } from '../application/use-cases/RecordWarmerInboundUseCase';
import { RecordWarmerReceiptUseCase } from '../application/use-cases/RecordWarmerReceiptUseCase';
import { RecordWarmerSendRejectedUseCase } from '../application/use-cases/RecordWarmerSendRejectedUseCase';
import { RunWarmerMaintenanceUseCase } from '../application/use-cases/RunWarmerMaintenanceUseCase';
import type { WarmerSlotSources } from '../application/use-cases/warmerSlotLimit';
import { isWithinActiveWindow } from '../domain/services/activeWindow';
import type { Rng } from '../domain/services/humanTiming';
import { AiWarmerDialogueWriter } from './adapters/AiWarmerDialogueWriter';
import { HubWarmerNotifier } from './adapters/HubWarmerNotifier';
import { MediaStoreWarmerMediaResolver } from './adapters/MediaStoreWarmerMediaResolver';
import { WarmerExecutorJob } from './jobs/WarmerExecutorJob';
import { WarmerLeasedJob } from './jobs/WarmerLeasedJob';
import { WarmerEngineListener } from './listeners/WarmerEngineListener';
import { PrismaWarmerTeamReader } from './repositories/PrismaWarmerTeamReader';
import { warmerPeerSuppression } from './suppression/warmerSuppressionContainer';
import { warmerContainer } from './warmerContainer';
import { warmerPanelUseCases } from './warmerPanelContainer';

const MINUTE_MS = 60_000;

/** O que o teste de ponta a ponta troca; o resto são sempre as implementações reais. */
export interface WarmerEngineOverrides {
  engine?: Pick<
    IMessagingEngine,
    'sendPresence' | 'markMessagesRead' | 'sendTextMessage' | 'createOutboundMessageId' | 'sendMediaMessage'
  >;
  sources?: WarmerSlotSources;
  content?: IWarmerDialogueContent;
  notifications?: IWarmerNotificationTrigger;
  clock?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  stopping?: () => boolean;
  rng?: Rng;
}

/** Use cases do motor sobre os repositórios reais. Não agenda nem assina nada. */
export function buildWarmerEngineUseCases(over: WarmerEngineOverrides = {}) {
  const c = warmerContainer;
  const settings = c.settingsProvider;
  const shared = {
    numbers: c.numbers,
    dialogues: c.dialogues,
    queue: c.queue,
    pairs: c.pairs,
    daily: c.daily,
    evidence: c.evidence,
    restrictions: c.restrictions,
    sessions: c.sessions,
    settings,
    settingsStore: c.settings,
    audit: new PrismaAuditLogRepository(),
    products: over.sources?.products ?? c.products,
    entitlements: over.sources?.entitlements ?? new PrismaEntitlementReader(prisma),
    content:
      over.content ??
      new WarmerDialogueContent({
        scripts: c.scripts,
        media: c.mediaAssets,
        dialogues: c.dialogues,
        writer: new AiWarmerDialogueWriter(() => assistantsContainer.platformAiTextGenerator()),
        rng: over.rng,
      }),
    notifications:
      over.notifications ??
      new NotifyWarmerUseCase({
        settings,
        notifications: c.notifications,
        sessions: c.sessions,
        team: new PrismaWarmerTeamReader(prisma),
        notifier: new HubWarmerNotifier(createEmailSenderFromEnv(), env.PANEL_URL),
      }),
    rng: over.rng,
  };
  const engine = over.engine ?? lateEngine();
  const sleep = over.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const detectRestriction = new DetectWarmerRestrictionUseCase(shared);
  return {
    plan: new PlanWarmerDialoguesUseCase(shared),
    send: new ExecuteDueWarmerSendUseCase({
      ...shared,
      engine,
      detectRestriction,
      media: new MediaStoreWarmerMediaResolver(() => mediaContainer.mediaFileStore),
      sleep,
      stopping: over.stopping,
      clock: over.clock,
    }),
    read: new ExecuteDueWarmerReadUseCase({ ...shared, engine }),
    inbound: new RecordWarmerInboundUseCase(shared),
    receipt: new RecordWarmerReceiptUseCase(shared),
    rejected: new RecordWarmerSendRejectedUseCase({ ...shared, detectRestriction, sleep }),
    sessionDown: new HandleWarmerSessionDownUseCase({ ...shared, detectRestriction }),
    maintenance: new RunWarmerMaintenanceUseCase({ ...shared, detectRestriction }),
  };
}

/** A engine do processo só existe depois do boot: resolvida a cada chamada. */
function lateEngine(): NonNullable<WarmerEngineOverrides['engine']> {
  const current = () => warmerContainer.engine();
  return {
    sendPresence: (...args) => current().sendPresence(...args),
    markMessagesRead: (input) => current().markMessagesRead(input),
    sendTextMessage: (input) => current().sendTextMessage(input),
    createOutboundMessageId: (sessionId) => current().createOutboundMessageId(sessionId),
    sendMediaMessage: (input) => current().sendMediaMessage(input),
  };
}

export interface WarmerEngineRuntime {
  start(): void;
  stop(): Promise<void>;
}

/** Motor do processo: configuração, listener, planejador e manutenção (1 processo por vez) e executor das sessões locais. */
export function createWarmerEngineRuntime(workerId: string): WarmerEngineRuntime {
  const settings = warmerContainer.settingsProvider;
  const stop = new AbortController();
  const useCases = buildWarmerEngineUseCases({
    stopping: () => stop.signal.aborted,
    sleep: (ms) => interruptibleSleep(ms, stop.signal),
  });
  const isOpen = (now: Date) => settings.current().enabled && isWithinActiveWindow(now, settings.current().activeHours);
  const lease = new PrismaJobLease(prisma);

  const listener = new WarmerEngineListener({
    bus: internalEventBus,
    peers: warmerPeerSuppression(),
    inbound: useCases.inbound,
    receipt: useCases.receipt,
    rejected: useCases.rejected,
    sessionDown: useCases.sessionDown,
    enrollDedicated: warmerPanelUseCases.enrollDedicated,
  });
  const jobs = [
    new WarmerExecutorJob({ workerId, queue: warmerContainer.queue, send: useCases.send, read: useCases.read, isOpen }),
    new WarmerLeasedJob({
      name: 'warmer-planner',
      intervalMs: MINUTE_MS,
      holdMs: 5 * MINUTE_MS,
      shouldRun: () => isOpen(new Date()),
      run: (now) => useCases.plan.execute({ now }),
      lease,
    }),
    new WarmerLeasedJob({
      name: 'warmer-maintenance',
      intervalMs: MINUTE_MS,
      holdMs: 5 * MINUTE_MS,
      run: async (now) => {
        await warmerPanelUseCases.enrollDedicated.execute();
        await useCases.maintenance.execute({ now, scope: 'FREQUENT' });
      },
      lease,
    }),
    new WarmerLeasedJob({
      name: 'warmer-housekeeping',
      intervalMs: 15 * MINUTE_MS,
      holdMs: 15 * MINUTE_MS,
      run: (now) => useCases.maintenance.execute({ now, scope: 'HOUSEKEEPING' }),
      lease,
    }),
  ];
  return {
    start() {
      settings.start();
      listener.start();
      for (const job of jobs) job.start();
    },
    async stop() {
      stop.abort();
      await Promise.all(jobs.map((job) => job.stop()));
      listener.stop();
      settings.stop();
    },
  };
}

function interruptibleSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

/** `WARMER_ENGINE_JOB_ENABLED` desligada ou papel `http`: nada é montado, agendado nem assinado. */
export function startWarmerEngine(enabled: boolean, factory: () => WarmerEngineRuntime): WarmerEngineRuntime | null {
  if (!enabled) return null;
  const runtime = factory();
  runtime.start();
  return runtime;
}
