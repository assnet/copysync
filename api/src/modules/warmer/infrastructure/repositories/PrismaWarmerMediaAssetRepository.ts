import type { PrismaClient } from '@prisma/client';
import type { WarmerMediaAsset } from '../../domain/entities/WarmerEntities';
import type { IWarmerMediaAssetRepository, NewWarmerMediaAsset } from '../../domain/contracts/IWarmerMediaAssetRepository';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';

const toAsset = PrismaWarmerMapper.mediaAsset;

export class PrismaWarmerMediaAssetRepository implements IWarmerMediaAssetRepository {
  constructor(private readonly prisma: Pick<PrismaClient, 'warmerMediaAsset'>) {}

  async list(): Promise<WarmerMediaAsset[]> {
    return (await this.prisma.warmerMediaAsset.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] })).map(toAsset);
  }

  async listEnabled(): Promise<WarmerMediaAsset[]> {
    return (await this.prisma.warmerMediaAsset.findMany({ where: { enabled: true }, orderBy: { id: 'asc' } })).map(toAsset);
  }

  async findBySha256(sha256: string): Promise<WarmerMediaAsset | null> {
    const row = await this.prisma.warmerMediaAsset.findUnique({ where: { sha256 } });
    return row ? toAsset(row) : null;
  }

  async createIfAbsent(input: NewWarmerMediaAsset): Promise<{ asset: WarmerMediaAsset; created: boolean }> {
    const { count } = await this.prisma.warmerMediaAsset.createMany({ data: [input], skipDuplicates: true });
    const row = await this.prisma.warmerMediaAsset.findUniqueOrThrow({ where: { sha256: input.sha256 } });
    return { asset: toAsset(row), created: count > 0 };
  }

  async setEnabled(id: string, enabled: boolean): Promise<WarmerMediaAsset | null> {
    const { count } = await this.prisma.warmerMediaAsset.updateMany({ where: { id }, data: { enabled } });
    return count === 0 ? null : toAsset(await this.prisma.warmerMediaAsset.findUniqueOrThrow({ where: { id } }));
  }
}
