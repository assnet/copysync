import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SharpImageTranscoder } from '../../../media/infrastructure/sharp/SharpImageTranscoder';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import { oggOpus } from '../services/warmerMediaFixtures';
import { WarmerMediaAssetUseCases } from './WarmerMediaAssetUseCases';

const assets = { list: vi.fn(), listEnabled: vi.fn(), findBySha256: vi.fn(), createIfAbsent: vi.fn(), setEnabled: vi.fn() };
const uploads = { beginConsume: vi.fn(), releaseConsume: vi.fn(), discard: vi.fn(), binPath: vi.fn() };
const files = { saveBuffer: vi.fn(), publicUrl: (name: string) => `https://cdn/media/${name}`, remove: vi.fn(), resolveLocalPath: () => null };
const audit = { create: vi.fn() };
const readFile = vi.fn();
const useCases = new WarmerMediaAssetUseCases({
  assets, uploads, files, audit, readFile, images: new SharpImageTranscoder(), settings: { get: async () => null },
});
const input = (kind: WarmerMessageKind) => ({ uploadId: 'up1', kind: kind as never, tenantId: 't1', userId: 'u1' });

beforeEach(() => {
  uploads.beginConsume.mockResolvedValue({ outcome: 'started', record: { sizeBytes: 100 } });
  uploads.binPath.mockReturnValue('/tmp/up1.bin');
  files.saveBuffer.mockImplementation(async (_b: Buffer, name: string) => files.publicUrl(name));
  assets.findBySha256.mockResolvedValue(null);
  assets.createIfAbsent.mockImplementation(async (i) => ({ asset: { id: 'm1', enabled: true, createdAt: new Date(0), ...i }, created: true }));
});

describe('WarmerMediaAssetUseCases.register', () => {
  it('nota de voz: guarda o arquivo, descarta o upload, audita e não expõe a chave do storage', async () => {
    const voice = oggOpus(2);
    readFile.mockResolvedValue(voice);
    const { asset, created } = await useCases.register(input(WarmerMessageKind.VOICE));
    expect(created).toBe(true);
    expect(files.saveBuffer).toHaveBeenCalledWith(voice, expect.stringMatching(/^warmer-[0-9a-f-]{36}\.ogg$/));
    expect(assets.createIfAbsent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'VOICE', mimeType: 'audio/ogg', sizeBytes: voice.length }));
    expect(asset.url).toMatch(/^https:\/\/cdn\/media\/warmer-/);
    expect(asset).not.toHaveProperty('storageKey');
    expect(uploads.discard).toHaveBeenCalledWith('up1');
    expect(audit.create).toHaveBeenCalledWith({
      userId: 'u1', action: 'WARMER_CONTENT_CHANGED', meta: { target: 'media', operation: 'create', assetId: 'm1', kind: 'VOICE' },
    });
  });

  it('foto sai em JPEG sem metadados, mesmo vindo em WebP', async () => {
    const webp = await sharp({ create: { width: 40, height: 20, channels: 3, background: 'red' } })
      .withExif({ IFD0: { Copyright: 'x' } }).webp().toBuffer();
    readFile.mockResolvedValue(webp);
    await useCases.register(input(WarmerMessageKind.IMAGE));
    const [saved, name] = files.saveBuffer.mock.calls[0]! as [Buffer, string];
    expect(name).toMatch(/\.jpg$/);
    const meta = await sharp(saved).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: 40 });
    expect(meta.exif).toBeUndefined();
  });

  it('tipo errado devolve o upload e não grava', async () => {
    readFile.mockResolvedValue(Buffer.from('texto'));
    await expect(useCases.register(input(WarmerMessageKind.IMAGE))).rejects.toMatchObject({ statusCode: 415 });
    expect(uploads.releaseConsume).toHaveBeenCalledWith('up1');
    expect(files.saveBuffer).not.toHaveBeenCalled();
  });

  it('acima de maxBytes é recusado sem ler o arquivo', async () => {
    uploads.beginConsume.mockResolvedValue({ outcome: 'started', record: { sizeBytes: 307_201 } });
    await expect(useCases.register(input(WarmerMessageKind.VOICE))).rejects.toMatchObject({ statusCode: 413 });
    expect(readFile).not.toHaveBeenCalled();
  });

  it('arquivo já no acervo não regrava', async () => {
    readFile.mockResolvedValue(oggOpus(2));
    assets.findBySha256.mockResolvedValue({ id: 'old', kind: 'VOICE', storageKey: 'warmer-old.ogg', sha256: 'x' });
    await expect(useCases.register(input(WarmerMessageKind.VOICE))).resolves.toMatchObject({ created: false, asset: { id: 'old' } });
    expect(files.saveBuffer).not.toHaveBeenCalled();
    expect(audit.create).not.toHaveBeenCalled();
  });

  it('corrida com o mesmo arquivo ou falha no banco apaga a cópia do storage', async () => {
    readFile.mockResolvedValue(oggOpus(2));
    assets.createIfAbsent.mockResolvedValueOnce({ asset: { id: 'old', kind: 'VOICE', storageKey: 'warmer-old.ogg' }, created: false });
    await useCases.register(input(WarmerMessageKind.VOICE));
    assets.createIfAbsent.mockRejectedValueOnce(new Error('db'));
    await expect(useCases.register(input(WarmerMessageKind.VOICE))).rejects.toThrow('db');
    expect(files.remove).toHaveBeenCalledTimes(2);
  });

  it.each([['not_found', 404], ['consumed', 404], ['in_progress', 409], ['incomplete', 409]])('upload %s → %i', async (outcome, status) => {
    uploads.beginConsume.mockResolvedValue({ outcome });
    await expect(useCases.register(input(WarmerMessageKind.VOICE))).rejects.toMatchObject({ statusCode: status });
  });
});

describe('WarmerMediaAssetUseCases.setEnabled', () => {
  it('liga/desliga com auditoria; inexistente = 404', async () => {
    assets.setEnabled.mockResolvedValueOnce({ id: 'm1', kind: 'IMAGE', enabled: false, storageKey: 'warmer-a.jpg' });
    await expect(useCases.setEnabled('m1', false, 'u1')).resolves.toMatchObject({ enabled: false, url: 'https://cdn/media/warmer-a.jpg' });
    expect(audit.create).toHaveBeenCalledWith(expect.objectContaining({ meta: expect.objectContaining({ operation: 'disable' }) }));
    assets.setEnabled.mockResolvedValueOnce(null);
    await expect(useCases.setEnabled('x', true, 'u1')).rejects.toMatchObject({ statusCode: 404 });
  });
});
