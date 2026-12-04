import type { ReactNode } from 'react';
import { Box, Typography, alpha, useTheme, type SxProps, type Theme } from '@mui/material';
import type { LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components/AppIcon';
import { GuaranteeSeal } from './GuaranteeSeal';

interface Props {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  lead: ReactNode;
  /** Cor principal e de apoio da luz de fundo, da borda e do halo do ícone. */
  tint: { main: string; accent: string };
  /** Fundo do bloco do ícone. */
  iconGradient: string;
  /** Cor do ícone sobre `iconGradient`. */
  onIcon?: string;
  /** Cor do sobretítulo (precisa de 4,5:1 sobre o papel). */
  eyebrowColor?: string;
  /** Estilo extra do ícone (ex.: animação do produto). */
  iconSx?: SxProps<Theme>;
  children?: ReactNode;
}

/** Cartão-herói das vitrines de planos: selo de garantia no canto, ícone, sobretítulo, título e frase de valor. */
export function ShowcaseHero({ icon, eyebrow, title, lead, tint, iconGradient, onIcon = '#fff', eyebrowColor = 'primary.main', iconSx, children }: Props) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'visible',
        borderRadius: '20px',
        px: { xs: 2.5, sm: 5 },
        py: { xs: 4, sm: 5 },
        textAlign: 'center',
        border: '1px solid',
        borderColor: alpha(tint.main, isDark ? 0.35 : 0.2),
        background: isDark
          ? `radial-gradient(120% 140% at 50% -20%, ${alpha(tint.main, 0.35)} 0%, ${alpha(tint.accent, 0.12)} 45%, ${theme.palette.background.paper} 100%)`
          : `radial-gradient(120% 140% at 50% -20%, ${alpha(tint.main, 0.18)} 0%, ${alpha(tint.accent, 0.08)} 45%, ${theme.palette.background.paper} 100%)`,
      }}
    >
      <Box sx={{ position: 'absolute', top: -28, left: -20, display: { xs: 'none', md: 'block' }, pointerEvents: 'none' }}>
        <GuaranteeSeal />
      </Box>

      <Box
        sx={{
          mx: 'auto', width: 48, height: 48, borderRadius: 3, display: 'grid', placeItems: 'center', color: onIcon,
          backgroundImage: iconGradient,
          boxShadow: `0 0 0 5px ${alpha(tint.main, 0.12)}, 0 10px 24px -8px ${alpha(tint.main, 0.6)}`,
        }}
      >
        <Box sx={[{ display: 'flex' }, ...(Array.isArray(iconSx) ? iconSx : [iconSx])]}>
          <AppIcon icon={icon} size="lg" />
        </Box>
      </Box>

      <Typography variant="overline" sx={{ display: 'block', mt: 2.5, color: eyebrowColor, fontWeight: 800, letterSpacing: 1.2 }}>
        {eyebrow}
      </Typography>
      <Typography variant="h4" sx={{ mt: 0.5 }}>
        {title}
      </Typography>
      <Typography variant="body1" sx={{ mt: 1.5, mx: 'auto', maxWidth: 560, color: 'text.secondary' }}>
        {lead}
      </Typography>

      {children}
    </Box>
  );
}
