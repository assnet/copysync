import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePolledRead } from './usePolledRead';

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

describe('usePolledRead', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('repete no intervalo e mantém o dado anterior enquanto lê e quando falha', async () => {
    const read = vi.fn().mockResolvedValueOnce('a').mockRejectedValueOnce(new Error('x')).mockResolvedValue('c');
    const { result } = renderHook(() => usePolledRead('k', read, 1000));
    await flush();
    expect(result.current.data).toBe('a');
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(result.current).toMatchObject({ data: 'a', failed: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(result.current).toMatchObject({ data: 'c', failed: false });
  });

  it('trocar a chave mantém o dado velho marcado e descarta a resposta atrasada', async () => {
    let finishOld: (v: string) => void = () => undefined;
    const read = vi.fn<(k: string) => Promise<string>>().mockImplementation(async (k) => k);
    const { result, rerender } = renderHook(({ k }) => usePolledRead(k, () => read(k), 1000), { initialProps: { k: 'a' } });
    await flush();
    read.mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }));
    rerender({ k: 'b' });
    expect(result.current).toMatchObject({ data: 'a', stale: true });
    rerender({ k: 'c' });
    await flush();
    await act(async () => { finishOld('b'); });
    expect(result.current).toMatchObject({ data: 'c', stale: false });
  });

  it('sem dado na tela não repete sozinha', async () => {
    const read = vi.fn().mockRejectedValue(new Error('x'));
    renderHook(() => usePolledRead('k', read, 1000));
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(read).toHaveBeenCalledTimes(1);
  });
});
