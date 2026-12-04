import type { ProductKey } from '../services/resolveProductAccess';

/** Conta achada na busca do super admin, com a situação de UM produto nela. */
export interface TenantProductMatch {
  id: string;
  name: string;
  slug: string;
  /** Situação da conta, não do produto. */
  status: string;
  productActive: boolean;
  /** Plano do produto; fica gravado mesmo com o produto desligado. */
  planSlug: string | null;
}

export interface ITenantProductSearch {
  /** Trecho do nome ou do slug, sem diferenciar maiúsculas, em ordem de nome. Qualquer conta, com ou sem o produto. */
  search(product: ProductKey, term: string, limit: number): Promise<TenantProductMatch[]>;
}
