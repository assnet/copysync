import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SaverEngineSettingsRecord } from '../domain/contracts/ISaverEngineSettings';
import { DEFAULT_SAVER_ENGINE_SETTINGS } from '../domain/services/saverEngineSettings';
import { RefreshingSaverEngineSettingsProvider, SAVER_SETTINGS_READ_TIMEOUT_MS, SAVER_SETTINGS_REFRESH_MS } from './RefreshingSaverEngineSettingsProvider';

const record = (extractionPaused: boolean): SaverEngineSettingsRecord => ({
  settings: { ...DEFAULT_SAVER_ENGINE_SETTINGS, extractionPaused }, updatedAt: new Date(), updatedById: null,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('configuração do motor do Saver em memória', () => {
  it('nasce com os padrões e sem leitura; linha apagada volta aos padrões', async () => {
    const get = vi.fn<() => Promise<SaverEngineSettingsRecord | null>>().mockResolvedValueOnce(record(true)).mockResolvedValueOnce(null);
    const provider = new RefreshingSaverEngineSettingsProvider({ get }, { warn: vi.fn() });
    expect(provider.current()).toEqual(DEFAULT_SAVER_ENGINE_SETTINGS);
    expect(provider.loaded).toBe(false);
    expect(get).not.toHaveBeenCalled();
    await provider.refresh();
    expect(provider.current().extractionPaused).toBe(true);
    expect(provider.loaded).toBe(true);
    await provider.refresh();
    expect(provider.current()).toEqual(DEFAULT_SAVER_ENGINE_SETTINGS);
  });

  it('sem linha gravada conta como carregada (padrões confirmados)', async () => {
    const provider = new RefreshingSaverEngineSettingsProvider({ get: vi.fn().mockResolvedValue(null) }, { warn: vi.fn() });
    await provider.refresh();
    expect(provider.loaded).toBe(true);
  });

  it('falha de leitura mantém o último valor bom e avisa uma vez por sequência', async () => {
    const warn = vi.fn();
    const get = vi.fn().mockResolvedValueOnce(record(true)).mockRejectedValue(new Error('banco fora'));
    const provider = new RefreshingSaverEngineSettingsProvider({ get }, { warn });
    await provider.refresh();
    await provider.refresh();
    await provider.refresh();
    expect(provider.current().extractionPaused).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('falha na primeira leitura não conta como carregada', async () => {
    const provider = new RefreshingSaverEngineSettingsProvider({ get: vi.fn().mockRejectedValue(new Error('banco fora')) }, { warn: vi.fn() });
    await provider.refresh();
    expect(provider.loaded).toBe(false);
  });

  it('leitura antiga e lenta não sobrescreve a pedida depois', async () => {
    let release!: (r: SaverEngineSettingsRecord) => void;
    const get = vi.fn().mockReturnValueOnce(new Promise((r) => (release = r))).mockResolvedValueOnce(record(false));
    const provider = new RefreshingSaverEngineSettingsProvider({ get }, { warn: vi.fn() });
    const slow = provider.refresh();
    const latest = provider.refresh();
    await Promise.resolve();
    release(record(true));
    await Promise.all([slow, latest]);
    expect(provider.current().extractionPaused).toBe(false);
  });

  it('leitura pendurada não trava as próximas', async () => {
    vi.useFakeTimers();
    const get = vi.fn().mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce(record(true));
    const provider = new RefreshingSaverEngineSettingsProvider({ get }, { warn: vi.fn() });
    void provider.refresh();
    const second = provider.refresh();
    await vi.advanceTimersByTimeAsync(SAVER_SETTINGS_READ_TIMEOUT_MS);
    await second;
    expect(provider.current().extractionPaused).toBe(true);
  });

  it('relê no intervalo até parar', async () => {
    vi.useFakeTimers();
    const get = vi.fn().mockResolvedValue(record(true));
    const provider = new RefreshingSaverEngineSettingsProvider({ get }, { warn: vi.fn() });
    provider.start();
    provider.start();
    await vi.advanceTimersByTimeAsync(SAVER_SETTINGS_REFRESH_MS);
    expect(get).toHaveBeenCalledTimes(2);
    provider.stop();
    await vi.advanceTimersByTimeAsync(SAVER_SETTINGS_REFRESH_MS * 3);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
