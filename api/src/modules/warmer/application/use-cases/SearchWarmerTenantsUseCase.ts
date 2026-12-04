import {
  SearchTenantsByProductUseCase,
  TENANT_PRODUCT_SEARCH_LIMIT,
  TENANT_PRODUCT_SEARCH_MIN,
} from '../../../tenants/application/use-cases/SearchTenantsByProductUseCase';
import type { ITenantProductSearch, TenantProductMatch } from '../../../tenants/domain/contracts/ITenantProductSearch';

export const WARMER_TENANT_SEARCH_MIN = TENANT_PRODUCT_SEARCH_MIN;
export const WARMER_TENANT_SEARCH_LIMIT = TENANT_PRODUCT_SEARCH_LIMIT;

export type WarmerTenantMatch = TenantProductMatch;

/** Contas para o super admin liberar o Aquecedor: a busca por produto de `tenants`, presa em `WARMER`. */
export class SearchWarmerTenantsUseCase extends SearchTenantsByProductUseCase {
  constructor(tenants: ITenantProductSearch) {
    super(tenants, 'WARMER');
  }
}
