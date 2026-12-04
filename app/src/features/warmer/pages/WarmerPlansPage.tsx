import { Box, Button, Grid, Paper, Tooltip, Typography } from '@mui/material';
import { MessageCircle } from 'lucide-react';
import { AppIcon, PageHeader, SwipeCards } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant } from '@/contexts/TenantContext';
import { SUPPORT_CHAT_PATH } from '@/features/platformLinks/links';
import { useProductPlanSlug } from '@/features/subscription/useProductPlanSlug';
import { usePersistedState } from '@/hooks/usePersistedState';
import { WARMER_EXTRA_NUMBER_PRICE, type WarmerBillingPeriod } from '../plans/catalog';
import { WarmerGuaranteeCard, WarmerHonestNotice, WarmerTrustStrip } from '../plans/WarmerPlanAssurance';
import { WarmerPlanCard } from '../plans/WarmerPlanCard';
import { WarmerFaq, WarmerHighlights, WarmerHowItWorks } from '../plans/WarmerPlanGuide';
import { WarmerPlansHero } from '../plans/WarmerPlansHero';
import { warmerPlansStrings as t } from '../plans/strings';
import { useWarmerPlanCatalog } from '../plans/useWarmerPlanCatalog';

/**
 * Vitrine de planos do Aquecedor (fora do guard de produto: é o destino do cadeado). Preço vem do catálogo do
 * painel, nunca da API; a quantidade de números é a gravada (`GET /warmer/plans`), com o catálogo como padrão; o
 * plano atual vem de `GET /subscription` só para destaque.
 */
export function WarmerPlansPage() {
  const [period, setPeriod] = usePersistedState<WarmerBillingPeriod>('warmerPlans.period', 'annual');
  const [faqOpen, setFaqOpen] = usePersistedState<string | null>('warmerPlans.faq', null);
  const currentSlug = useProductPlanSlug('WARMER');
  const plans = useWarmerPlanCatalog();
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
        <WarmerPlansHero period={period} onPeriodChange={setPeriod} />

        <SwipeCards
          ariaLabel={t.page.carouselLabel}
          initialKey={initialKey}
          items={plans.map((plan, index) => ({
            key: plan.tier,
            label: plan.name,
            content: <WarmerPlanCard plan={plan} period={period} current={plan.planSlug === currentSlug} canSubscribe={canSubscribe} index={index} />,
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
          <Grid item xs={12} md={5}><WarmerGuaranteeCard /></Grid>
          <Grid item xs={12} md={7}><WarmerHonestNotice /></Grid>
        </Grid>

        <Box sx={{ mt: 6 }}><WarmerHighlights /></Box>
        <Box sx={{ mt: 6 }}><WarmerHowItWorks /></Box>

        <Paper
          variant="outlined"
          component="section"
          aria-labelledby="warmer-extra-number"
          sx={{
            mt: 6, p: 2.5, borderRadius: '18px', display: 'flex', gap: 2,
            flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between',
          }}
        >
          <Box>
            <Typography id="warmer-extra-number" variant="subtitle1" component="h2" fontWeight={700}>{t.extra.title}</Typography>
            <Typography variant="body2" color="text.secondary">{t.extra.body(WARMER_EXTRA_NUMBER_PRICE)}</Typography>
          </Box>
          {canSubscribe && (
            <Tooltip title={t.extra.ctaTooltip} describeChild>
              <Button
                variant="outlined"
                component="a"
                href={SUPPORT_CHAT_PATH}
                target="_blank"
                rel="noopener noreferrer"
                startIcon={<AppIcon icon={MessageCircle} />}
                sx={{ flexShrink: 0, minHeight: 44 }}
              >
                {t.extra.cta}
              </Button>
            </Tooltip>
          )}
        </Paper>

        <Box sx={{ mt: 6 }}><WarmerFaq openId={faqOpen} onOpenChange={setFaqOpen} /></Box>

        <Box sx={{ mt: 5 }}><WarmerTrustStrip /></Box>

        <Typography variant="caption" display="block" textAlign="center" color="text.secondary" sx={{ mt: 2.5 }}>
          {t.footnote}
        </Typography>
      </Box>
    </Box>
  );
}
