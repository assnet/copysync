import { createHash, randomUUID } from 'node:crypto';
import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import {
  MediaTooLargeError,
  UnsupportedMediaTypeError,
  UploadIncompleteError,
  UploadInProgressError,
  UploadNotFoundError,
} from '../../../../shared/errors/internal/MediaErrors';
import { NotFoundError } from '../../../../shared/errors/internal/ResourceErrors';
import { logger } from '../../../../shared/logger/logger';
import type { IImageTranscoder } from '../../../media/domain/contracts/IImageTranscoder';
import type { IMediaFileStore } from '../../../media/domain/contracts/IMediaFileStore';
import type { IUploadSessionStore } from '../../../media/domain/contracts/IUploadSessionStore';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerMediaAssetRepository } from '../../domain/contracts/IWarmerMediaAssetRepository';
import type { WarmerMediaAsset, WarmerMediaKind } from '../../domain/entities/WarmerEntities';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import { DEFAULT_ENGINE_SETTINGS } from '../../domain/services/engineSettings';
import { rejectMediaFile } from '../services/inspectMediaFile';

const IMAGE_MAX_SIDE = 1600;
const IMAGE_QUALITY = 82;

/** Acervo da plataforma como o super admin vê: `url` abre a prévia; a chave do storage não sai. */
export interface WarmerMediaAssetView extends Omit<WarmerMediaAsset, 'storageKey' | 'sha256'> {
  url: string;
}

export interface RegisterWarmerMediaInput {
  uploadId: string;
  /** WebP serve para foto e para figurinha: quem envia diz o uso. */
  kind: WarmerMediaKind;
  /** Dono do upload em partes: usuário e conta ativos quando o arquivo subiu. */
  tenantId: string;
  userId: string;
}

export interface WarmerMediaAssetDeps {
  assets: IWarmerMediaAssetRepository;
  settings: Pick<IWarmerEngineSettingsRepository, 'get'>;
  uploads: Pick<IUploadSessionStore, 'beginConsume' | 'releaseConsume' | 'discard' | 'binPath'>;
  files: Pick<IMediaFileStore, 'saveBuffer' | 'publicUrl' | 'remove' | 'resolveLocalPath'>;
  images: Pick<IImageTranscoder, 'resizeJpeg'>;
  audit: IAuditLogRepository;
  readFile: (path: string) => Promise<Buffer>;
}

/**
 * Acervo de mídia da plataforma: rotas só de super admin. O arquivo vai para o storage comum de mídia, o mesmo caminho
 * da foto das ofertas, porque quem envia é outro processo. Não há exclusão: desligar basta e as conversas antigas
 * continuam apontando para algo que existe.
 */
export class WarmerMediaAssetUseCases {
  constructor(private readonly deps: WarmerMediaAssetDeps) {}

  async list(): Promise<WarmerMediaAssetView[]> {
    return (await this.deps.assets.list()).map((asset) => this.toView(asset));
  }

  async setEnabled(id: string, enabled: boolean, actorId: string): Promise<WarmerMediaAssetView> {
    const asset = await this.deps.assets.setEnabled(id, enabled);
    if (!asset) throw new NotFoundError('WarmerMediaAsset', id);
    await this.record(actorId, enabled ? 'enable' : 'disable', asset);
    return this.toView(asset);
  }

  /** `created: false` = o mesmo arquivo já estava no acervo (como estava: ligado ou desligado). */
  async register(input: RegisterWarmerMediaInput): Promise<{ asset: WarmerMediaAssetView; created: boolean }> {
    const { uploads } = this.deps;
    const { uploadId } = input;
    const begun = await uploads.beginConsume(uploadId, input.tenantId, input.userId);
    if (begun.outcome === 'consumed' || begun.outcome === 'not_found') throw new UploadNotFoundError(undefined, { uploadId });
    if (begun.outcome === 'in_progress') throw new UploadInProgressError(undefined, { uploadId });
    if (begun.outcome === 'incomplete') throw new UploadIncompleteError(undefined, { uploadId });

    let stored: { asset: WarmerMediaAsset; created: boolean };
    try {
      stored = await this.store(input, begun.record.sizeBytes);
    } catch (err) {
      await quietly(uploadId, () => uploads.releaseConsume(uploadId));
      throw err;
    }
    await quietly(uploadId, () => uploads.discard(uploadId));
    if (stored.created) await this.record(input.userId, 'create', stored.asset);
    return { asset: this.toView(stored.asset), created: stored.created };
  }

