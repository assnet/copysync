import type { PrismaClient } from '@prisma/client';
import type { IWarmerExtraNumbersStore } from '../../application/use-cases/WarmerExtraNumbersUseCases';
import { WARMER_LIMIT_KEYS } from '../../domain/services/warmerLimits';

/** Chave por conta, fora dos presets: a sincronização do plano não a toca. */
export class PrismaWarmerExtraNumbersStore implements IWarmerExtraNumbersStore {
  constructor(private readonly prisma: Pick<PrismaClient, 'tenant' | 'tenantEntitlement'>) {}

  async findTenant(tenantId: string): Promise<{ name: string; status: string; planSlug: string | null } | null> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, status: true, tenantProducts: { where: { product: 'WARMER' }, select: { planSlug: true } } },
    });
    return tenant && { name: tenant.name, status: tenant.status, planSlug: tenant.tenantProducts[0]?.planSlug ?? null };
  }

  async set(tenantId: string, extraNumbers: number): Promise<void> {
    const key = WARMER_LIMIT_KEYS.EXTRA_NUMBERS;
    await this.prisma.tenantEntitlement.upsert({
      where: { tenantId_key: { tenantId, key } },
      create: { tenantId, key, value: extraNumbers },
      update: { value: extraNumbers },
    });
  }
}
