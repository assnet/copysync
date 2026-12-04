import { describe, expect, it } from 'vitest';
import {
  MAX_SLOT_CELLS, accountProgress, accountSummaryText, buildJourney, describeJourney, isValidPlan, phaseRangeText, slotCells,
} from './journey';
import { warmerStrings as s } from './strings';
import type { WarmerNumber, WarmerPlan, WarmerSessionItem } from './types';

const plan: WarmerPlan = {
  phases: [{ phase: 1, fromDay: 1, untilDay: 3 }, { phase: 2, fromDay: 4, untilDay: 7 }, { phase: 3, fromDay: 8, untilDay: 14 }, { phase: 4, fromDay: 15, untilDay: null }],
};
const number = (over: Partial<WarmerNumber> = {}): WarmerNumber => ({ id: 'n', state: 'WARMING', pauseReason: null, day: 1, phase: 1, ...over });
const item = (n: WarmerNumber | null, over: Partial<WarmerSessionItem> = {}): WarmerSessionItem => ({
  sessionId: Math.random().toString(36), name: 'x', phone: '5511999990000', sessionStatus: 'CONNECTED', dedicated: false, number: n, unavailableReason: null, ...over,
});

describe('isValidPlan', () => {
  it.each([
    ['ausente', undefined],
    ['vazio', { phases: [] }],
    ['última fase com fim', { phases: [{ phase: 1, fromDay: 1, untilDay: 3 }] }],
    ['buraco entre fases', { phases: [{ phase: 1, fromDay: 1, untilDay: 3 }, { phase: 2, fromDay: 5, untilDay: null }] }],
    ['fase do meio sem fim', { phases: [{ phase: 1, fromDay: 1, untilDay: null }, { phase: 2, fromDay: 2, untilDay: null }] }],
    ['não começa no dia 1', { phases: [{ phase: 1, fromDay: 2, untilDay: null }] }],
  ])('recusa plano %s', (_, bad) => {
    expect(isValidPlan(bad as WarmerPlan | undefined)).toBe(false);
    expect(buildJourney(bad as WarmerPlan | undefined, 3)).toBeNull();
  });

  it('aceita o plano contínuo que termina na manutenção', () => {
    expect(isValidPlan(plan)).toBe(true);
  });
});

describe('buildJourney', () => {
  it.each([
    [1, { phase: 1, percent: 7, daysToNextPhase: 3, nextIsMaintenance: false, fills: [1 / 3, 0, 0] }],
    [3, { phase: 1, percent: 21, daysToNextPhase: 1, nextIsMaintenance: false, fills: [1, 0, 0] }],
    [5, { phase: 2, percent: 36, daysToNextPhase: 3, nextIsMaintenance: false, fills: [1, 0.5, 0] }],
    [12, { phase: 3, percent: 86, daysToNextPhase: 3, nextIsMaintenance: true, fills: [1, 1, 5 / 7] }],
    [14, { phase: 3, percent: 100, daysToNextPhase: 1, nextIsMaintenance: true, fills: [1, 1, 1] }],
  ])('dia %i: fase, percentual e trechos', (day, want) => {
    const j = buildJourney(plan, day)!;
    expect({ phase: j.phase, percent: j.percent, daysToNextPhase: j.daysToNextPhase, nextIsMaintenance: j.nextIsMaintenance }).toEqual(
      { phase: want.phase, percent: want.percent, daysToNextPhase: want.daysToNextPhase, nextIsMaintenance: want.nextIsMaintenance },
    );
    expect(j.segments.map((seg) => seg.fill)).toEqual(want.fills);
    expect(j.segments.filter((seg) => seg.current).map((seg) => seg.phase)).toEqual([want.phase]);
    expect(j).toMatchObject({ rampDays: 14, phaseCount: 4, inMaintenance: false });
  });

  it('dia 20: manutenção, tudo percorrido e nenhuma fase de subida atual', () => {
    const j = buildJourney(plan, 20)!;
    expect(j).toMatchObject({ phase: 4, inMaintenance: true, percent: 100, daysToNextPhase: null, nextIsMaintenance: false });
    expect(j.segments.every((seg) => seg.fill === 1 && !seg.current)).toBe(true);
  });

  it('plano só com manutenção e dia inválido não quebram', () => {
    expect(buildJourney({ phases: [{ phase: 1, fromDay: 1, untilDay: null }] }, 1)).toMatchObject({ inMaintenance: true, rampDays: 0, segments: [], percent: 100 });
    expect(buildJourney(plan, 0)).toMatchObject({ day: 1, phase: 1 });
    expect(buildJourney(plan, Number.NaN)).toMatchObject({ day: 1 });
  });
});

