import { useMemo } from 'react';
import { useShowcaseLimits } from '@/components/planShowcase';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant } from '@/contexts/TenantContext';
import { saverService } from '@/services/saver.service';
import { withSaverPlanLimits, type SaverPlanCatalogItem } from './catalog';

/**
 * Planos da vitrine com os limites gravados (`GET /saver/plans`), os mesmos que a conta recebe ao assinar. Enquanto
 * carrega ou se a leitura falhar, valem os do catálogo fixo; preço e textos são sempre do catálogo.
 */
export function useSaverPlanCatalog(): readonly SaverPlanCatalogItem[] {
  const { user } = useAuth();
  const { activeTenantId } = useTenant();
  const live = useShowcaseLimits(user ? `saver:${user.id}:${activeTenantId ?? ''}` : null, () => saverService.getPlans());
  return useMemo(() => withSaverPlanLimits(live), [live]);
}
