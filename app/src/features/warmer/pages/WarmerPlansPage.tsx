import { Alert, AlertTitle, Box, Button, Grid, Paper, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { MessageCircle } from 'lucide-react';
import { AppIcon, PageHeader, SwipeCards } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant } from '@/contexts/TenantContext';
import { SUPPORT_CHAT_PATH } from '@/features/platformLinks/links';
import { useProductPlanSlug } from '@/features/subscription/useProductPlanSlug';
import { usePersistedState } from '@/hooks/usePersistedState';
import { WARMER_EXTRA_NUMBER_PRICE, WARMER_PLAN_CATALOG, type WarmerBillingPeriod } from '../plans/catalog';
import { WarmerPlanCard } from '../plans/WarmerPlanCard';
import { warmerPlansStrings as t } from '../plans/strings';

/**
 * Vitrine de planos do Aquecedor (fora do guard de produto: é o destino do cadeado). Preço vem do catálogo do
 * painel, nunca da API; o plano atual vem de `GET /subscription` só para destaque.
 */
export function WarmerPlansPage() {
  const [period, setPeriod] = usePersistedState<WarmerBillingPeriod>('warmerPlans.period', 'annual');
  const currentSlug = useProductPlanSlug('WARMER');
  const { tenants, activeTenantId } = useTenant();
  const isSuperAdmin = useAuth().user?.isSuperAdmin === true;
  // ADMIN da conta ou super admin (que ativa planos pelo suporte); operador vê a orientação.
  const canSubscribe = isSuperAdmin || tenants.find((x) => x.id === activeTenantId)?.role === 'ADMIN';
  const initialKey = WARMER_PLAN_CATALOG.find((p) => p.planSlug === currentSlug)?.tier
    ?? WARMER_PLAN_CATALOG.find((p) => p.recommended)?.tier;

  return (
    <Box>
      <PageHeader title={t.page.title} subtitle={t.page.subtitle} />
      <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, mt: 1 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            value={period}
            onChange={(_, v: WarmerBillingPeriod | null) => { if (v) setPeriod(v); }}
            aria-label={t.period.label}
          >
            <ToggleButton value="monthly" sx={{ minHeight: 44, px: 2.5 }}>{t.period.monthly}</ToggleButton>
            <ToggleButton value="annual" sx={{ minHeight: 44, px: 2.5 }}>{t.period.annual}</ToggleButton>
          </ToggleButtonGroup>
          {period === 'annual' && (
            <Typography variant="caption" color="text.secondary" textAlign="center">{t.period.annualHint}</Typography>
          )}
        </Box>

        <SwipeCards
          ariaLabel={t.page.carouselLabel}
          initialKey={initialKey}
          items={WARMER_PLAN_CATALOG.map((plan) => ({
            key: plan.tier,
            label: plan.name,
            content: <WarmerPlanCard plan={plan} period={period} current={plan.planSlug === currentSlug} canSubscribe={canSubscribe} />,
          }))}
          renderGrid={(items) => (
            <Grid container spacing={2.5} alignItems="stretch" sx={{ mt: 2 }}>
              {items.map((item) => (
                <Grid item xs={12} md={4} key={item.key}>{item.content}</Grid>
              ))}
            </Grid>
          )}
        />

        <Paper
          variant="outlined"
          component="section"
          aria-labelledby="warmer-extra-number"
          sx={{
            mt: 3, p: 2.5, borderRadius: 3, display: 'flex', gap: 2,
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

        <Alert severity="info" variant="outlined" sx={{ mt: 2.5 }}>
          <AlertTitle>{t.notice.title}</AlertTitle>
          {t.notice.body}
        </Alert>

        <Typography variant="caption" display="block" textAlign="center" color="text.secondary" sx={{ mt: 2.5 }}>
          {t.footnote}
        </Typography>
      </Box>
    </Box>
  );
}
