import type { PrismaClient } from '@prisma/client';
import type { IPlanPresetReader, PlanPresetSnapshot } from '../../domain/contracts/IPlanPresetReader';

export class PrismaPlanPresetReader implements IPlanPresetReader {
  constructor(private readonly prisma: Pick<PrismaClient, 'planEntitlementPreset'>) {}

  async snapshots(planSlugs: readonly string[], keys: readonly string[]): Promise<Record<string, PlanPresetSnapshot>> {
    if (planSlugs.length === 0 || keys.length === 0) return {};
    const rows = await this.prisma.planEntitlementPreset.findMany({
      where: { planSlug: { in: [...planSlugs] }, key: { in: [...keys] } },
      select: { planSlug: true, key: true, value: true },
    });
    const out: Record<string, PlanPresetSnapshot> = {};
    for (const r of rows) (out[r.planSlug] ??= {})[r.key] = r.value;
    return out;
  }
}
