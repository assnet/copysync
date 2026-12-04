import { Box, Grid, Typography } from '@mui/material';
import { PageHeader, SwipeCards } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant } from '@/contexts/TenantContext';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { SaverBillingPeriod } from '../plans/catalog';
import { SaverPlanCard } from '../plans/SaverPlanCard';
import { SaverFaq, SaverGuaranteeCard, SaverHighlights, SaverHonestNotice, SaverHowItWorks, SaverTrustStrip } from '../plans/SaverPlanGuide';
import { SaverPlansHero } from '../plans/SaverPlansHero';
import { saverPlansStrings as t } from '../plans/strings';
import { useSaverCurrentPlan } from '../plans/useSaverCurrentPlan';
import { useSaverPlanCatalog } from '../plans/useSaverPlanCatalog';

/**
 * Vitrine de planos do Saver (fora do guard de produto: é o destino do cadeado). Preço vem do
 * catálogo do painel, nunca da API; os limites são os gravados (`GET /saver/plans`), com o catálogo
 * como padrão; o plano atual vem de `GET /subscription` só para destaque.
 */
export function SaverPlansPage() {
  const [period, setPeriod] = usePersistedState<SaverBillingPeriod>('saverPlans.period', 'annual');
  const [faqOpen, setFaqOpen] = usePersistedState<string | null>('saverPlans.faq', null);
  const currentSlug = useSaverCurrentPlan();
  const plans = useSaverPlanCatalog();
  const { tenants, activeTenantId } = useTenant();
  const isSuperAdmin = useAuth().user?.isSuperAdmin === true;
  // ADMIN da conta ou super admin (que ativa planos pelo suporte); operador vê a orientação.
  const canSubscribe = isSuperAdmin || tenants.find((x) => x.id === activeTenantId)?.role === 'ADMIN';
  const initialKey = plans.find((p) => p.planSlug === currentSlug)?.tier
    ?? plans.find((p) => p.recommended)?.tier;

  return (
    <Box>
      <PageHeader title={t.page.title} subtitle={t.page.subtitle} />
      <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
        <SaverPlansHero period={period} onPeriodChange={setPeriod} />

        <SwipeCards
          ariaLabel={t.page.carouselLabel}
          initialKey={initialKey}
          items={plans.map((plan, index) => ({
            key: plan.tier,
            label: plan.name,
            content: <SaverPlanCard plan={plan} period={period} current={plan.planSlug === currentSlug} canSubscribe={canSubscribe} index={index} />,
          }))}
          renderGrid={(items) => (
            <Grid container spacing={2.5} alignItems="stretch" sx={{ mt: 2 }}>
              {items.map((item) => (
                <Grid item xs={12} md={4} key={item.key} sx={{ pt: { xs: 2, md: 0 } }}>{item.content}</Grid>
              ))}
            </Grid>
          )}
        />

        <Grid container spacing={2.5} alignItems="stretch" sx={{ mt: 1.5 }}>
          <Grid item xs={12} md={5}><SaverGuaranteeCard /></Grid>
          <Grid item xs={12} md={7}><SaverHonestNotice /></Grid>
        </Grid>

        <Box sx={{ mt: 6 }}><SaverHighlights /></Box>
        <Box sx={{ mt: 6 }}><SaverHowItWorks /></Box>
        <Box sx={{ mt: 6 }}><SaverFaq openId={faqOpen} onOpenChange={setFaqOpen} /></Box>
        <Box sx={{ mt: 5 }}><SaverTrustStrip /></Box>

        <Typography variant="caption" display="block" textAlign="center" color="text.secondary" sx={{ mt: 2.5 }}>
          {t.footnote}
        </Typography>
      </Box>
    </Box>
  );
}
