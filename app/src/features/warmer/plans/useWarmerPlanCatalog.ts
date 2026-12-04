import { useMemo } from 'react';
import { useShowcaseLimits } from '@/components/planShowcase';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant } from '@/contexts/TenantContext';
import { warmerService } from '@/services/warmer.service';
import { withWarmerPlanLimits, type WarmerPlanCatalogItem } from './catalog';

/**
 * Planos da vitrine com o limite gravado (`GET /warmer/plans`), o mesmo que a conta recebe ao assinar. Enquanto
 * carrega ou se a leitura falhar, vale o do catálogo fixo; preço e textos são sempre do catálogo.
 */
export function useWarmerPlanCatalog(): readonly WarmerPlanCatalogItem[] {
  const { user } = useAuth();
  const { activeTenantId } = useTenant();
  const live = useShowcaseLimits(user ? `warmer:${user.id}:${activeTenantId ?? ''}` : null, () => warmerService.getPlans());
  return useMemo(() => withWarmerPlanLimits(live), [live]);
}
