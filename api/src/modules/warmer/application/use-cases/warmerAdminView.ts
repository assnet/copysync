import type { WarmerAdminNumberRow } from '../../domain/contracts/IWarmerAdminReader';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';
import { warmerNumberState, type WarmerNumberState } from '../../domain/services/numberState';
import { dayAndPhase } from './warmerSessionView';

/** Linha do super admin com o estado, o dia e a fase já resolvidos. */
export interface WarmerAdminNumberDTO extends WarmerAdminNumberRow {
  state: WarmerNumberState;
  day: number;
  phase: number;
}

export function toWarmerAdminNumber(row: WarmerAdminNumberRow, settings: WarmerEngineSettings, now: Date): WarmerAdminNumberDTO {
  return {
    ...row,
    state: warmerNumberState(row.number, { status: row.sessionStatus, phone: row.sessionPhone }, settings.enabled),
    ...dayAndPhase(row.number, settings, now),
  };
}
