import { useEffect, useState } from 'react';
import { useTenant } from '@/contexts/TenantContext';
import type { ProductKey } from '@/features/products/productAccess';
import { subscriptionService } from '@/services/subscription.service';

/**
 * Plano atual do tenant em um produto (`GET /subscription` → `products[]`). Só destaca o cartão da vitrine: falha
 * ou resposta antiga = nenhum destaque (a vitrine segue funcionando).
 */
export function useProductPlanSlug(product: ProductKey): string | null {
  const { activeTenantId } = useTenant();
  const [planSlug, setPlanSlug] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPlanSlug(null);
    subscriptionService.getSubscription()
      .then((sub) => {
        const item = sub.products?.find((p) => p.product === product);
        if (!cancelled) setPlanSlug(item?.planSlug ?? null);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [activeTenantId, product]);

  return planSlug;
}
