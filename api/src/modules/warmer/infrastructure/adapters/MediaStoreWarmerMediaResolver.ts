import { readFile } from 'node:fs/promises';
import { logger } from '../../../../shared/logger/logger';
import type { IMediaFileStore } from '../../../media/domain/contracts/IMediaFileStore';
import type { OutboundMedia } from '../../../messaging/domain/contracts/IMessagingEngine';
import type { IWarmerOutboundMediaResolver, ResolvedWarmerMedia } from '../../application/ports/IWarmerOutboundMediaResolver';
import { STICKER_SIDE, oggOpusSeconds } from '../../application/services/inspectMediaFile';
import type { WarmerMediaAsset } from '../../domain/entities/WarmerEntities';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';

/**
 * Acervo no storage comum de mídia: no worker separado o arquivo é baixado para um temporário (`dispose` apaga); com
 * disco local é o próprio arquivo, que `dispose` não toca.
 */
export class MediaStoreWarmerMediaResolver implements IWarmerOutboundMediaResolver {
  constructor(private readonly files: () => Pick<IMediaFileStore, 'acquireLocalFile' | 'publicUrl'>) {}

  async resolve(asset: WarmerMediaAsset): Promise<ResolvedWarmerMedia | null> {
    const files = this.files();
    const acquired = await files.acquireLocalFile(files.publicUrl(asset.storageKey));
    if (!acquired) return null;
    const dispose = async () => {
      try {
        await acquired.release();
      } catch (err) {
        logger.warn({ err, assetId: asset.id }, 'warmer: temporário de mídia não removido');
      }
    };
    try {
      const { filePath } = acquired;
      const base = { filePath, mimeType: asset.mimeType, sizeBytes: acquired.sizeBytes || asset.sizeBytes };
      return { media: { ...base, ...(await details(asset, filePath)) }, dispose };
    } catch (err) {
      await dispose();
      throw err;
    }
  }
}

async function details(
  asset: WarmerMediaAsset,
  filePath: string,
): Promise<Pick<OutboundMedia, 'kind' | 'durationSeconds' | 'width' | 'height'>> {
  switch (asset.kind) {
    case WarmerMessageKind.IMAGE:
      return { kind: 'image' };
    case WarmerMessageKind.VOICE:
      return { kind: 'voice', durationSeconds: oggOpusSeconds(await readFile(filePath)) };
    case WarmerMessageKind.STICKER:
      return { kind: 'sticker', width: STICKER_SIDE, height: STICKER_SIDE };
  }
}
