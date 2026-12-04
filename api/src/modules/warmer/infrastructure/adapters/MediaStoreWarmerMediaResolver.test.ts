import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { oggOpus } from '../../application/services/warmerMediaFixtures';
import type { WarmerMediaAsset } from '../../domain/entities/WarmerEntities';
import { MediaStoreWarmerMediaResolver } from './MediaStoreWarmerMediaResolver';

const acquireLocalFile = vi.fn();
const release = vi.fn();
const resolver = new MediaStoreWarmerMediaResolver(() => ({ acquireLocalFile, publicUrl: (n: string) => `https://cdn/${n}` }));
const asset = (kind: string, mimeType: string) => ({ id: 'm1', kind, mimeType, storageKey: 'warmer-a', sizeBytes: 10 }) as WarmerMediaAsset;
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'warmer-media-'));
  acquireLocalFile.mockResolvedValue({ filePath: '/tmp/a', sizeBytes: 20, release });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('MediaStoreWarmerMediaResolver', () => {
  it('foto e figurinha viram mídia da engine e o temporário é liberado uma vez', async () => {
    const image = await resolver.resolve(asset('IMAGE', 'image/jpeg'));
    expect(acquireLocalFile).toHaveBeenCalledWith('https://cdn/warmer-a');
    expect(image?.media).toEqual({ kind: 'image', filePath: '/tmp/a', mimeType: 'image/jpeg', sizeBytes: 20 });
    await image?.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect((await resolver.resolve(asset('STICKER', 'image/webp')))?.media).toMatchObject({ kind: 'sticker', width: 512, height: 512 });
  });

  it('nota de voz leva a duração', async () => {
    const filePath = path.join(dir, 'a.ogg');
    await writeFile(filePath, oggOpus(4));
    acquireLocalFile.mockResolvedValue({ filePath, sizeBytes: 20, release });
    expect((await resolver.resolve(asset('VOICE', 'audio/ogg')))?.media).toMatchObject({ kind: 'voice', durationSeconds: 4 });
  });

  it('arquivo sumiu = null; leitura com erro libera o temporário e lança', async () => {
    acquireLocalFile.mockResolvedValueOnce(null);
    await expect(resolver.resolve(asset('IMAGE', 'image/jpeg'))).resolves.toBeNull();
    acquireLocalFile.mockResolvedValueOnce({ filePath: path.join(dir, 'nada'), sizeBytes: 20, release });
    await expect(resolver.resolve(asset('VOICE', 'audio/ogg'))).rejects.toThrow();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('dispose nunca lança', async () => {
    release.mockRejectedValue(new Error('fs'));
    const resolved = await resolver.resolve(asset('IMAGE', 'image/jpeg'));
    await expect(resolved!.dispose()).resolves.toBeUndefined();
  });
});
