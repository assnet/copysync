import { Chip, ToggleButton, ToggleButtonGroup, alpha, useTheme, type SxProps, type Theme } from '@mui/material';
import { planShowcaseStrings as t } from './strings';

export type ShowcaseBillingPeriod = 'monthly' | 'annual';

interface Props {
  period: ShowcaseBillingPeriod;
  onPeriodChange: (period: ShowcaseBillingPeriod) => void;
  /** Selo ao lado de "Anual" (ex.: "−20%"). */
  discountLabel: string;
  /** Fundo da opção selecionada. */
  gradient: string;
  /** Cor do texto sobre `gradient`. */
  onGradient?: string;
  /** Altura mínima da opção (área de toque). */
  minHeight?: number;
  sx?: SxProps<Theme>;
}

/** Seletor Mensal/Anual em pílula, com o selo de desconto do anual. */
export function BillingPeriodToggle({ period, onPeriodChange, discountLabel, gradient, onGradient = '#fff', minHeight, sx }: Props) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  return (
    <ToggleButtonGroup
      exclusive
      value={period}
      onChange={(_, next: ShowcaseBillingPeriod | null) => { if (next) onPeriodChange(next); }}
      aria-label={t.period.groupLabel}
      sx={[
        {
          p: 0.5, borderRadius: 999, gap: 0.5,
          bgcolor: alpha(theme.palette.text.primary, isDark ? 0.08 : 0.06),
          '& .MuiToggleButtonGroup-grouped': {
            border: 0, borderRadius: '999px !important', px: 2, py: 0.75, textTransform: 'none', fontWeight: 600, fontSize: 14,
            color: 'text.secondary', gap: 0.75, minHeight,
            '&.Mui-selected': { color: onGradient, backgroundImage: gradient, boxShadow: theme.shadows[1] },
            '&.Mui-selected:hover': { backgroundImage: gradient, filter: 'brightness(1.06)' },
          },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <ToggleButton value="monthly">{t.period.monthly}</ToggleButton>
      <ToggleButton value="annual">
        {t.period.annual}
        <Chip
          component="span"
          label={discountLabel}
          size="small"
          sx={{
            height: 18, fontSize: 10, fontWeight: 800,
            bgcolor: period === 'annual' ? alpha(onGradient, 0.22) : alpha(theme.palette.success.main, 0.16),
            color: period === 'annual' ? onGradient : 'success.main',
          }}
        />
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
