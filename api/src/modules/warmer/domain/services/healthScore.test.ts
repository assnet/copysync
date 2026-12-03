import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_SETTINGS } from './engineSettings';
import { computeHealthScore, HEALTH_RATE_WEIGHTS, healthLevel, type HealthTotals } from './healthScore';

const perfect: HealthTotals = { sent: 100, delivered: 100, read: 100, received: 100, failed: 0, rateLimited: 0, disconnects: 0 };
const empty: HealthTotals = { sent: 0, delivered: 0, read: 0, received: 0, failed: 0, rateLimited: 0, disconnects: 0 };
const score = (patch: Partial<HealthTotals>) => computeHealthScore({ ...perfect, ...patch })!;

describe('computeHealthScore', () => {
  it('sem sinais ruins é 100', () => {
    expect(computeHealthScore(perfect)).toBe(100);
    expect(score({ received: 300 })).toBe(100);
  });

  it('os pesos das taxas somam 100', () => {
    expect(Object.values(HEALTH_RATE_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it.each(['delivered', 'read', 'received'] as const)('cai (nunca sobe) conforme %s diminui', (key) => {
    const scores = [100, 80, 50, 20, 0].map((value) => score({ [key]: value }));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores.at(-1)).toBeLessThan(100);
  });

  it.each(['failed', 'rateLimited', 'disconnects'] as const)('cai (nunca sobe) conforme %s aumenta', (key) => {
    const scores = [0, 1, 2, 5, 50, 1000].map((value) => score({ [key]: value }));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores.at(-1)).toBeLessThan(100);
  });

  it('falta total de recibo de leitura quase não pesa', () => {
    expect(score({ read: 0 })).toBeGreaterThanOrEqual(98);
  });

  it('fica sempre entre 0 e 100', () => {
    expect(computeHealthScore({ ...empty, failed: 500, rateLimited: 50, disconnects: 50 })).toBe(0);
    expect(score({ delivered: 500, read: 500 })).toBe(100);
  });

  it('sem dado suficiente é neutra; evento ruim conta mesmo com poucas mensagens', () => {
    expect(computeHealthScore(empty)).toBeNull();
    expect(computeHealthScore({ ...empty, sent: 2 })).toBeNull();
    expect(computeHealthScore({ ...empty, sent: 2, rateLimited: 2 })).toBe(80);
  });
});

describe('healthLevel', () => {
  it('reduz abaixo de 60, pausa abaixo de 30 e ignora a nota neutra', () => {
    const { health } = DEFAULT_ENGINE_SETTINGS;
    expect([null, 100, 60, 59, 30, 29, 0].map((value) => healthLevel(value, health))).toEqual([
      'OK', 'OK', 'OK', 'REDUCED', 'REDUCED', 'CRITICAL', 'CRITICAL',
    ]);
  });
});
