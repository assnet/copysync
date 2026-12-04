import { Box, Chip, Typography, alpha, darken, useTheme } from '@mui/material';
import { REDUCED_MOTION, priceSwap } from './motion';
import { planShowcaseStrings as t } from './strings';

interface Props {
  /** Preço já formatado (R$/mês no período). */
  price: string;
  annual: boolean;
  /** Preço "de" riscado, já com o texto pronto. Só quando existe um preço anterior real. */
  strike?: string;
  /** Selo verde de economia ("economize R$ 10/mês"). */
  savings?: string;
}

/** Bloco de preço das vitrines: número grande, "/mês", cobrança do período e selo de economia. */
export function ShowcasePrice({ price, annual, strike, savings }: Props) {
  const theme = useTheme();
  return (
    <Box>
      {strike && (
        <Typography variant="caption" sx={{ color: 'text.secondary', textDecoration: 'line-through', fontWeight: 600 }}>
          {strike}
        </Typography>
      )}
      {/* "/mês" e "cobrado …" centralizados na altura do número, os dois ao lado dele */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <Typography
          key={price}
          component="span"
          sx={{
            fontSize: 34, fontWeight: 800, lineHeight: 1, letterSpacing: -1, fontVariantNumeric: 'tabular-nums',
            animation: `${priceSwap} .35s cubic-bezier(.2,.8,.2,1)`, [REDUCED_MOTION]: { animation: 'none' },
          }}
        >
          {price}
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary', lineHeight: 1.2 }}>{t.card.perMonth}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.2 }}>{annual ? t.card.billedAnnually : t.card.billedMonthly}</Typography>
        </Box>
      </Box>
      {savings && (
        <Chip
          label={savings}
          size="small"
          sx={{ mt: 1, height: 22, fontWeight: 800, fontSize: 11, bgcolor: alpha(theme.palette.success.main, 0.18), color: theme.palette.mode === 'dark' ? 'success.main' : darken(theme.palette.success.dark, 0.25) }}
        />
      )}
    </Box>
  );
}
