import { Box, Typography, alpha, useTheme } from '@mui/material';
import { BookUser, Cloud, FileDown, UsersRound, type LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components';
import { BillingPeriodToggle, REDUCED_MOTION, ShowcaseHero, planShowcaseStrings as shared } from '@/components/planShowcase';
import { saverMaxAnnualDiscountPercent, type SaverBillingPeriod } from './catalog';
import { contactTravel, keepAt, keepCta, keepText, onKeep } from './saverPlansStyle';
import { saverPlansStrings as t } from './strings';

const NODE = 48;
const FLOW_ICONS: readonly LucideIcon[] = [UsersRound, BookUser, FileDown];
const STEPS = [0, 1, 2] as const;

/** Trilho entre duas etapas, com um contato correndo de uma à outra. */
function FlowLink({ from }: { from: 0 | 1 }) {
  const theme = useTheme();
  const to = (from + 1) as 1 | 2;
  return (
    <Box
      aria-hidden
      sx={{
        position: 'relative', flex: 1, minWidth: 16, maxWidth: 72, height: 2, mt: `${NODE / 2 - 1}px`, borderRadius: 1,
        background: `linear-gradient(90deg, ${alpha(keepAt(theme, from), 0.55)}, ${alpha(keepAt(theme, to), 0.55)})`,
      }}
    >
      <Box
        sx={{
          position: 'absolute', top: -2, left: 0, width: 6, height: 6, borderRadius: '50%', bgcolor: keepAt(theme, to),
          '--travel': '40px', animation: `${contactTravel} 2.4s ease-in-out ${from * 1.2}s infinite backwards`,
          [REDUCED_MOTION]: { display: 'none' },
        }}
      />
    </Box>
  );
}

/** Grupos → contatos salvos → arquivo: o caminho que o produto faz, em três etapas. */
function GroupToFile() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  return (
    <Box
      component="ol"
      aria-label={t.hero.flowLabel}
      sx={{ listStyle: 'none', m: 0, p: 0, mt: 3, mx: 'auto', maxWidth: 480, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
    >
      {STEPS.map((step) => {
        const last = step === 2;
        const color = keepAt(theme, step);
        return (
          <Box key={t.hero.flow[step]} sx={{ display: 'contents' }}>
            {step > 0 && <FlowLink from={(step - 1) as 0 | 1} />}
            <Box component="li" sx={{ width: { xs: 86, sm: 112 }, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75 }}>
              {/* Ficha de agenda: quadrada e contornada; só o arquivo pronto vem preenchido */}
              <Box
                sx={{
                  width: NODE, height: NODE, borderRadius: '14px', display: 'grid', placeItems: 'center',
                  ...(last
                    ? { backgroundImage: `linear-gradient(135deg, ${keepAt(theme, 1)}, ${color})`, color: onKeep(theme), boxShadow: `0 8px 18px -8px ${alpha(color, 0.8)}` }
                    : { color, bgcolor: alpha(color, isDark ? 0.14 : 0.08), border: '1.5px solid', borderColor: alpha(color, isDark ? 0.55 : 0.45) }),
                }}
              >
                <AppIcon icon={FLOW_ICONS[step]!} size="md" />
              </Box>
              <Typography variant="caption" sx={{ fontWeight: 700, lineHeight: 1.25 }}>{t.hero.flow[step]}</Typography>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

/** O destaque da nuvem: roda com o computador desligado; o celular segue com a conta ativa. */
function CloudNote() {
  const theme = useTheme();
  const color = keepText(theme);
  return (
    <Box
      data-testid="saver-cloud"
      sx={{
        mt: 2.5, mx: 'auto', maxWidth: 520, px: 2, py: 1.25, borderRadius: '14px', textAlign: 'left',
        display: 'flex', alignItems: 'center', gap: 1.5,
        bgcolor: alpha(color, theme.palette.mode === 'dark' ? 0.12 : 0.07), border: '1px solid', borderColor: alpha(color, 0.3),
      }}
    >
      <Box aria-hidden sx={{ color, display: 'flex', flexShrink: 0 }}><AppIcon icon={Cloud} size="lg" /></Box>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.35 }}>{t.hero.cloud}</Typography>
        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', lineHeight: 1.35 }}>{t.hero.cloudDetail}</Typography>
      </Box>
    </Box>
  );
}

interface Props {
  period: SaverBillingPeriod;
  onPeriodChange: (period: SaverBillingPeriod) => void;
}

/** Herói da vitrine do Saver: selo de garantia, o que o produto entrega, o destaque da nuvem e o período. */
export function SaverPlansHero({ period, onPeriodChange }: Props) {
  const theme = useTheme();
  return (
    <ShowcaseHero
      icon={BookUser}
      eyebrow={t.hero.eyebrow}
      title={t.hero.title}
      lead={<><Box component="b" sx={{ color: 'text.primary', fontWeight: 700 }}>{t.hero.lead}</Box> {t.hero.leadDetail}</>}
      tint={{ main: keepAt(theme, 0), accent: keepAt(theme, 2) }}
      iconGradient={keepCta(theme)}
      onIcon={onKeep(theme)}
      eyebrowColor={keepText(theme)}
    >
      <GroupToFile />
      <CloudNote />
      <BillingPeriodToggle
        period={period}
        onPeriodChange={onPeriodChange}
        discountLabel={shared.period.discountUpTo(saverMaxAnnualDiscountPercent())}
        gradient={keepCta(theme)}
        onGradient={onKeep(theme)}
        minHeight={40}
        sx={{ mt: 3, boxShadow: `0 0 0 1px ${alpha(keepAt(theme, 1), 0.12)}` }}
      />
    </ShowcaseHero>
  );
}
