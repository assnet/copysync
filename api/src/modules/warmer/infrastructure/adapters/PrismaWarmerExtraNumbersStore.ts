import type { PrismaClient } from '@prisma/client';
import type { IWarmerExtraNumbersStore } from '../../application/use-cases/WarmerExtraNumbersUseCases';
import { WARMER_LIMIT_KEYS } from '../../domain/services/warmerLimits';

/** Chave por conta, fora dos presets: a sincronização do plano não a toca. */
export class PrismaWarmerExtraNumbersStore implements IWarmerExtraNumbersStore {
  constructor(private readonly prisma: Pick<PrismaClient, 'tenant' | 'tenantEntitlement'>) {}

  async findTenant(tenantId: string): Promise<{ name: string; status: string; planSlug: string | null; source: 'ADMIN' | 'BILLING' | null } | null> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, status: true, tenantProducts: { where: { product: 'WARMER' }, select: { planSlug: true, source: true } } },
    });
    if (!tenant) return null;
    const row = tenant.tenantProducts[0];
    // Mesma leitura do mapper de `tenant_products`: o que não é ADMIN é cobrança.
    const source = row ? (row.source === 'ADMIN' ? 'ADMIN' : 'BILLING') : null;
    return { name: tenant.name, status: tenant.status, planSlug: row?.planSlug ?? null, source };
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
