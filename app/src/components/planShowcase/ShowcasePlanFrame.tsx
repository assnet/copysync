import type { ReactNode } from 'react';
import { Box, Chip, Paper, alpha } from '@mui/material';
import { REDUCED_MOTION, cardEnter, enterDelay, gradientFlow } from './motion';

interface Props {
  /** Plano em destaque: moldura em gradiente fluindo. */
  highlighted: boolean;
  gradient: string;
  /** Cor da sombra e da borda no hover. */
  accent: string;
  /** Selo no topo do cartão (ex.: "Mais escolhido"). */
  badge?: string;
  /** Fundo e texto do selo; padrão = `gradient` com texto branco. */
  badgeBackground?: string;
  badgeColor?: string;
  /** Borda fixa do cartão sem destaque (ex.: plano atual). */
  outlineColor?: string;
  /** Posição na vitrine: escalona a animação de entrada. */
  index?: number;
  children: ReactNode;
}

/** Moldura do cartão de plano das vitrines: entrada escalonada, hover e, no destaque, gradiente e selo. */
export function ShowcasePlanFrame({ highlighted, gradient, accent, badge, badgeBackground, badgeColor = '#fff', outlineColor, index = 0, children, ...rest }: Props & Record<`data-${string}`, string | undefined>) {
  const chip = badge ? (
    <Chip
      label={badge}
      size="small"
      sx={{
        position: 'absolute', top: -11, left: '50%', transform: 'translateX(-50%)', zIndex: 1,
        backgroundImage: badgeBackground ?? gradient, color: badgeColor, fontWeight: 800, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', height: 22,
      }}
    />
  ) : null;

  if (highlighted) {
    return (
      <Box
        {...rest}
        sx={{
          position: 'relative', height: '100%', p: '1.5px', borderRadius: '18px', backgroundImage: gradient,
          boxShadow: `0 12px 40px -14px ${alpha(accent, 0.7)}`,
          backgroundSize: '200% 200%',
          animation: `${cardEnter} .55s cubic-bezier(.2,.8,.2,1) ${enterDelay(index)} backwards, ${gradientFlow} 8s ease-in-out 1s infinite`,
          transition: 'transform .3s cubic-bezier(.2,.8,.2,1), box-shadow .3s',
          '&:hover': { transform: 'translateY(-4px)', boxShadow: `0 22px 50px -16px ${alpha(accent, 0.85)}` },
          [REDUCED_MOTION]: { animation: 'none', transition: 'none', '&:hover': { transform: 'none' } },
        }}
      >
        {chip}
        <Paper elevation={0} sx={{ height: '100%', p: 2.5, borderRadius: '16.5px' }}>
          {children}
        </Paper>
      </Box>
    );
  }

  return (
    <Paper
      {...rest}
      variant="outlined"
      sx={{
        height: '100%', p: 2.5, borderRadius: '18px',
        ...(chip && { position: 'relative' }),
        ...(outlineColor && { borderColor: outlineColor, borderWidth: 2 }),
        animation: `${cardEnter} .55s cubic-bezier(.2,.8,.2,1) ${enterDelay(index)} backwards`,
        transition: 'transform .3s cubic-bezier(.2,.8,.2,1), box-shadow .3s, border-color .3s',
        '&:hover': { transform: 'translateY(-4px)', borderColor: outlineColor ?? alpha(accent, 0.45), boxShadow: `0 18px 40px -20px ${alpha(accent, 0.6)}` },
        [REDUCED_MOTION]: { animation: 'none', transition: 'none', '&:hover': { transform: 'none' } },
      }}
    >
      {chip}
      {children}
    </Paper>
  );
}
