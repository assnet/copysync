import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { WarmerSessionRef } from '../../domain/contracts/IWarmerSessionReader';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import type { WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { warmerDayKey } from '../../domain/services/activeWindow';
import { DEFAULT_ENGINE_SETTINGS, type WarmerEngineSettings } from '../../domain/services/engineSettings';
import { warmerNumberState, type WarmerNumberState } from '../../domain/services/numberState';
import { rampDay, resolveRampPhase } from '../../domain/services/rampPolicy';

/** Direto do banco: o provider em memória só é relido nos processos que rodam o motor. */
export async function readEngineSettings(repo: Pick<IWarmerEngineSettingsRepository, 'get'>): Promise<WarmerEngineSettings> {
  return (await repo.get())?.settings ?? DEFAULT_ENGINE_SETTINGS;
}

/** Tudo que o cliente vê de um número (WARM-16): nunca contador, parceiro, texto nem nota. */
export interface WarmerSessionItemDTO {
  sessionId: string;
  name: string;
  phone: string | null;
  sessionStatus: string;
  dedicated: boolean;
  number: {
    id: string;
    state: WarmerNumberState;
    pauseReason: WarmerPauseReason | null;
    day: number;
    phase: number;
  } | null;
  /** Por que não dá para habilitar; só sem número. */
  unavailableReason: 'NOT_CONNECTED' | null;
}

export function dayAndPhase(number: WarmerNumber, settings: WarmerEngineSettings, now: Date): { day: number; phase: number } {
  const day = rampDay(number, warmerDayKey(now));
  return { day, phase: resolveRampPhase(day, settings.phases).number };
}

export function toWarmerSessionItem(
  session: WarmerSessionRef,
  number: WarmerNumber | null,
  settings: WarmerEngineSettings,
  now: Date,
): WarmerSessionItemDTO {
  const base = {
    sessionId: session.id,
    name: session.name,
    phone: session.phone,
    sessionStatus: session.status,
    dedicated: session.dedicated,
  };
  if (!number) {
    const ready = session.status === 'CONNECTED' && session.phone !== null;
    return { ...base, number: null, unavailableReason: ready ? null : 'NOT_CONNECTED' };
  }
  return {
    ...base,
    number: {
      id: number.id,
      state: warmerNumberState(number, session, settings.enabled),
      pauseReason: number.status === 'PAUSED' ? number.pauseReason : null,
      ...dayAndPhase(number, settings, now),
    },
    unavailableReason: null,
  };
}
