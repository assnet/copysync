import { DEFAULT_ENGINE_SETTINGS, type WarmerEngineSettings, type WarmerPhaseSettings } from './engineSettings';

/** Rampa fixa dos testes de regra (viradas nos dias 3, 7 e 14): não acompanha a mudança dos padrões. */
export const FIXTURE_PHASES: WarmerPhaseSettings[] = [
  { untilDay: 3, messagesPerDay: [8, 16], newPartnersPerDay: 2, mediaPercent: 0 },
  { untilDay: 7, messagesPerDay: [16, 35], newPartnersPerDay: 4, mediaPercent: 5 },
  { untilDay: 14, messagesPerDay: [30, 60], newPartnersPerDay: 6, mediaPercent: 10 },
  { untilDay: null, messagesPerDay: [20, 45], newPartnersPerDay: 4, mediaPercent: 10 },
];

/** Janela fixa dos testes: 08:00–22:00 em Brasília, todos os dias. */
export const FIXTURE_ACTIVE_HOURS: WarmerEngineSettings['activeHours'] = { startMinute: 480, endMinute: 1320, weekdaysMask: 127 };

/** Padrões com a rampa e a janela dos testes; sempre objeto novo. */
export function fixtureEngineSettings(over: Partial<WarmerEngineSettings> = {}): WarmerEngineSettings {
  return structuredClone({ ...DEFAULT_ENGINE_SETTINGS, phases: FIXTURE_PHASES, activeHours: FIXTURE_ACTIVE_HOURS, ...over });
}
