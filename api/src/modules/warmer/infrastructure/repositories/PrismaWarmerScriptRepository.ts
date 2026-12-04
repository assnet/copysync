import { Prisma, type PrismaClient } from '@prisma/client';
import type { WarmerScript } from '../../domain/entities/WarmerEntities';
import type { IWarmerScriptRepository, SaveWarmerScriptInput } from '../../domain/contracts/IWarmerScriptRepository';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';

const ORDER = [{ title: 'asc' }, { id: 'asc' }] satisfies Prisma.WarmerScriptOrderByWithRelationInput[];

export class PrismaWarmerScriptRepository implements IWarmerScriptRepository {
  constructor(private readonly prisma: Pick<PrismaClient, 'warmerScript'>) {}

  async list(): Promise<WarmerScript[]> {
    return (await this.prisma.warmerScript.findMany({ orderBy: ORDER })).map(PrismaWarmerMapper.script);
  }

  async listEnabled(): Promise<WarmerScript[]> {
    return (await this.prisma.warmerScript.findMany({ where: { enabled: true }, orderBy: ORDER })).map(PrismaWarmerMapper.script);
  }

  async create({ actorId, ...data }: SaveWarmerScriptInput): Promise<WarmerScript> {
    return PrismaWarmerMapper.script(await this.prisma.warmerScript.create({ data: { ...data, updatedById: actorId } }));
  }

  async update(id: string, input: Parameters<IWarmerScriptRepository['update']>[1]): Promise<WarmerScript | null> {
    const { actorId, ...data } = input;
    const { count } = await this.prisma.warmerScript.updateMany({ where: { id }, data: { ...data, updatedById: actorId } });
    if (count === 0) return null;
    return PrismaWarmerMapper.script(await this.prisma.warmerScript.findUniqueOrThrow({ where: { id } }));
  }
}
