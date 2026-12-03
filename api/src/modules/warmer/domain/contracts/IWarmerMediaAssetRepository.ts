import type { WarmerMediaAsset } from '../entities/WarmerEntities';

export type NewWarmerMediaAsset = Pick<
  WarmerMediaAsset,
  'kind' | 'storageKey' | 'mimeType' | 'sizeBytes' | 'sha256' | 'createdById'
>;

/** Acervo de mídia da plataforma (sem tenant). */
export interface IWarmerMediaAssetRepository {
  list(): Promise<WarmerMediaAsset[]>;
  listEnabled(): Promise<WarmerMediaAsset[]>;
  findBySha256(sha256: string): Promise<WarmerMediaAsset | null>;
  /** `created: false` = o mesmo arquivo já existia (devolve o existente; o `storageKey` novo é descartável). */
  createIfAbsent(input: NewWarmerMediaAsset): Promise<{ asset: WarmerMediaAsset; created: boolean }>;
  /** null = não existe. */
  setEnabled(id: string, enabled: boolean): Promise<WarmerMediaAsset | null>;
}
