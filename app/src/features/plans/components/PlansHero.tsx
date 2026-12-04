import { Box, Tooltip, useTheme, type Theme } from '@mui/material';
import { Crown } from 'lucide-react';
import { BillingPeriodToggle, ShowcaseHero } from '@/components/planShowcase';
import type { AffiliateProvider } from '@/types/api.types';
import { AFFILIATE_PROVIDERS } from '@/features/settings/affiliateProviders';
import { MarketplaceLogo } from '@/features/settings/components/MarketplaceLogo';
import { ANNUAL_DISCOUNT, type BillingPeriod } from '../catalog';
import { plansStrings as t } from '../strings';

/** Texto só para leitor de tela (mesmo padrão de `ChannelLimitsTable`). */
const visuallyHidden = {
  position: 'absolute', width: '1px', height: '1px', p: 0, m: '-1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0,
} as const;

/**
 * Selo por marketplace no banner: só para o que é exclusivo de um plano (Shein = MAX). Marketplace
 * liberado em todos os planos não leva selo, mesmo com limite diferente (ex.: etiquetas do ML).
 */
/**
 * Lojas com audiência "Só super admin" ainda fechada: fora do banner de `/plans` até a liberação.
 * A T24 (plano affiliate-marketplaces-expansion) tira cada loja daqui junto com o `catalog.ts`.
 */
const HIDDEN_IN_PLANS: ReadonlySet<AffiliateProvider> = new Set<AffiliateProvider>(['KABUM', 'MAGALU', 'ALIEXPRESS']);
const ADVERTISED_PROVIDERS = AFFILIATE_PROVIDERS.filter((spec) => !HIDDEN_IN_PLANS.has(spec.provider));

const PROVIDER_SEAL: Partial<Record<AffiliateProvider, { label: string; tooltip: string }>> = {
  SHEIN: { label: t.hero.sheinPlan, tooltip: t.hero.sheinTooltip },
};

export function ctaGradient(theme: Theme): string {
  return `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.secondary.main} 100%)`;
}

interface Props {
  period: BillingPeriod;
  onPeriodChange: (period: BillingPeriod) => void;
}

/** Banner da vitrine: ícone, título, lead, toggle mensal/anual e selo de garantia. Só tokens do tema. */
export function PlansHero({ period, onPeriodChange }: Props) {
  const theme = useTheme();
  const gradient = ctaGradient(theme);
  const discount = t.period.discount(Math.round(ANNUAL_DISCOUNT * 100));
  return (
    <ShowcaseHero
      icon={Crown}
      eyebrow={t.hero.eyebrow}
      title={t.hero.title}
      lead={<><Box component="b" sx={{ color: 'text.primary', fontWeight: 700 }}>{t.hero.lead}</Box> {t.hero.leadDetail}</>}
      tint={{ main: theme.palette.primary.main, accent: theme.palette.secondary.main }}
      iconGradient={gradient}
    >
      <Box
        component="ul"
        aria-label={t.hero.marketplaces}
        sx={{ listStyle: 'none', m: 0, p: 0, mt: 2.5, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 1.5 }}
      >
        {ADVERTISED_PROVIDERS.map((spec) => {
          const seal = PROVIDER_SEAL[spec.provider];
          const label = seal?.tooltip ?? spec.name;
          return (
            <Tooltip key={spec.provider} title={label} arrow>
              <Box component="li" sx={{ position: 'relative' }}>
                <MarketplaceLogo src={spec.logo} size={40} round />
                <Box component="span" sx={visuallyHidden}>{label}</Box>
                {seal && (
                  <Box
                    component="span"
                    aria-hidden
                    sx={{
                      position: 'absolute', right: -6, bottom: -4, px: 0.5, borderRadius: 999,
                      // Fundo sólido escuro: branco em 10 px precisa de contraste ≥ 4,5:1 (gradiente cai abaixo)
                      fontSize: 10, fontWeight: 800, lineHeight: '15px', color: '#fff', bgcolor: 'primary.dark',
                    }}
                  >
                    {seal.label}
                  </Box>
                )}
              </Box>
            </Tooltip>
          );
        })}
      </Box>

      <BillingPeriodToggle period={period} onPeriodChange={onPeriodChange} discountLabel={discount} gradient={gradient} sx={{ mt: 3 }} />
    </ShowcaseHero>
  );
}
