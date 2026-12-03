import type { WarmerNumber } from '../entities/WarmerEntities';
import { WarmerBreakerState, WarmerNumberStatus, WarmerPauseReason } from '../enums/WarmerEnums';

/** Estado que a tela mostra. */
export type WarmerNumberState =
  | 'WARMING'
  /** Motor desligado para todos. */
  | 'WAITING'
  /** Disjuntor aberto: volta sozinho. */
  | 'PROTECTED'
  | 'DISCONNECTED'
  /** Sessão pareada com outro telefone depois de habilitada: o motor não usa até habilitar de novo. */
  | 'PHONE_CHANGED'
  /** Possível restrição: só volta por decisão humana. */
  | 'RESTRICTED'
  | 'PAUSED'
  | 'REMOVED';

const CONNECTED = 'CONNECTED';

/** `session.phone` nulo = telefone atual desconhecido (não acusa troca). */
export function warmerNumberState(
  number: Pick<WarmerNumber, 'status' | 'pauseReason' | 'phone' | 'breakerState'>,
  session: { status: string; phone: string | null },
  engineEnabled: boolean,
): WarmerNumberState {
  if (number.status === WarmerNumberStatus.REMOVED) return 'REMOVED';
  if (number.status === WarmerNumberStatus.PAUSED) {
    return number.pauseReason === WarmerPauseReason.RESTRICTION ? 'RESTRICTED' : 'PAUSED';
  }
  if (session.phone !== null && session.phone !== number.phone) return 'PHONE_CHANGED';
  if (session.status !== CONNECTED) return 'DISCONNECTED';
  if (number.breakerState === WarmerBreakerState.OPEN) return 'PROTECTED';
  return engineEnabled ? 'WARMING' : 'WAITING';
}
