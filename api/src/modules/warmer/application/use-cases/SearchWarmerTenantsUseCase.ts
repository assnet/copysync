import { ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import { assertWarmerPlatform, type WarmerPlatformActor } from './warmerActor';

export const WARMER_TENANT_SEARCH_MIN = 2;
export const WARMER_TENANT_SEARCH_LIMIT = 20;

export interface WarmerTenantMatch {
  id: string;
  name: string;
  slug: string;
  /** Situação da conta, não do produto. */
  status: string;
  productActive: boolean;
  planSlug: string | null;
}

export interface IWarmerTenantSearch {
  /** Trecho do nome ou do slug, sem diferenciar maiúsculas, em ordem de nome. */
  search(term: string, limit: number): Promise<WarmerTenantMatch[]>;
}

/** Contas para o super admin liberar. Sem auditoria, como o seletor de contas do Saver: não traz dado de uso. */
export class SearchWarmerTenantsUseCase {
  constructor(private readonly tenants: IWarmerTenantSearch) {}

  async execute(actor: WarmerPlatformActor, search: string): Promise<WarmerTenantMatch[]> {
    assertWarmerPlatform(actor);
    const term = search.trim();
    if (term.length < WARMER_TENANT_SEARCH_MIN) {
      throw new ValidationError(`Search must have at least ${WARMER_TENANT_SEARCH_MIN} characters`, { field: 'search' });
    }
    return this.tenants.search(term, WARMER_TENANT_SEARCH_LIMIT);
  }
}
