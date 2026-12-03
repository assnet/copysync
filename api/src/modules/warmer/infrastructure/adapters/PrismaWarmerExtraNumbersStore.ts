import type { PrismaClient } from '@prisma/client';
import type { IWarmerExtraNumbersStore } from '../../application/use-cases/WarmerExtraNumbersUseCases';
import { WARMER_LIMIT_KEYS } from '../../domain/services/warmerLimits';

/** Chave por conta, fora dos presets: a sincronização do plano não a toca. */
export class PrismaWarmerExtraNumbersStore implements IWarmerExtraNumbersStore {
  constructor(private readonly prisma: Pick<PrismaClient, 'tenant' | 'tenantEntitlement'>) {}

  async tenantExists(tenantId: string): Promise<boolean> {
    return (await this.prisma.tenant.count({ where: { id: tenantId } })) > 0;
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
