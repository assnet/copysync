import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import { oggOpusSeconds, rejectMediaFile, webpSize } from './inspectMediaFile';
import { oggOpus } from './warmerMediaFixtures';

const image = (width: number, height: number, background = '#3366cc80') =>
  sharp({ create: { width, height, channels: 4, background } });

const { IMAGE, VOICE, STICKER } = WarmerMessageKind;

describe('rejectMediaFile', () => {
  it('foto: JPEG, PNG e WebP pelo conteúdo', async () => {
    expect(rejectMediaFile(await image(20, 10).jpeg().toBuffer(), IMAGE)).toBeNull();
    expect(rejectMediaFile(await image(20, 10).png().toBuffer(), IMAGE)).toBeNull();
    expect(rejectMediaFile(await image(20, 10).webp().toBuffer(), IMAGE)).toBeNull();
    expect(rejectMediaFile(await image(20, 10).gif().toBuffer(), IMAGE)).toBe('TYPE');
    expect(rejectMediaFile(Buffer.from('<svg/>'), IMAGE)).toBe('TYPE');
  });

  it('figurinha: só WebP 512 × 512', async () => {
    expect(rejectMediaFile(await image(512, 512).webp().toBuffer(), STICKER)).toBeNull();
    expect(rejectMediaFile(await image(512, 500).webp().toBuffer(), STICKER)).toBe('STICKER_SIZE');
    expect(rejectMediaFile(await image(512, 512).png().toBuffer(), STICKER)).toBe('TYPE');
  });

  it('voz: só Ogg com Opus', () => {
    expect(rejectMediaFile(oggOpus(3), VOICE)).toBeNull();
    expect(rejectMediaFile(Buffer.from('OggS\0\0vorbis'.padEnd(60, '\0')), VOICE)).toBe('VOICE_CODEC');
    expect(rejectMediaFile(Buffer.from('ID3 mp3'), VOICE)).toBe('TYPE');
  });
});

describe('cabeçalhos', () => {
  it('tamanho do WebP com perda, sem perda e com transparência', async () => {
    expect(webpSize(await image(301, 77, '#ffffff').removeAlpha().webp().toBuffer())).toEqual({ width: 301, height: 77 });
    expect(webpSize(await image(301, 77).webp({ lossless: true }).toBuffer())).toEqual({ width: 301, height: 77 });
    expect(webpSize(await image(301, 77).webp().toBuffer())).toEqual({ width: 301, height: 77 });
    expect(webpSize(Buffer.from('RIFF0000WEBP'))).toBeNull();
  });

  it('duração do Opus', () => {
    expect(oggOpusSeconds(oggOpus(3))).toBe(3);
    expect(oggOpusSeconds(oggOpus(0.1))).toBe(1);
    expect(oggOpusSeconds(oggOpus(0))).toBeNull();
  });
});
