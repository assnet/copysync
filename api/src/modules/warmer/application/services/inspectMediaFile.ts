import { sniffMediaType } from '../../../media/domain/services/sniffMediaType';
import type { WarmerMediaKind } from '../../domain/entities/WarmerEntities';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';

/** Lado exigido pelo WhatsApp para figurinha. */
export const STICKER_SIDE = 512;
/** O Opus conta amostras sempre a 48 kHz, qualquer que seja a taxa da gravação. */
const OPUS_SAMPLE_RATE = 48_000;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type MediaRejection = 'TYPE' | 'STICKER_SIZE' | 'VOICE_CODEC';

/** Confere os bytes contra o uso pedido, sem olhar nome nem tipo declarado. null = serve. */
export function rejectMediaFile(bytes: Buffer, kind: WarmerMediaKind): MediaRejection | null {
  const { mimeType } = sniffMediaType(bytes);
  switch (kind) {
    case WarmerMessageKind.IMAGE:
      return IMAGE_TYPES.has(mimeType) ? null : 'TYPE';
    case WarmerMessageKind.VOICE:
      if (mimeType !== 'audio/ogg') return 'TYPE';
      return oggOpusSeconds(bytes) === null ? 'VOICE_CODEC' : null;
    case WarmerMessageKind.STICKER: {
      if (mimeType !== 'image/webp') return 'TYPE';
      const size = webpSize(bytes);
      return size?.width === STICKER_SIDE && size.height === STICKER_SIDE ? null : 'STICKER_SIZE';
    }
  }
}

/** Tamanho no cabeçalho do WebP (estendido/animado, com perda ou sem perda). */
export function webpSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  switch (bytes.toString('latin1', 12, 16)) {
    case 'VP8X':
      return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
    case 'VP8 ':
      return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
    case 'VP8L': {
      const packed = bytes.readUInt32LE(21);
      return { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1 };
    }
    default:
      return null;
  }
}

/** Duração (mínimo 1 s) de um Ogg/Opus pela posição da última página; null = não é Opus ou está sem áudio. */
export function oggOpusSeconds(bytes: Buffer): number | null {
  const head = bytes.subarray(0, 256).indexOf('OpusHead', 0, 'latin1');
  const lastPage = bytes.lastIndexOf('OggS', undefined, 'latin1');
  if (head < 0 || lastPage <= 0 || bytes.length < lastPage + 14) return null;
  const samples = Number(bytes.readBigInt64LE(lastPage + 6)) - bytes.readUInt16LE(head + 10);
  return samples > 0 ? Math.max(1, Math.round(samples / OPUS_SAMPLE_RATE)) : null;
}
