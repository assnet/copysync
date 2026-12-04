import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WarmerEngineSettingsRecord } from '../domain/contracts/IWarmerEngineSettingsRepository';
import { DEFAULT_ENGINE_SETTINGS } from '../domain/services/engineSettings';
import { RefreshingWarmerEngineSettingsProvider, WARMER_SETTINGS_READ_TIMEOUT_MS, WARMER_SETTINGS_REFRESH_MS } from './RefreshingWarmerEngineSettingsProvider';

const record = (enabled: boolean): WarmerEngineSettingsRecord => ({
  settings: { ...DEFAULT_ENGINE_SETTINGS, enabled }, updatedAt: new Date(), updatedById: null,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('configuração do motor em memória', () => {
  it('nasce com o motor desligado; linha apagada volta aos padrões', async () => {
    const get = vi.fn<() => Promise<WarmerEngineSettingsRecord | null>>().mockResolvedValueOnce(record(true)).mockResolvedValueOnce(null);
    const provider = new RefreshingWarmerEngineSettingsProvider({ get }, { warn: vi.fn() });
    expect(provider.current().enabled).toBe(false);
    expect(get).not.toHaveBeenCalled();
    await provider.refresh();
    expect(provider.current().enabled).toBe(true);
    await provider.refresh();
    expect(provider.current()).toEqual(DEFAULT_ENGINE_SETTINGS);
  });

  it('falha de leitura mantém o último valor bom e avisa uma vez por sequência', async () => {
    const warn = vi.fn();
    const get = vi.fn().mockResolvedValueOnce(record(true)).mockRejectedValue(new Error('banco fora'));
    const provider = new RefreshingWarmerEngineSettingsProvider({ get }, { warn });
    await provider.refresh();
    await provider.refresh();
    await provider.refresh();
    expect(provider.current().enabled).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('leitura antiga e lenta não sobrescreve a pedida depois', async () => {
    let release!: (r: WarmerEngineSettingsRecord) => void;
    const get = vi.fn().mockReturnValueOnce(new Promise((r) => (release = r))).mockResolvedValueOnce(record(false));
    const provider = new RefreshingWarmerEngineSettingsProvider({ get }, { warn: vi.fn() });
    const slow = provider.refresh();
    const latest = provider.refresh();
    await Promise.resolve();
    release(record(true));
    await Promise.all([slow, latest]);
    expect(provider.current().enabled).toBe(false);
  });

  it('leitura pendurada não trava as próximas', async () => {
    vi.useFakeTimers();
    const get = vi.fn().mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce(record(true));
    const provider = new RefreshingWarmerEngineSettingsProvider({ get }, { warn: vi.fn() });
    void provider.refresh();
    const second = provider.refresh();
    await vi.advanceTimersByTimeAsync(WARMER_SETTINGS_READ_TIMEOUT_MS);
    await second;
    expect(provider.current().enabled).toBe(true);
  });

  it('relê no intervalo até parar', async () => {
    vi.useFakeTimers();
    const get = vi.fn().mockResolvedValue(record(true));
    const provider = new RefreshingWarmerEngineSettingsProvider({ get }, { warn: vi.fn() });
    provider.start();
    provider.start();
    await vi.advanceTimersByTimeAsync(WARMER_SETTINGS_REFRESH_MS);
    expect(get).toHaveBeenCalledTimes(2);
    provider.stop();
    await vi.advanceTimersByTimeAsync(WARMER_SETTINGS_REFRESH_MS * 3);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
