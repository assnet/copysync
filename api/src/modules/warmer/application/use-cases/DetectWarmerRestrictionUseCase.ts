import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { MESSAGE_REJECTION_REASONS } from '../../../../shared/events/InternalMessagingEvent';
import { logger } from '../../../../shared/logger/logger';
import type { IWarmerDailyRepository } from '../../domain/contracts/IWarmerDailyRepository';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerEvidenceReader } from '../../domain/contracts/IWarmerEvidenceReader';
import type { IWarmerRestrictionEventRepository } from '../../domain/contracts/IWarmerRestrictionEventRepository';
import { WarmerNotificationKind } from '../../domain/enums/WarmerEnums';
import { warmerDayKey } from '../../domain/services/activeWindow';
import type { Rng } from '../../domain/services/humanTiming';
import { detectRestriction, type RestrictionObservation, type UndeliveredPeer } from '../../domain/services/restrictionDetector';
import type { IWarmerNotificationTrigger } from '../ports/IWarmerNotificationTrigger';
import { drawRestUntil } from './warmerSchedule';

/**
 * Recusas que apontam para o número. Tempo esgotado, queda de conexão, engine ocupada e falha de mídia (arquivo ou
 * upload) são do ambiente: contam no disjuntor, nunca como recusa.
 */
const REJECTION_CODES: ReadonlySet<string> = new Set([
  'MESSAGE_SEND_FAILED',
  'FORBIDDEN',
  MESSAGE_REJECTION_REASONS.ACCOUNT_RESTRICTED,
]);
const REJECTION_LOOKBACK_MS = 24 * 60 * 60_000;
/** Falhas passageiras no meio da sequência não escondem as recusas. */
const REJECTION_SCAN_LIMIT = 50;

export type WarmerRestrictionCause =
  /** A sessão caiu com "deslogado"/"proibido" e ninguém pediu. */
  | { type: 'SESSION_FORBIDDEN' }
  /** Falha de envio já gravada; só o sinal que ela alimenta é avaliado (um sinal antigo não pausa de novo quem foi retomado). */
  | { type: 'SEND_FAILED'; errorCode: string; rateLimited: boolean }
  | { type: 'DELIVERY'; outbound: readonly UndeliveredPeer[]; inbound: readonly UndeliveredPeer[]; sessionConnected: boolean };

export interface DetectWarmerRestrictionDeps {
  restrictions: Pick<IWarmerRestrictionEventRepository, 'openAndPause'>;
  evidence: Pick<IWarmerEvidenceReader, 'consecutiveRejections'>;
  daily: Pick<IWarmerDailyRepository, 'find'>;
  audit: IAuditLogRepository;
  notifications: IWarmerNotificationTrigger;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  rng?: Rng;
  log?: Pick<typeof logger, 'warn' | 'error'>;
}

export interface DetectWarmerRestrictionInput {
  numberId: string;
  cause: WarmerRestrictionCause;
  now: Date;
}

/** Suspeita de restrição: pausa o número (só volta por decisão humana), audita e avisa. */
export class DetectWarmerRestrictionUseCase {
  private readonly log: Pick<typeof logger, 'warn' | 'error'>;

  constructor(private readonly deps: DetectWarmerRestrictionDeps) {
    this.log = deps.log ?? logger;
  }

  /** true = esta chamada pausou o número. */
  async execute({ numberId, cause, now }: DetectWarmerRestrictionInput): Promise<boolean> {
    const settings = this.deps.settings.current();
    if (!settings.restriction.enabled) return false;

    const detected = detectRestriction(await this.observe(numberId, cause, now), settings.restriction);
    if (!detected) return false;

    const opened = await this.deps.restrictions.openAndPause({
      numberId,
      signal: detected.signal,
      evidence: detected.evidence,
      now,
      partnersNextPlanAt: drawRestUntil(now, settings, this.deps.rng ?? Math.random),
    });
    if (!opened) return false;

    const { number, event } = opened;
    this.log.warn({ numberId, tenantId: number.tenantId, signal: detected.signal }, 'warmer: possível restrição, número pausado');
    this.deps.notifications.notify({
      kind: WarmerNotificationKind.RESTRICTION,
      numberId,
      tenantId: number.tenantId,
      sessionId: number.sessionId,
      at: now,
      signal: detected.signal,
    });
    try {
      await this.deps.audit.create({
        tenantId: number.tenantId,
        action: 'WARMER_RESTRICTION_DETECTED',
        meta: { numberId, eventId: event.id, signal: detected.signal },
      });
    } catch (err) {
      this.log.error({ err, numberId }, 'warmer: falha ao auditar restrição');
    }
    return true;
  }

  private async observe(numberId: string, cause: WarmerRestrictionCause, now: Date): Promise<RestrictionObservation> {
    switch (cause.type) {
      case 'SESSION_FORBIDDEN':
        return { sessionForbidden: true };
      case 'DELIVERY':
        return cause;
      case 'SEND_FAILED': {
        if (cause.rateLimited) {
          return { rateLimitsToday: (await this.deps.daily.find(numberId, warmerDayKey(now)))?.rateLimited ?? 0 };
        }
        if (!REJECTION_CODES.has(cause.errorCode)) return {};
        const since = new Date(now.getTime() - REJECTION_LOOKBACK_MS);
        const { errorCodes } = await this.deps.evidence.consecutiveRejections(numberId, since, REJECTION_SCAN_LIMIT);
        const rejectionCodes = errorCodes.filter((code) => REJECTION_CODES.has(code));
        return { consecutiveRejections: rejectionCodes.length, rejectionCodes };
      }
    }
  }
}
