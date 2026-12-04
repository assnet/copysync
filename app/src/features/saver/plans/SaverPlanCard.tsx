import { Box, Button, Divider, Stack, Tooltip, Typography, alpha, useTheme } from '@mui/material';
import { ShowcaseFeature, ShowcasePlanFrame, ShowcasePrice, planShowcaseStrings as shared } from '@/components/planShowcase';
import { formatPrice } from '@/features/plans/strings';
import { saverAnnualSavings, saverCheckoutPath, saverPriceFor, type SaverBillingPeriod, type SaverPlanCatalogItem } from './catalog';
import { keepAt, keepCta, keepText, onKeep } from './saverPlansStyle';
import { saverPlansStrings as t } from './strings';

interface Props {
  plan: SaverPlanCatalogItem;
  period: SaverBillingPeriod;
  current: boolean;
  /** Só `ADMIN` assina; os demais veem a orientação. */
  canSubscribe: boolean;
  /** Posição na vitrine: escalona a animação de entrada. */
  index?: number;
}

/** `wide` = ocupa a faixa inteira (os dois limites ilimitados). */
function Stat({ value, label, color, wide = false }: { value: string; label: string; color: string; wide?: boolean }) {
  return (
    <Box aria-hidden sx={{ flex: 1, minWidth: 0 }}>
      {/* Valor longo ("Ilimitado", "10 milhões") encolhe a letra e mantém a altura da linha: o cartão não muda de tamanho */}
      <Typography component="span" sx={{ display: 'block', fontSize: value.length > 7 && !wide ? 20 : 26, fontWeight: 800, lineHeight: '29px', letterSpacing: -0.5, color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {value}
      </Typography>
      <Typography variant="caption" sx={{ display: 'block', mt: 0.25, fontWeight: 700, lineHeight: 1.25 }}>{label}</Typography>
    </Box>
  );
}

/** Cartão de um plano do Saver: grupos e contatos em destaque, preço do período e ação. Recomendado e plano atual marcados. */
export function SaverPlanCard({ plan, period, current, canSubscribe, index = 0 }: Props) {
  const theme = useTheme();
  const l = plan.limits;
  const annual = period === 'annual';
  const recommended = !!plan.recommended && !current;
  const savings = saverAnnualSavings(plan);
  const color = keepText(theme);
  const tone = keepAt(theme, 1);

  return (
    <ShowcasePlanFrame
      highlighted={recommended}
      gradient={`linear-gradient(135deg, ${keepAt(theme, 0)} 0%, ${keepAt(theme, 2)} 100%)`}
      accent={tone}
      badge={current ? t.card.current : recommended ? shared.card.recommended : undefined}
      badgeBackground={current ? `linear-gradient(${theme.palette.success.dark}, ${theme.palette.success.dark})` : keepCta(theme)}
      badgeColor={current ? '#fff' : onKeep(theme)}
      outlineColor={current ? theme.palette.success.main : undefined}
      index={index}
      data-plan={plan.planSlug}
      data-current={current ? 'true' : undefined}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
        <Box>
          <Typography variant="h6" component="h2">{plan.name}</Typography>
          {/* Duas linhas reservadas no desktop: os limites e o preço ficam na mesma altura nos três cartões */}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, minHeight: { md: '2.86em' } }}>{plan.tagline}</Typography>
        </Box>

        {/* O que muda entre os planos: quantos grupos e quantos contatos cabem */}
        <Box
          role="group"
          aria-label={`${t.limits.groups(l.groups)}. ${t.limits.contacts(l.contacts)}.`}
          sx={{
            display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.25, borderRadius: '12px', minHeight: 72,
            bgcolor: alpha(tone, theme.palette.mode === 'dark' ? 0.14 : 0.08), border: 1, borderColor: alpha(tone, 0.28),
          }}
        >
          {l.groups === null && l.contacts === null ? (
            <Stat wide value={t.headline.unlimited} label={t.headline.unlimitedLabel} color={color} />
          ) : (
            <>
              <Stat value={l.groups === null ? t.headline.unlimited : t.headline.groupsValue(l.groups)} label={t.headline.groupsLabel(l.groups)} color={color} />
              <Box aria-hidden sx={{ alignSelf: 'stretch', width: '1px', bgcolor: alpha(tone, 0.28) }} />
              <Stat value={l.contacts === null ? t.headline.unlimited : t.headline.contactsValue(l.contacts)} label={t.headline.contactsLabel(l.contacts)} color={color} />
            </>
          )}
        </Box>

        <Box>
          <ShowcasePrice
            price={formatPrice(saverPriceFor(plan, period))}
            annual={annual}
            savings={annual && savings.perMonth > 0 ? shared.card.savingsPerMonth(formatPrice(savings.perMonth)) : undefined}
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
                  href={saverCheckoutPath(plan.tier, period)}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={recommended
                    ? { backgroundImage: keepCta(theme), color: onKeep(theme), boxShadow: 'none', '&:hover': { backgroundImage: keepCta(theme), filter: 'brightness(1.06)', boxShadow: 'none' } }
                    : { color, borderColor: alpha(color, 0.5), '&:hover': { borderColor: color, bgcolor: alpha(color, 0.08) } }}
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
          <ShowcaseFeature color={color} label={t.limits.scans(l.groupScansPerDay)} hint={t.limits.scansHint} />
          <ShowcaseFeature color={color} label={t.limits.sessions(l.whatsappSessions)} />
          <ShowcaseFeature color={color} label={l.autoRefresh ? t.limits.autoRefresh : t.limits.noAutoRefresh} hint={l.autoRefresh ? t.limits.autoRefreshHint : undefined} />
          <ShowcaseFeature color={color} label={t.limits.exportFormats} />
          <ShowcaseFeature color={color} label={t.limits.cloud} hint={t.limits.cloudHint} />
        </Stack>

        <Typography variant="caption" sx={{ mt: 'auto', pt: 2, color: 'text.secondary', borderTop: '1px dashed', borderColor: 'divider' }}>
          {t.card.fit(plan.fit)}
        </Typography>
      </Box>
    </ShowcasePlanFrame>
  );
}
