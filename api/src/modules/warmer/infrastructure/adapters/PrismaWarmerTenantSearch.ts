import type { PrismaClient } from '@prisma/client';
import type { IWarmerTenantSearch, WarmerTenantMatch } from '../../application/use-cases/SearchWarmerTenantsUseCase';

export class PrismaWarmerTenantSearch implements IWarmerTenantSearch {
  constructor(private readonly prisma: Pick<PrismaClient, 'tenant'>) {}

  async search(term: string, limit: number): Promise<WarmerTenantMatch[]> {
    // O Prisma não escapa os curingas do ILIKE.
    const contains = term.replace(/[\\%_]/g, '\\$&');
    const rows = await this.prisma.tenant.findMany({
      where: { OR: [{ name: { contains, mode: 'insensitive' } }, { slug: { contains, mode: 'insensitive' } }] },
      select: {
        id: true, name: true, slug: true, status: true,
        tenantProducts: { where: { product: 'WARMER' }, select: { status: true, planSlug: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map(({ tenantProducts: [warmer], ...tenant }) => ({
      ...tenant,
      productActive: warmer?.status === 'ACTIVE',
      planSlug: warmer?.planSlug ?? null,
    }));
  }
}
