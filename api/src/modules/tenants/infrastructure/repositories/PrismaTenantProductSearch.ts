import type { PrismaClient } from '@prisma/client';
import type { ITenantProductSearch, TenantProductMatch } from '../../domain/contracts/ITenantProductSearch';
import type { ProductKey } from '../../domain/services/resolveProductAccess';

export class PrismaTenantProductSearch implements ITenantProductSearch {
  constructor(private readonly prisma: Pick<PrismaClient, 'tenant'>) {}

  async search(product: ProductKey, term: string, limit: number): Promise<TenantProductMatch[]> {
    // O Prisma não escapa os curingas do ILIKE.
    const contains = term.replace(/[\\%_]/g, '\\$&');
    const rows = await this.prisma.tenant.findMany({
      where: { OR: [{ name: { contains, mode: 'insensitive' } }, { slug: { contains, mode: 'insensitive' } }] },
      select: {
        id: true, name: true, slug: true, status: true,
        tenantProducts: { where: { product }, select: { status: true, planSlug: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map(({ tenantProducts: [row], ...tenant }) => ({
      ...tenant,
      productActive: row?.status === 'ACTIVE',
      planSlug: row?.planSlug ?? null,
    }));
  }
}
