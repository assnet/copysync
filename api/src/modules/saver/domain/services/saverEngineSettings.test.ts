import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SAVER_ENGINE_SETTINGS,
  diffSaverEngineSettings,
  parseSaverEngineSettings,
  saverEngineTimings,
  validateSaverEngineSettings,
  type SaverEngineSettings,
} from './saverEngineSettings';

const valid = (over: Partial<SaverEngineSettings> = {}): Record<string, unknown> => ({
  ...DEFAULT_SAVER_ENGINE_SETTINGS,
  scanGapSeconds: [...DEFAULT_SAVER_ENGINE_SETTINGS.scanGapSeconds],
  ...over,
});

describe('configuração do motor do Saver', () => {
  it('os padrões são os tempos que o motor usava com as constantes fixas', () => {
    expect(DEFAULT_SAVER_ENGINE_SETTINGS.extractionPaused).toBe(false);
    expect(saverEngineTimings(DEFAULT_SAVER_ENGINE_SETTINGS)).toEqual({
      scanMinGapMs: 3_000,
      scanMaxGapMs: 5_000,
      pauseMs: 15 * 60_000,
      maxAttempts: 3,
      backoffBaseMs: 30_000,
      itemMaxAgeMs: 24 * 60 * 60_000,
      contactsAlertThreshold: 500_000,
    });
  });

  it('aceita os padrões e devolve uma cópia limpa', () => {
    const out = validateSaverEngineSettings(valid());
    expect(out).toEqual({ ok: true, value: { ...DEFAULT_SAVER_ENGINE_SETTINGS, scanGapSeconds: [3, 5] } });
  });

  it('aceita os extremos das faixas', () => {
    expect(validateSaverEngineSettings(valid({
      scanGapSeconds: [2, 600], pauseMinutes: 5, maxAttempts: 10, backoffBaseSeconds: 3600, itemMaxAgeHours: 168, contactsAlertThreshold: 1_000,
    })).ok).toBe(true);
  });

  it.each([
    ['formato que não é objeto', null, 'settings'],
    ['lista no lugar do objeto', [], 'settings'],
    ['campo desconhecido', { ...valid(), tickMs: 1 }, 'settings'],
    ['campo faltando', (() => { const v = valid(); delete v.maxAttempts; return v; })(), 'maxAttempts'],
    ['chave geral que não é boolean', valid({ extractionPaused: 'sim' as never }), 'extractionPaused'],
    ['intervalo que não é par', valid({ scanGapSeconds: [3] as never }), 'scanGapSeconds'],
    ['intervalo mínimo abaixo de 2 s', valid({ scanGapSeconds: [1, 5] }), 'scanGapSeconds.0'],
    ['intervalo máximo acima de 600 s', valid({ scanGapSeconds: [3, 601] }), 'scanGapSeconds.1'],
    ['intervalo invertido', valid({ scanGapSeconds: [9, 4] }), 'scanGapSeconds'],
    ['intervalo fracionado', valid({ scanGapSeconds: [3.5, 5] }), 'scanGapSeconds.0'],
    ['pausa abaixo de 5 min', valid({ pauseMinutes: 4 }), 'pauseMinutes'],
    ['pausa acima de um dia', valid({ pauseMinutes: 1441 }), 'pauseMinutes'],
    ['zero tentativas', valid({ maxAttempts: 0 }), 'maxAttempts'],
    ['tentativas demais', valid({ maxAttempts: 11 }), 'maxAttempts'],
    ['backoff curto demais', valid({ backoffBaseSeconds: 9 }), 'backoffBaseSeconds'],
    ['idade zero', valid({ itemMaxAgeHours: 0 }), 'itemMaxAgeHours'],
    ['idade acima de uma semana', valid({ itemMaxAgeHours: 169 }), 'itemMaxAgeHours'],
    ['alerta abaixo do piso', valid({ contactsAlertThreshold: 999 }), 'contactsAlertThreshold'],
    ['número em texto', valid({ pauseMinutes: '15' as never }), 'pauseMinutes'],
  ])('recusa %s apontando o campo', (_name, input, field) => {
    expect(validateSaverEngineSettings(input)).toMatchObject({ ok: false, field });
  });

  it('valor salvo ausente ou inválido vira os padrões inteiros', () => {
    expect(parseSaverEngineSettings(null)).toBe(DEFAULT_SAVER_ENGINE_SETTINGS);
    expect(parseSaverEngineSettings(valid({ pauseMinutes: 1 }))).toBe(DEFAULT_SAVER_ENGINE_SETTINGS);
    expect(parseSaverEngineSettings(valid({ pauseMinutes: 30 })).pauseMinutes).toBe(30);
  });

  it('a diferença traz só o que mudou', () => {
    const to = { ...DEFAULT_SAVER_ENGINE_SETTINGS, extractionPaused: true, scanGapSeconds: [4, 8] as [number, number] };
    expect(diffSaverEngineSettings(DEFAULT_SAVER_ENGINE_SETTINGS, to)).toEqual({
      extractionPaused: { from: false, to: true },
      scanGapSeconds: { from: [3, 5], to: [4, 8] },
    });
    expect(diffSaverEngineSettings(to, to)).toEqual({});
  });
});
