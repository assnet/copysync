import type { logger } from '../../../../shared/logger/logger';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { WarmerNotificationKind } from '../../domain/enums/WarmerEnums';
import type { IWarmerNotificationTrigger } from '../ports/IWarmerNotificationTrigger';
import type { DetectWarmerRestrictionUseCase } from './DetectWarmerRestrictionUseCase';

export interface ProtectFailedSenderDeps {
  detectRestriction: Pick<DetectWarmerRestrictionUseCase, 'execute'>;
  notifications: IWarmerNotificationTrigger;
  log: Pick<typeof logger, 'error'>;
}

/** Depois de uma falha de envio já gravada. Restrição tem aviso próprio: o de disjuntor só sai se ela não foi detectada. */
export async function protectFailedSender(
  { detectRestriction, notifications, log }: ProtectFailedSenderDeps,
  sender: WarmerNumber,
  breakerOpened: boolean,
  failure: { errorCode: string; rateLimited: boolean },
  now: Date,
): Promise<void> {
  let restricted = false;
  try {
    restricted = await detectRestriction.execute({ numberId: sender.id, cause: { type: 'SEND_FAILED', ...failure }, now });
  } catch (err) {
    log.error({ err, numberId: sender.id }, 'warmer: falha ao avaliar restrição');
  }
  if (breakerOpened && !restricted) {
    notifications.notify({
      kind: WarmerNotificationKind.PAUSED,
      numberId: sender.id,
      tenantId: sender.tenantId,
      sessionId: sender.sessionId,
      at: now,
    });
  }
}
