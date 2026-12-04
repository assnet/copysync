import type { WarmerNumber, WarmerSessionItem, WarmerSlots } from './types';

/** Chave do chip: o estado da API, aberto pelo motivo da pausa, mais os dois casos sem número. */
export type WarmerStatusKey =
  | 'WARMING' | 'WAITING' | 'PROTECTED' | 'DISCONNECTED' | 'PHONE_CHANGED' | 'RESTRICTED'
  | 'PAUSED_USER' | 'PAUSED_PROTECTION' | 'PAUSED_PLAN_LIMIT' | 'PAUSED_ADMIN'
  | 'OFF' | 'NOT_CONNECTED';

export function statusKeyOf({ number, unavailableReason }: WarmerSessionItem): WarmerStatusKey {
  if (!number) return unavailableReason === 'NOT_CONNECTED' ? 'NOT_CONNECTED' : 'OFF';
  if (number.state !== 'PAUSED') return number.state;
  switch (number.pauseReason) {
    case 'PROTECTION': return 'PAUSED_PROTECTION';
    case 'PLAN_LIMIT': return 'PAUSED_PLAN_LIMIT';
    case 'ADMIN': return 'PAUSED_ADMIN';
    case 'RESTRICTION': return 'RESTRICTED';
    default: return 'PAUSED_USER';
  }
}

export function isWarmingOn(number: WarmerNumber | null): boolean {
  return number !== null && number.state !== 'PAUSED' && number.state !== 'RESTRICTED';
}

const LOCKED: readonly WarmerStatusKey[] = ['NOT_CONNECTED', 'RESTRICTED', 'PAUSED_ADMIN'];

/** Liga/desliga travado: falta conectar, ou a volta é por outro caminho (restrição, suporte). */
export function isSwitchLocked(item: WarmerSessionItem): boolean {
  return LOCKED.includes(statusKeyOf(item));
}

export function needsConnection(item: WarmerSessionItem): boolean {
  return item.sessionStatus !== 'CONNECTED';
}

export function slotsFull({ used, limit }: WarmerSlots): boolean {
  return used >= limit;
}

/** Habilitar ocupa vaga nova? A sessão só de aquecimento já ocupa a dela desde a criação. */
export function enablingNeedsSlot(item: WarmerSessionItem): boolean {
  return item.number === null && !item.dedicated;
}
