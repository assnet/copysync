import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_SETTINGS } from './engineSettings';
import { FIXTURE_PHASES } from './engineSettingsFixture';
import { dailyMessageCap, rampDay, rampPlan, resolveRampPhase, seededRng } from './rampPolicy';

const phases = FIXTURE_PHASES;
const { health } = DEFAULT_ENGINE_SETTINGS;
const cap = (patch: Partial<Parameters<typeof dailyMessageCap>[0]> = {}) =>
  dailyMessageCap({ numberId: 'n1', dayKey: '2026-12-03', phase: phases[0]!, healthScore: 100, ...patch }, health);

describe('resolveRampPhase', () => {
  it.each([
    [1, 1], [3, 1], [4, 2], [7, 2], [8, 3], [14, 3], [15, 4], [400, 4],
  ])('dia %i = fase %i', (day, number) => {
    expect(resolveRampPhase(day, phases)).toEqual({ number, settings: phases[number - 1] });
  });
});

describe('rampDay', () => {
  const today = '2026-12-03';

  it('o número recém-habilitado está no dia 1, antes e depois do 1º envio', () => {
    expect(rampDay({ activeDays: 0, lastActiveDayKey: null }, today)).toBe(1);
    expect(rampDay({ activeDays: 1, lastActiveDayKey: today }, today)).toBe(1);
  });

  it('não muda no meio do dia quando o 1º envio soma o dia', () => {
    expect(rampDay({ activeDays: 3, lastActiveDayKey: '2026-12-02' }, today)).toBe(4);
    expect(rampDay({ activeDays: 4, lastActiveDayKey: today }, today)).toBe(4);
  });

  it('dia parado não conta', () => {
    expect(rampDay({ activeDays: 3, lastActiveDayKey: '2026-11-01' }, today)).toBe(4);
  });
});

describe('dailyMessageCap', () => {
  it('fica na faixa da fase e varia entre dias e números', () => {
    const caps = Array.from({ length: 60 }, (_, i) => cap({ numberId: `n${i % 6}`, dayKey: `dia-${i}` }));
    expect(Math.min(...caps)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...caps)).toBeLessThanOrEqual(16);
    expect(new Set(caps).size).toBeGreaterThan(4);
  });

  it('não muda ao longo do mesmo dia', () => {
    expect(cap()).toBe(cap());
  });

  it('nota baixa reduz pelo fator; nota neutra não reduz; nunca chega a zero', () => {
    expect(cap({ healthScore: 59 })).toBe(Math.floor(cap() * 0.5));
    expect(cap({ healthScore: null })).toBe(cap());
    expect(cap({ healthScore: 10, phase: { ...phases[0]!, messagesPerDay: [1, 1] } })).toBe(1);
  });
});

describe('seededRng', () => {
  it('repete a sequência da semente, em [0, 1)', () => {
    const a = seededRng('x');
    const b = seededRng('x');
    const values = Array.from({ length: 1000 }, () => a());
    expect(values).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(values.reduce((sum, v) => sum + v, 0) / 1000).toBeCloseTo(0.5, 1);
  });
});

describe('rampPlan', () => {
  it('devolve só a faixa de dias de cada fase, com a última sem fim', () => {
    const plan = rampPlan(phases);
    expect(plan).toEqual([
      { phase: 1, fromDay: 1, untilDay: 3 },
      { phase: 2, fromDay: 4, untilDay: 7 },
      { phase: 3, fromDay: 8, untilDay: 14 },
      { phase: 4, fromDay: 15, untilDay: null },
    ]);
  });

  it('fase única é a manutenção desde o dia 1', () => {
    expect(rampPlan([{ ...phases[3]! }])).toEqual([{ phase: 1, fromDay: 1, untilDay: null }]);
  });
});
