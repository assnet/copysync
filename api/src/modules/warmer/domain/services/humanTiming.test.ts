import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_SETTINGS } from './engineSettings';
import {
  drawDialogueGapMs,
  drawInteger,
  drawReadDelayMs,
  drawReplyDelayMs,
  drawTurns,
  drawTypingMs,
  MAX_TYPING_MS,
  MIN_TYPING_MS,
} from './humanTiming';

const { delays } = DEFAULT_ENGINE_SETTINGS;
const lowest = () => 0;
const highest = () => 1 - Number.EPSILON;

describe('ritmo humano', () => {
  it('todo tempo sorteado fica dentro da faixa configurada', () => {
    for (let i = 0; i <= 1000; i += 1) {
      const rng = () => Math.min(i / 1000, 1 - Number.EPSILON);
      expect(drawReadDelayMs(delays, rng)).toBeGreaterThanOrEqual(4_000);
      expect(drawReadDelayMs(delays, rng)).toBeLessThanOrEqual(90_000);
      expect(drawReplyDelayMs(delays, rng)).toBeGreaterThanOrEqual(8_000);
      expect(drawReplyDelayMs(delays, rng)).toBeLessThanOrEqual(240_000);
      expect(drawDialogueGapMs(delays, rng)).toBeGreaterThanOrEqual(12 * 60_000);
      expect(drawDialogueGapMs(delays, rng)).toBeLessThanOrEqual(90 * 60_000);
    }
  });

  it('turnos incluem as duas pontas da faixa', () => {
    expect(drawTurns(DEFAULT_ENGINE_SETTINGS, lowest)).toBe(2);
    expect(drawTurns(DEFAULT_ENGINE_SETTINGS, highest)).toBe(8);
    expect(drawInteger([5, 5], highest)).toBe(5);
  });

  it('digitando é proporcional ao texto, com piso e teto', () => {
    expect(drawTypingMs(30, delays, lowest)).toBe(10_000);
    expect(drawTypingMs(60, delays, lowest)).toBe(20_000);
    expect(drawTypingMs(0, delays, lowest)).toBe(MIN_TYPING_MS);
    expect(drawTypingMs(1000, delays, lowest)).toBe(MAX_TYPING_MS);
  });
});
