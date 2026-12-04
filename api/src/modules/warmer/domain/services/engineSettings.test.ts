import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_SETTINGS, parseEngineSettings, validateEngineSettings, type WarmerEngineSettings } from './engineSettings';
import { fixtureEngineSettings } from './engineSettingsFixture';
import { rampPlan } from './rampPolicy';

/** Configuração dos testes (rampa e janela fixas) com uma alteração. */
function settings(mutate: (s: any) => void): unknown {
  const copy = fixtureEngineSettings();
  mutate(copy);
  return copy;
}

function errorField(input: unknown): string | null {
  const result = validateEngineSettings(input);
  return result.ok ? null : result.field;
}

describe('validateEngineSettings', () => {
  it('aceita os padrões e mantém o motor desligado', () => {
    expect(validateEngineSettings(DEFAULT_ENGINE_SETTINGS)).toEqual({ ok: true, value: DEFAULT_ENGINE_SETTINGS });
    expect(DEFAULT_ENGINE_SETTINGS.enabled).toBe(false);
  });

  it('padrão: subida de 30 dias em 5 fases, janela das 06:00 às 23:30', () => {
    expect(rampPlan(DEFAULT_ENGINE_SETTINGS.phases)).toEqual([
      { phase: 1, fromDay: 1, untilDay: 5 },
      { phase: 2, fromDay: 6, untilDay: 12 },
      { phase: 3, fromDay: 13, untilDay: 21 },
      { phase: 4, fromDay: 22, untilDay: 30 },
      { phase: 5, fromDay: 31, untilDay: null },
    ]);
    expect(DEFAULT_ENGINE_SETTINGS.phases.map((p) => p.messagesPerDay)).toEqual([[6, 12], [12, 25], [25, 45], [35, 60], [40, 75]]);
    expect(DEFAULT_ENGINE_SETTINGS.activeHours).toEqual({ startMinute: 360, endMinute: 1410, weekdaysMask: 127 });
  });

  it.each<[string, (s: any) => void]>([
    ['turnsPerDialogue', (s) => (s.turnsPerDialogue = [8, 2])],
    ['delays.readSeconds', (s) => (s.delays.readSeconds = [90, 4])],
    ['phases.1.messagesPerDay', (s) => (s.phases[1].messagesPerDay = [35, 16])],
  ])('recusa faixa invertida em %s', (field, mutate) => {
    expect(errorField(settings(mutate))).toBe(field);
  });

  it('recusa fases fora de ordem ou sem a fase final aberta', () => {
    expect(errorField(settings((s) => (s.phases[1].untilDay = 3)))).toBe('phases.1.untilDay');
    expect(errorField(settings((s) => (s.phases[0].untilDay = null)))).toBe('phases.0.untilDay');
    expect(errorField(settings((s) => (s.phases[3].untilDay = 30)))).toBe('phases.3.untilDay');
    expect(errorField(settings((s) => (s.phases = [])))).toBe('phases');
  });

  it.each<[string, (s: any) => void]>([
    ['content.aiPercent', (s) => (s.content.aiPercent = 101)],
    ['phases.0.mediaPercent', (s) => (s.phases[0].mediaPercent = 101)],
    ['globalBreaker.openSharePercent', (s) => (s.globalBreaker.openSharePercent = 101)],
  ])('recusa percentual acima de 100 em %s', (field, mutate) => {
    expect(errorField(settings(mutate))).toBe(field);
  });

  it.each<[string, (s: any) => void]>([
    ['strategy', (s) => (s.strategy = 'RANDOM')],
    ['enabled', (s) => (s.enabled = 'true')],
    ['retentionDays', (s) => (s.retentionDays = '30')],
    ['maxDialoguesPerPairPerDay', (s) => (s.maxDialoguesPerPairPerDay = 1.5)],
    ['breaker.minDeliveryRate', (s) => delete s.breaker.minDeliveryRate],
    ['delays.unknown', (s) => (s.delays.unknown = 1)],
    ['activeHours.weekdaysMask', (s) => (s.activeHours.weekdaysMask = 0)],
    ['activeHours.endMinute', (s) => (s.activeHours.endMinute = s.activeHours.startMinute)],
    ['health.pauseBelow', (s) => (s.health.pauseBelow = 70)],
    ['restriction.minDistinctPeers', (s) => (s.restriction.minDistinctPeers = 1)],
    ['notifications.platformEmails.0', (s) => (s.notifications.platformEmails = ['sem-arroba'])],
  ])('aponta o campo errado: %s', (field, mutate) => {
    expect(errorField(settings(mutate))).toBe(field);
  });

  it('recusa prazo de resposta menor que a resposta mais lenta sorteável', () => {
    expect(errorField(settings((s) => (s.timeouts.replySeconds = 330)))).toBe('timeouts.replySeconds');
    expect(errorField(settings((s) => (s.timeouts.replySeconds = 331)))).toBeNull();
  });

  it('recusa janela em que o prazo de resposta não cabe: a conversa sem resposta nunca seria encerrada', () => {
    const window = (startMinute: number, endMinute: number) => errorField(settings((s) => Object.assign(s.activeHours, { startMinute, endMinute })));
    expect(window(480, 510)).toBe('timeouts.replySeconds');
    expect(window(1425, 15)).toBe('timeouts.replySeconds');
    expect(window(480, 515)).toBeNull();
    expect(window(1425, 20)).toBeNull();
    // Prazo de um dia: confere no mesmo horário do dia seguinte.
    expect(errorField(settings((s) => (s.timeouts.replySeconds = 86_400)))).toBeNull();
  });

  it('recusa valor que não é objeto', () => {
    for (const input of [null, undefined, [], 'x']) expect(errorField(input)).toBe('settings');
  });
});

describe('parseEngineSettings', () => {
  it('JSON inválido cai nos padrões por inteiro', () => {
    const broken = settings((s) => {
      s.enabled = true;
      s.content.aiPercent = 500;
    });
    for (const input of [null, 'x', [], broken]) expect(parseEngineSettings(input)).toEqual(DEFAULT_ENGINE_SETTINGS);
  });

  it('linha de versão anterior é completada com os padrões', () => {
    const parsed = parseEngineSettings({ enabled: true, media: { enabled: true }, removedField: 1 });
    expect(parsed).toEqual<WarmerEngineSettings>({
      ...DEFAULT_ENGINE_SETTINGS,
      enabled: true,
      media: { ...DEFAULT_ENGINE_SETTINGS.media, enabled: true },
    });
  });

  it('alterar o resultado não altera os padrões', () => {
    parseEngineSettings(null).phases[0]!.newPartnersPerDay = 99;
    expect(DEFAULT_ENGINE_SETTINGS.phases[0]!.newPartnersPerDay).toBe(2);
  });
});
