import { describe, expect, it } from 'vitest';
import {
  addPhase, diffSettings, fieldOf, groupOf, numberText, parseNumberText, removePhase, setNumberText, validateDraft, writePath,
  type SettingsDraft,
} from './settingsRules';
import { warmerSettingsStrings as s } from './strings/settings';
import { engineSettings } from './testFixtures';

const draft = (over: Partial<SettingsDraft> = {}): SettingsDraft => ({ base: null, values: engineSettings(), typed: {}, ...over });

describe('campos numéricos', () => {
  it('converte entre a unidade da tela e a da API', () => {
    expect(numberText(draft(), 'breaker.minDeliveryRate')).toBe('60');
    expect(numberText(draft(), 'media.maxBytes')).toBe('300');
    expect(parseNumberText('breaker.minDeliveryRate', '57')).toBe(0.57);
    expect(parseNumberText('media.maxBytes', '500')).toBe(512_000);
  });

  it.each(['', '1,5', '-1', '0', '11'])('texto fora da regra (%j) fica no campo, com erro, e não muda o valor', (text) => {
    const path = 'timeouts.sendingSeconds';
    const next = setNumberText(draft(), path, text);
    expect(numberText(next, path)).toBe(text);
    expect(next.values.timeouts.sendingSeconds).toBe(180);
    expect(validateDraft(next)[path]).toBe(s.errors.integer(60, 3600));
  });
});

describe('validateDraft', () => {
  it('o padrão da API passa', () => expect(validateDraft(draft())).toEqual({}));

  it.each([
    ['fases fora de ordem', 'phases.1.untilDay', 'phases.1.untilDay', 3],
    ['pausar acima de reduzir', 'health.pauseBelow', 'health.pauseBelow', 70],
    ['prazo de resposta menor que as esperas', 'delays.replySeconds', 'timeouts.replySeconds', [8, 1800]],
    ['prazo de resposta que não cabe no horário', 'activeHours', 'timeouts.replySeconds', { startMinute: 480, endMinute: 500, weekdaysMask: 127 }],
    ['e-mail inválido', 'notifications.platformEmails', 'notifications.platformEmails', ['a@b.com', 'errado']],
  ])('%s', (_, path, field, value) => {
    const errors = validateDraft(draft({ values: writePath(engineSettings(), path, value) }));
    expect(Object.keys(errors)).toEqual([field]);
  });
});

describe('fases', () => {
  it('a nova entra antes da última, que continua sem fim', () => {
    const { phases } = addPhase(draft()).values;
    expect(phases.map((p) => p.untilDay)).toEqual([3, 7, 14, 21, null]);
  });

  it('remover a última deixa a anterior sem fim e esquece textos digitados por índice', () => {
    const next = removePhase(draft({ typed: { 'phases.3.mediaPercent': 'x', retentionDays: '10' } }), 3);
    expect(next.values.phases.map((p) => p.untilDay)).toEqual([3, 7, null]);
    expect(next.typed).toEqual({ retentionDays: '10' });
  });
});

describe('diferença legível', () => {
  it('lista só o que mudou, com unidade e rótulo', () => {
    let next = writePath(engineSettings(), 'breaker.openMinutes', 90);
    next = writePath(next, 'delays.readSeconds', [4, 120]);
    next = writePath(next, 'notifications.platformEmails', ['a@b.com']);
    expect(diffSettings(engineSettings(), next).map(({ label, from, to }) => [label, from, to])).toEqual([
      [s.fields['delays.readSeconds'].label, '4 s a 1 min 30 s', '4 s a 2 min'],
      [s.fields['breaker.openMinutes'].label, '6 h', '1 h 30 min'],
      [s.fields['notifications.platformEmails'].label, s.allAdmins, 'a@b.com'],
    ]);
  });

  it('cada fase que mudou é uma linha', () => {
    const changes = diffSettings(engineSettings(), addPhase(draft()).values);
    expect(changes.map((c) => c.path)).toEqual(['phases.3', 'phases.4']);
    expect(changes[1]!.from).toBe(s.phases.absent);
  });
});

it('caminho da API leva ao campo e ao grupo da tela', () => {
  expect(fieldOf('notifications.platformEmails.2')).toBe('notifications.platformEmails');
  expect(fieldOf('activeHours.endMinute')).toBe('activeHours');
  expect(fieldOf('phases.1.untilDay')).toBe('phases.1.untilDay');
  expect(groupOf('phases.1.untilDay')).toBe('phases');
  expect(groupOf('media.maxBytes')).toBe('content');
});
