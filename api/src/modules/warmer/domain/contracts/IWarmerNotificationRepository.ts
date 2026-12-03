import type { WarmerNotificationAudience, WarmerNotificationKind } from '../enums/WarmerEnums';

export interface ReserveWarmerNotificationInput {
  numberId: string;
  kind: WarmerNotificationKind;
  audience: WarmerNotificationAudience;
  now: Date;
  /** Já houve aviso igual depois disto = não reserva (24 h atrás). */
  notSince: Date;
}

export interface IWarmerNotificationRepository {
  /** Registra o aviso ANTES do envio; false = teto atingido. Reservas concorrentes: só uma passa. */
  tryReserve(input: ReserveWarmerNotificationInput): Promise<boolean>;
}
