import { ForbiddenError } from '../../../../shared/errors/internal/AuthErrors';
import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import type { ITenantProductSearch, TenantProductMatch } from '../../domain/contracts/ITenantProductSearch';
import type { ProductKey } from '../../domain/services/resolveProductAccess';

export const TENANT_PRODUCT_SEARCH_MIN = 2;
export const TENANT_PRODUCT_SEARCH_LIMIT = 20;

/**
 * Contas para o super admin liberar um produto (concessão em `PUT /admin/tenants/:tenantId/products/:product`).
 * Um por produto, montado no container do módulo dono. Sem auditoria: só nome de conta e plano, nenhum dado de uso.
 */
export class SearchTenantsByProductUseCase {
  constructor(
    private readonly tenants: ITenantProductSearch,
    private readonly product: ProductKey,
  ) {}

  async execute(actor: { isSuperAdmin: boolean }, search: string): Promise<TenantProductMatch[]> {
    if (!actor.isSuperAdmin) throw new ForbiddenError('Super admin access required');
    const term = search.trim();
    if (term.length < TENANT_PRODUCT_SEARCH_MIN) {
      throw new ValidationError(`Search must have at least ${TENANT_PRODUCT_SEARCH_MIN} characters`, { field: 'search' });
    }
    return this.tenants.search(this.product, term, TENANT_PRODUCT_SEARCH_LIMIT);
  }
}
