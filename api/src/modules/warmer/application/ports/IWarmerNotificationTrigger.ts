import type { WarmerNotificationKind, WarmerRestrictionSignal } from '../../domain/enums/WarmerEnums';

interface WarmerNotificationTarget {
  numberId: string;
  tenantId: string;
  sessionId: string;
  /** Quando aconteceu (pausa, queda ou detecção). */
  at: Date;
}

export type WarmerNotificationRequest =
  | (WarmerNotificationTarget & { kind: WarmerNotificationKind.PAUSED | WarmerNotificationKind.DISCONNECTED })
  | (WarmerNotificationTarget & { kind: WarmerNotificationKind.RESTRICTION; signal: WarmerRestrictionSignal });

/**
 * Pedido de aviso por e-mail. Volta na hora e nunca lança: o envio segue sozinho, e públicos, teto de 24 h e
 * `notifications.enabled` são de quem implementa. O motor pode pedir o mesmo aviso várias vezes.
 */
export interface IWarmerNotificationTrigger {
  notify(request: WarmerNotificationRequest): void;
}
