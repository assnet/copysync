import { describe, expect, it } from 'vitest';
import { isWithinActiveWindow, nextActiveStart, warmerDayKey, warmerDayStart } from './activeWindow';

/** Horário de Brasília (UTC−3). 2026-12-03 é quinta-feira. */
const at = (local: string) => new Date(`${local}:00-03:00`);
const day = { startMinute: 480, endMinute: 1320, weekdaysMask: 127 };
const night = { startMinute: 1320, endMinute: 360, weekdaysMask: 127 };
const THURSDAY = 1 << 4;
const MONDAY = 1 << 1;

describe('dia do motor', () => {
  it('vira à meia-noite de Brasília, não à de UTC', () => {
    expect(warmerDayKey(new Date('2026-12-04T02:59:59Z'))).toBe('2026-12-03');
    expect(warmerDayKey(new Date('2026-12-04T03:00:00Z'))).toBe('2026-12-04');
    expect(warmerDayStart(new Date('2026-12-04T02:59:59Z'))).toEqual(new Date('2026-12-03T03:00:00Z'));
  });
});

describe('isWithinActiveWindow', () => {
  it('inclui o início e exclui o fim', () => {
    expect(isWithinActiveWindow(at('2026-12-03T07:59'), day)).toBe(false);
    expect(isWithinActiveWindow(at('2026-12-03T08:00'), day)).toBe(true);
    expect(isWithinActiveWindow(at('2026-12-03T21:59'), day)).toBe(true);
    expect(isWithinActiveWindow(at('2026-12-03T22:00'), day)).toBe(false);
  });

  it('dia inteiro não fecha', () => {
    const full = { startMinute: 0, endMinute: 1440, weekdaysMask: 127 };
    expect(isWithinActiveWindow(at('2026-12-03T00:00'), full)).toBe(true);
    expect(isWithinActiveWindow(at('2026-12-03T23:59'), full)).toBe(true);
  });

  it('respeita os dias da semana', () => {
    expect(isWithinActiveWindow(at('2026-12-03T10:00'), { ...day, weekdaysMask: THURSDAY })).toBe(true);
    expect(isWithinActiveWindow(at('2026-12-04T10:00'), { ...day, weekdaysMask: THURSDAY })).toBe(false);
  });

  it('janela que cruza a meia-noite: a madrugada pertence ao dia do início', () => {
    const thursdayNight = { ...night, weekdaysMask: THURSDAY };
    expect(isWithinActiveWindow(at('2026-12-03T23:00'), thursdayNight)).toBe(true);
    expect(isWithinActiveWindow(at('2026-12-04T05:59'), thursdayNight)).toBe(true);
    expect(isWithinActiveWindow(at('2026-12-04T06:00'), thursdayNight)).toBe(false);
    expect(isWithinActiveWindow(at('2026-12-03T05:00'), thursdayNight)).toBe(false);
    expect(isWithinActiveWindow(at('2026-12-04T23:00'), thursdayNight)).toBe(false);
  });
});

describe('nextActiveStart', () => {
  it('dentro da janela é agora', () => {
    expect(nextActiveStart(at('2026-12-03T10:00'), day)).toEqual(at('2026-12-03T10:00'));
  });

  it('antes da abertura é hoje; depois do fim é amanhã', () => {
    expect(nextActiveStart(at('2026-12-03T05:00'), day)).toEqual(at('2026-12-03T08:00'));
    expect(nextActiveStart(at('2026-12-03T22:00'), day)).toEqual(at('2026-12-04T08:00'));
  });

  it('pula os dias desligados, até uma semana', () => {
    expect(nextActiveStart(at('2026-12-03T22:00'), { ...day, weekdaysMask: MONDAY })).toEqual(at('2026-12-07T08:00'));
    expect(nextActiveStart(at('2026-12-03T22:00'), { ...day, weekdaysMask: THURSDAY })).toEqual(at('2026-12-10T08:00'));
  });

  it('janela noturna abre na mesma noite', () => {
    expect(nextActiveStart(at('2026-12-03T06:00'), night)).toEqual(at('2026-12-03T22:00'));
  });
});
