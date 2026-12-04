import type { IEntitlementSnapshotReader } from '../../../tenants/domain/contracts/IEntitlementSnapshotReader';
import type { IProductAccessReader } from '../../../tenants/domain/contracts/IProductAccessReader';
import { readWarmerSlotLimit } from '../../domain/services/warmerLimits';

export interface WarmerSlotSources {
  entitlements: IEntitlementSnapshotReader;
  products: Pick<IProductAccessReader, 'has'>;
}

/**
 * Vagas da conta. Sem o produto = 0, também para o super admin: os entitlements do plano antigo e os números extras
 * continuam gravados depois do cancelamento, e o motor ignora conta sem produto.
 */
export async function loadWarmerSlotLimit(src: WarmerSlotSources, tenantId: string): Promise<number> {
  const [active, snapshot] = await Promise.all([src.products.has(tenantId, 'WARMER'), src.entitlements.readAll(tenantId)]);
  return active ? readWarmerSlotLimit(snapshot) : 0;
}