  private async store(input: RegisterWarmerMediaInput, declaredBytes: number) {
    const { assets, files, readFile, settings, uploads } = this.deps;
    const { uploadId, kind } = input;
    const { maxBytes } = ((await settings.get())?.settings ?? DEFAULT_ENGINE_SETTINGS).media;
    if (declaredBytes > maxBytes) throw new MediaTooLargeError(undefined, { uploadId, maxBytes });
    const path = uploads.binPath(uploadId);
    if (!path) throw new UploadNotFoundError(undefined, { uploadId });

    const raw = await readFile(path);
    const reason = rejectMediaFile(raw, kind);
    if (reason) throw new UnsupportedMediaTypeError('File is not accepted for this media kind', { uploadId, kind, reason });

    const file = await this.prepare(raw, kind);
    // Regravar uma foto simples pode até aumentá-la; o teto vale para o que vai sair.
    if (file.bytes.length > maxBytes) throw new MediaTooLargeError(undefined, { uploadId, maxBytes });
    const sha256 = createHash('sha256').update(file.bytes).digest('hex');
    const existing = await assets.findBySha256(sha256);
    if (existing) return { asset: existing, created: false };

    const storageKey = `warmer-${randomUUID()}.${file.ext}`;
    const url = await files.saveBuffer(file.bytes, storageKey);
    try {
      const result = await assets.createIfAbsent({
        kind,
        storageKey,
        mimeType: file.mimeType,
        sizeBytes: file.bytes.length,
        sha256,
        createdById: input.userId,
      });
      if (!result.created) await this.removeFile(url, uploadId);
      return result;
    } catch (err) {
      await this.removeFile(url, uploadId);
      throw err;
    }
  }

  /** Foto sai sempre em JPEG novo: perde os metadados (localização da câmera) e o Android não exibe foto WebP. */
  private async prepare(raw: Buffer, kind: WarmerMediaKind): Promise<{ bytes: Buffer; mimeType: string; ext: string }> {
    switch (kind) {
      case WarmerMessageKind.IMAGE: {
        const { buffer } = await this.deps.images.resizeJpeg(raw, IMAGE_MAX_SIDE, IMAGE_QUALITY);
        return { bytes: buffer, mimeType: 'image/jpeg', ext: 'jpg' };
      }
      case WarmerMessageKind.VOICE:
        return { bytes: raw, mimeType: 'audio/ogg', ext: 'ogg' };
      case WarmerMessageKind.STICKER:
        return { bytes: raw, mimeType: 'image/webp', ext: 'webp' };
    }
  }

  /** O store local apaga por caminho; o remoto, pela URL (`resolveLocalPath` devolve null). */
  private removeFile(url: string, uploadId: string): Promise<void> {
    const { files } = this.deps;
    return quietly(uploadId, () => files.remove(files.resolveLocalPath(url) ?? url));
  }

  private record(userId: string, operation: 'create' | 'enable' | 'disable', asset: WarmerMediaAsset): Promise<void> {
    return this.deps.audit.create({
      userId,
      action: 'WARMER_CONTENT_CHANGED',
      meta: { target: 'media', operation, assetId: asset.id, kind: asset.kind },
    });
  }

  private toView({ storageKey, sha256: _sha256, ...asset }: WarmerMediaAsset): WarmerMediaAssetView {
    return { ...asset, url: this.deps.files.publicUrl(storageKey) };
  }
}

async function quietly(uploadId: string, action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (err) {
    logger.warn({ err, uploadId }, 'warmer: limpeza do upload de mídia falhou');
  }
}