describe('describeJourney', () => {
  it('aquecendo: dia até a manutenção, fase e quando vem a próxima', () => {
    expect(describeJourney(buildJourney(plan, 5)!, true)).toEqual({
      headline: 'Dia 5 de 14', headlineSuffix: 'até a manutenção', phase: 'Fase 2 de 4',
      next: 'A fase 3 começa em 3 dias.', spoken: 'Dia 5 de 14 até a manutenção. Fase 2 de 4.',
    });
    expect(describeJourney(buildJourney(plan, 3)!, true).next).toBe('A fase 2 começa amanhã.');
  });

  it('última fase de subida aponta para a manutenção', () => {
    expect(describeJourney(buildJourney(plan, 12)!, true).next).toBe('A manutenção começa em 3 dias.');
    expect(describeJourney(buildJourney(plan, 14)!, true).next).toBe('A manutenção começa amanhã.');
  });

  it('manutenção: sem contagem regressiva', () => {
    expect(describeJourney(buildJourney(plan, 20)!, true)).toMatchObject({
      headline: s.journey.maintenanceHeadline, headlineSuffix: '', phase: 'Dia 20', next: s.journey.maintenanceNext, spoken: 'Em manutenção. Dia 20.',
    });
  });

  it('parado: avisa que a contagem não anda, em qualquer fase', () => {
    expect(describeJourney(buildJourney(plan, 5)!, false).next).toBe(s.journey.stopped);
    expect(describeJourney(buildJourney(plan, 20)!, false).next).toBe(s.journey.stopped);
  });

  it('faixa de dias de cada fase', () => {
    expect(plan.phases.map(phaseRangeText)).toEqual([
      'Fase 1: do dia 1 ao 3', 'Fase 2: do dia 4 ao 7', 'Fase 3: do dia 8 ao 14', 'Manutenção: a partir do dia 15',
    ]);
    expect(phaseRangeText({ phase: 2, fromDay: 4, untilDay: 4 })).toBe('Fase 2: dia 4');
  });
});

describe('andamento da conta', () => {
  const sessions = [
    item(number({ day: 5 })),
    item(number({ day: 20 })),
    item(number({ state: 'WAITING' })),
    item(number({ state: 'PAUSED', pauseReason: 'USER' })),
    item(number({ state: 'RESTRICTED', pauseReason: 'RESTRICTION' })),
    item(number({ state: 'DISCONNECTED' }), { sessionStatus: 'DISCONNECTED' }),
    item(null),
  ];

  it('conta só o estado dos números', () => {
    expect(accountProgress(sessions, plan)).toEqual({ enrolled: 6, warming: 2, inMaintenance: 1, resting: 1, attention: 2 });
  });

  it.each([
    [[], s.summary.none],
    [[item(null)], s.summary.none],
    [[item(number())], '1 número aquecendo agora.'],
    [[item(number()), item(number({ day: 20 }))], '2 números aquecendo agora. 1 já chegou à manutenção.'],
    [[item(number({ day: 20 }))], 'O seu número já está em manutenção.'],
    [[item(number({ state: 'WAITING' }))], s.summary.resting],
    [[item(number({ state: 'PAUSED', pauseReason: 'USER' }))], s.summary.allStopped],
    [[item(number()), item(number({ state: 'RESTRICTED', pauseReason: 'RESTRICTION' }))], '1 número aquecendo agora. 1 precisa da sua atenção.'],
  ])('resumo em frase (%#)', (rows, text) => {
    expect(accountSummaryText(accountProgress(rows, plan))).toBe(text);
  });

  it('o resumo nunca fala de mensagens, parceiros ou nota (WARM-16)', () => {
    const all = JSON.stringify([s.summary.none, s.summary.warming(2), s.summary.someMaintenance(2), s.summary.allMaintenance(2), s.summary.resting, s.summary.allStopped, s.summary.attention(2), s.journey]);
    expect(all).not.toMatch(/mensage|parceir|nota|banid|garant/i);
  });
});

describe('slotCells', () => {
  it('aquecendo, ocupada sem aquecer e livre, nessa ordem', () => {
    const rows = [item(number()), item(number({ state: 'PAUSED', pauseReason: 'USER' })), item(number({ state: 'WAITING' }))];
    expect(slotCells({ used: 3, limit: 5 }, rows)).toEqual(['hot', 'held', 'held', 'free', 'free']);
  });

  it('acima do limite mostra só as vagas do plano; sem plano, nenhuma', () => {
    expect(slotCells({ used: 3, limit: 2 }, [item(number()), item(number()), item(number())])).toEqual(['hot', 'hot']);
    expect(slotCells({ used: 0, limit: 0 }, [])).toEqual([]);
  });

  it('plano grande demais para marcar vaga a vaga fica no teto', () => {
    expect(slotCells({ used: 30, limit: 515 }, [])).toHaveLength(MAX_SLOT_CELLS);
  });
});
