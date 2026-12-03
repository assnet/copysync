import { describe, it, expect, vi, beforeEach } from 'vitest';

const warn = vi.hoisted(() => vi.fn());
vi.mock('../logger/logger', () => ({
  logger: { child: () => ({ warn, info: vi.fn(), error: vi.fn(), debug: vi.fn() }) },
}));

import { createMarketplaceFetch } from './createMarketplaceFetch';
import type { ProxySettingsProvider } from './ProxySettingsProvider';

const fakeDispatcher = { dispatch: vi.fn(), close: vi.fn() } as never;

function proxy(resolve: () => Promise<unknown>): ProxySettingsProvider {
  return { resolve: vi.fn(resolve) } as unknown as ProxySettingsProvider;
}

beforeEach(() => {
  warn.mockClear();
  vi.unstubAllGlobals();
});

describe('createMarketplaceFetch', () => {
  it('sem proxy → fetch direto, sem dispatcher', async () => {
    const fetchFn = vi.fn((_url: unknown, _init?: unknown) => Promise.resolve(new Response('ok')));
    vi.stubGlobal('fetch', fetchFn);
    const mk = createMarketplaceFetch('KABUM', proxy(async () => undefined));

    await mk('https://x');

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][1]).toBeUndefined();
  });

  it('com proxy → passa o dispatcher', async () => {
    const fetchFn = vi.fn((_url: unknown, _init?: unknown) => Promise.resolve(new Response('ok')));
    vi.stubGlobal('fetch', fetchFn);
    const mk = createMarketplaceFetch('MAGALU', proxy(async () => fakeDispatcher));

    await mk('https://x');

    expect((fetchFn.mock.calls[0][1] as { dispatcher?: unknown }).dispatcher).toBe(fakeDispatcher);
  });

  it('erro no proxy → reexecuta direto e loga', async () => {
    let call = 0;
    const fetchFn = vi.fn(async (_url: unknown, init?: { dispatcher?: unknown }) => {
      call++;
      if (call === 1 && init?.dispatcher) throw new Error('ECONNREFUSED');
      return new Response('ok');
    });
    vi.stubGlobal('fetch', fetchFn);
    const mk = createMarketplaceFetch('MAGALU', proxy(async () => fakeDispatcher));

    const res = await mk('https://x');

    expect(await res.text()).toBe('ok');
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect((fetchFn.mock.calls[1][1] as { dispatcher?: unknown } | undefined)?.dispatcher).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });

  it('407 em GET → fallback direto', async () => {
    let call = 0;
    const fetchFn = vi.fn((_url: unknown, _init?: unknown) => {
      call++;
      return Promise.resolve(new Response(call === 1 ? 'proxyauth' : 'ok', { status: call === 1 ? 407 : 200 }));
    });
    vi.stubGlobal('fetch', fetchFn);
    const mk = createMarketplaceFetch('AMAZON', proxy(async () => fakeDispatcher));

    const res = await mk('https://x');

    expect(res.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('502 em POST → NÃO reexecuta (não idempotente)', async () => {
    const fetchFn = vi.fn((_url: unknown, _init?: unknown) => Promise.resolve(new Response('bad', { status: 502 })));
    vi.stubGlobal('fetch', fetchFn);
    const mk = createMarketplaceFetch('MERCADO_LIVRE', proxy(async () => fakeDispatcher));

    const res = await mk('https://x', { method: 'POST' });

    expect(res.status).toBe(502);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
