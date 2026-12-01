import { describe, expect, it, vi } from 'vitest';
import { createWaVersionResolver, parseWaVersion, type WaVersion } from './baileysWaVersion';

const LIVE: WaVersion = [2, 3000, 1056616254];
const STALE: WaVersion = [2, 3000, 1043857760];

function setup(over: Partial<Parameters<typeof createWaVersionResolver>[0]> = {}) {
  let now = 1_000_000;
  const sources = {
    pinned: () => undefined as string | undefined,
    fromWaWeb: vi.fn(async () => ({ version: LIVE, isLatest: true })),
    fromLibRepo: vi.fn(async () => ({ version: STALE, isLatest: true })),
    now: () => now,
    ...over,
  };
  return { sources, resolver: createWaVersionResolver(sources), advance: (ms: number) => { now += ms; } };
}

describe('parseWaVersion', () => {
  it('aceita ponto ou vírgula e rejeita o resto', () => {
    expect(parseWaVersion('2.3000.1056616254')).toEqual(LIVE);
    expect(parseWaVersion(' 2, 3000, 1056616254 ')).toEqual(LIVE);
    expect(parseWaVersion('2.3000')).toBeNull();
    expect(parseWaVersion('a.b.c')).toBeNull();
    expect(parseWaVersion('')).toBeNull();
    expect(parseWaVersion(undefined)).toBeNull();
  });
});

describe('createWaVersionResolver', () => {
  it('usa a versão publicada pelo WhatsApp Web e cacheia', async () => {
    const { resolver, sources } = setup();
    expect(await resolver.resolve()).toEqual(LIVE);
    expect(await resolver.resolve()).toEqual(LIVE);
    expect(sources.fromWaWeb).toHaveBeenCalledTimes(1);
    expect(sources.fromLibRepo).not.toHaveBeenCalled();
  });

  it('aberturas simultâneas fazem uma única consulta', async () => {
    const { resolver, sources } = setup();
    await Promise.all(Array.from({ length: 30 }, () => resolver.resolve()));
    expect(sources.fromWaWeb).toHaveBeenCalledTimes(1);
  });

  it('trava manual vence e não consulta a rede', async () => {
    const { resolver, sources } = setup({ pinned: () => '2.3000.42' });
    expect(await resolver.resolve()).toEqual([2, 3000, 42]);
    expect(sources.fromWaWeb).not.toHaveBeenCalled();
  });

  it('WhatsApp Web fora: cai para o repositório da lib', async () => {
    const { resolver } = setup({ fromWaWeb: vi.fn(async () => { throw new Error('down'); }) });
    expect(await resolver.resolve()).toEqual(STALE);
  });

  it('fonte que devolve a embutida (isLatest false) não é cacheada', async () => {
    const fromWaWeb = vi.fn(async () => ({ version: STALE, isLatest: false }));
    const fromLibRepo = vi.fn(async () => ({ version: STALE, isLatest: false }));
    const { resolver, advance } = setup({ fromWaWeb, fromLibRepo });
    expect(await resolver.resolve()).toEqual(STALE);
    advance(61_000);
    await resolver.resolve();
    expect(fromWaWeb).toHaveBeenCalledTimes(2);
  });

  it('sem fonte e sem valor anterior devolve undefined (lib usa a embutida)', async () => {
    const boom = vi.fn(async () => { throw new Error('down'); });
    const { resolver } = setup({ fromWaWeb: boom, fromLibRepo: boom });
    expect(await resolver.resolve()).toBeUndefined();
  });

  it('recusa (405) derruba o cache, com no máximo uma nova consulta por minuto', async () => {
    const fromWaWeb = vi.fn(async () => ({ version: LIVE, isLatest: true }));
    const { resolver, sources, advance } = setup({ fromWaWeb });
    await resolver.resolve();
    resolver.reportRejected();
    expect(await resolver.resolve()).toEqual(LIVE); // dentro do intervalo: última boa, sem rede
    expect(sources.fromWaWeb).toHaveBeenCalledTimes(1);
    advance(61_000);
    fromWaWeb.mockResolvedValueOnce({ version: [2, 3000, 2000000000], isLatest: true });
    expect(await resolver.resolve()).toEqual([2, 3000, 2000000000]);
    expect(sources.fromWaWeb).toHaveBeenCalledTimes(2);
  });

  it('cache vence em 1 h', async () => {
    const { resolver, sources, advance } = setup();
    await resolver.resolve();
    advance(60 * 60 * 1000 + 1);
    await resolver.resolve();
    expect(sources.fromWaWeb).toHaveBeenCalledTimes(2);
  });
});
