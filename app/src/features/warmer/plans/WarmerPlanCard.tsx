import { Box, Button, Divider, Stack, Tooltip, Typography, alpha, useTheme } from '@mui/material';
import { Check, Info } from 'lucide-react';
import { AppIcon } from '@/components';
import { ShowcasePlanFrame, ShowcasePrice, planShowcaseStrings as shared } from '@/components/planShowcase';
import { formatPrice } from '@/features/plans/strings';
import { heatAt, heatCta, heatText, onHeat } from '../warmerStyle';
import { warmerAnnualSavings, warmerCheckoutPath, warmerPriceFor, type WarmerBillingPeriod, type WarmerPlanCatalogItem } from './catalog';
import { warmerPlansStrings as t } from './strings';

interface Props {
  plan: WarmerPlanCatalogItem;
  period: WarmerBillingPeriod;
  current: boolean;
  /** Só `ADMIN` assina; os demais veem a orientação. */
  canSubscribe: boolean;
  /** Posição na vitrine: escalona a animação de entrada. */
  index?: number;
}

function Feature({ label, hint }: { label: string; hint?: string }) {
  const theme = useTheme();
  return (
    <Stack direction="row" spacing={1} alignItems="flex-start" component="li">
      <Box sx={{ color: heatText(theme), display: 'inline-flex', pt: '3px' }}><AppIcon icon={Check} size="sm" strokeWidth={3} /></Box>
      <Typography variant="body2" sx={{ flex: 1, color: 'text.secondary', lineHeight: 1.45 }}>{label}</Typography>
      {hint && (
        <Tooltip title={hint} describeChild enterTouchDelay={0} arrow placement="top">
          <Box
            component="span"
            role="img"
            tabIndex={0}
            aria-label={hint}
            sx={{ color: 'text.secondary', display: 'inline-flex', pt: '3px', borderRadius: '50%', cursor: 'help', '&:focus-visible': { outline: '2px solid', outlineColor: heatText(theme), outlineOffset: 2 } }}
          >
            <AppIcon icon={Info} size="sm" />
          </Box>
        </Tooltip>
      )}
    </Stack>
  );
}

/** Cartão de um plano do Aquecedor: números incluídos, preço do período e ação. Recomendado e plano atual em destaque. */
export function WarmerPlanCard({ plan, period, current, canSubscribe, index = 0 }: Props) {
  const theme = useTheme();
  const annual = period === 'annual';
  const recommended = !!plan.recommended && !current;
  const savings = warmerAnnualSavings(plan);
  const heat = heatText(theme);

  return (
    <ShowcasePlanFrame
      highlighted={recommended}
      gradient={`linear-gradient(135deg, ${heatAt(theme, 0)} 0%, ${heatAt(theme, 1)} 100%)`}
      accent={heatAt(theme, 0.5)}
      badge={current ? t.card.current : recommended ? shared.card.recommended : undefined}
      badgeBackground={current ? `linear-gradient(${theme.palette.success.dark}, ${theme.palette.success.dark})` : heatCta(theme)}
      badgeColor={current ? '#fff' : onHeat(theme)}
      outlineColor={current ? theme.palette.success.main : undefined}
      index={index}
      data-plan={plan.planSlug}
      data-current={current ? 'true' : undefined}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
        <Box>
          <Typography variant="h6" component="h2">{plan.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{plan.tagline}</Typography>
        </Box>

        {/* O que muda entre os planos: quantos números aquecem juntos */}
        <Box
          aria-label={t.card.numbersAria(plan.numbers)}
          role="group"
          sx={{
            display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.25, borderRadius: '12px',
            bgcolor: alpha(heatAt(theme, 0.5), theme.palette.mode === 'dark' ? 0.14 : 0.08),
            border: 1, borderColor: alpha(heatAt(theme, 0.5), 0.28),
          }}
        >
          <Typography aria-hidden component="span" sx={{ fontSize: 34, fontWeight: 800, lineHeight: 1, letterSpacing: -1, color: heat, fontVariantNumeric: 'tabular-nums', minWidth: 34, textAlign: 'center' }}>
            {plan.numbers}
          </Typography>
          <Typography aria-hidden variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{t.card.numbers(plan.numbers)}</Typography>
        </Box>

        <Box>
          <ShowcasePrice
            price={formatPrice(warmerPriceFor(plan, period))}
            annual={annual}
            savings={annual ? shared.card.savingsPerMonth(formatPrice(savings.perMonth)) : undefined}
          />
          <Typography variant="caption" display="block" sx={{ mt: 1, color: 'text.secondary' }}>
            {annual ? t.card.annualOptions(plan.priceAnnualMonthly, plan.priceAnnualCash) : t.card.annualTeaser(plan.priceAnnualMonthly)}
          </Typography>
        </Box>

        <Box>
          {current ? (
            <Button fullWidth size="large" variant="outlined" color="success" disabled>{t.card.currentCta}</Button>
          ) : !canSubscribe ? (
            <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ py: 1.25 }}>{t.card.operatorHint}</Typography>
          ) : (
            <>
              <Tooltip title={t.card.ctaTooltip} describeChild arrow>
                <Button
                  fullWidth
                  size="large"
                  variant={recommended ? 'contained' : 'outlined'}
                  disableElevation
                  component="a"
                  href={warmerCheckoutPath(plan.tier, period)}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={recommended
                    ? { backgroundImage: heatCta(theme), color: onHeat(theme), boxShadow: 'none', '&:hover': { backgroundImage: heatCta(theme), filter: 'brightness(1.06)', boxShadow: 'none' } }
                    : { color: heat, borderColor: alpha(heat, 0.5), '&:hover': { borderColor: heat, bgcolor: alpha(heat, 0.08) } }}
                >
                  {shared.card.cta(plan.name)}
                </Button>
              </Tooltip>
              <Typography variant="caption" display="block" textAlign="center" color="text.secondary" sx={{ mt: 0.75 }}>
                {shared.card.ctaHint}
              </Typography>
            </>
          )}
        </Box>

        <Divider />

        <Stack spacing={1.25} component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
          <Feature label={t.features.cloud} hint={t.features.cloudHint} />
          <Feature label={t.features.ramp} hint={t.features.rampHint} />
          <Feature label={t.features.autoPause} hint={t.features.autoPauseHint} />
          <Feature label={t.features.email} />
          <Feature label={t.features.dedicated} hint={t.features.dedicatedHint} />
        </Stack>

        <Typography variant="caption" sx={{ mt: 'auto', pt: 2, color: 'text.secondary', borderTop: '1px dashed', borderColor: 'divider' }}>
          {t.card.fit(plan.fit)}
        </Typography>
      </Box>
    </ShowcasePlanFrame>
  );
}
