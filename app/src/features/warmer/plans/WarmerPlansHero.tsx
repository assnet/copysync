import { Box, Typography, alpha, useTheme } from '@mui/material';
import { Cloud, Flame, MonitorOff, type LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components';
import { BillingPeriodToggle, ShowcaseHero, planShowcaseStrings as shared } from '@/components/planShowcase';
import { REDUCED_MOTION, flicker, haloPulse, heatAt, heatCta, heatGradient, heatText, onHeat, trackColor, travel } from '../warmerStyle';
import { warmerMaxAnnualDiscountPercent, type WarmerBillingPeriod } from './catalog';
import { warmerPlansStrings as t } from './strings';

const NODE = 44;
const CLOUD_NODES: ReadonlyArray<{ icon: LucideIcon; hot: boolean }> = [
  { icon: MonitorOff, hot: false },
  { icon: Cloud, hot: true },
  { icon: Flame, hot: true },
];

/** Trilho entre dois pontos do desenho; o quente leva um sinal correndo. */
function CloudLink({ hot }: { hot: boolean }) {
  const theme = useTheme();
  return (
    <Box aria-hidden sx={{ position: 'relative', flex: 1, minWidth: 16, maxWidth: 72, height: 2, mt: `${NODE / 2 - 1}px`, borderRadius: 1, background: hot ? heatGradient(theme, 0, 0.7) : `linear-gradient(90deg, ${trackColor(theme)}, ${heatAt(theme, 0)})` }}>
      {hot && (
        <Box
          sx={{
            position: 'absolute', top: -2, left: 0, width: 6, height: 6, borderRadius: '50%', bgcolor: heatAt(theme, 1),
            '--travel': '40px', animation: `${travel} 2.2s ease-in-out infinite`,
            [REDUCED_MOTION]: { display: 'none' },
          }}
        />
      )}
    </Box>
  );
}

/** Computador desligado → nuvem ligada → número aquecendo: o motivo de não precisar deixar nada aberto. */
function CloudAlwaysOn() {
  const theme = useTheme();
  return (
    <Box
      component="ul"
      aria-label={t.hero.cloudLabel}
      data-testid="warmer-cloud"
      sx={{ listStyle: 'none', m: 0, p: 0, mt: 3, mx: 'auto', maxWidth: 480, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
    >
      {CLOUD_NODES.map(({ icon, hot }, i) => (
        <Box key={t.hero.cloud[i]} sx={{ display: 'contents' }}>
          {i > 0 && <CloudLink hot={i === 2} />}
          <Box component="li" sx={{ width: { xs: 86, sm: 112 }, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75 }}>
            <Box
              sx={{
                position: 'relative', width: NODE, height: NODE, borderRadius: '50%', display: 'grid', placeItems: 'center',
                ...(hot
                  ? { backgroundImage: heatCta(theme), color: onHeat(theme) }
                  : { bgcolor: trackColor(theme), color: 'text.secondary' }),
              }}
            >
              {icon === Cloud && (
                <Box
                  aria-hidden
                  sx={{
                    position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid', borderColor: heatAt(theme, 0.5),
                    animation: `${haloPulse} 2.6s cubic-bezier(.2,.7,.3,1) infinite`,
                    [REDUCED_MOTION]: { display: 'none' },
                  }}
                />
              )}
              <AppIcon icon={icon} size="md" />
            </Box>
            <Typography variant="caption" sx={{ fontWeight: 700, lineHeight: 1.25, color: hot ? 'text.primary' : 'text.secondary' }}>
              {t.hero.cloud[i]}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
}

interface Props {
  period: WarmerBillingPeriod;
  onPeriodChange: (period: WarmerBillingPeriod) => void;
}

/** Herói da vitrine do Aquecedor: selo de garantia, mensagem "funciona com o computador desligado" e período. */
export function WarmerPlansHero({ period, onPeriodChange }: Props) {
  const theme = useTheme();
  return (
    <ShowcaseHero
      icon={Flame}
      eyebrow={t.hero.eyebrow}
      title={t.hero.title}
      lead={<><Box component="b" sx={{ color: 'text.primary', fontWeight: 700 }}>{t.hero.lead}</Box> {t.hero.leadDetail}</>}
      tint={{ main: heatAt(theme, 0.5), accent: heatAt(theme, 1) }}
      iconGradient={heatCta(theme)}
      onIcon={onHeat(theme)}
      eyebrowColor={heatText(theme)}
      iconSx={{ transformOrigin: '50% 90%', animation: `${flicker} 2.4s ease-in-out infinite`, [REDUCED_MOTION]: { animation: 'none' } }}
    >
      <CloudAlwaysOn />
      <BillingPeriodToggle
        period={period}
        onPeriodChange={onPeriodChange}
        discountLabel={shared.period.discountUpTo(warmerMaxAnnualDiscountPercent())}
        gradient={heatCta(theme)}
        onGradient={onHeat(theme)}
        minHeight={40}
        sx={{ mt: 3, boxShadow: `0 0 0 1px ${alpha(heatAt(theme, 0.5), 0.12)}` }}
      />
    </ShowcaseHero>
  );
}
