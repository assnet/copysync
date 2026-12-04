import { Box, Button, LinearProgress, Paper, Tooltip, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { WARMER_PLANS_PATH } from '@/features/products';
import { slotsFull } from '../rules';
import { warmerStrings } from '../strings';
import type { WarmerSlots } from '../types';

const t = warmerStrings.slots;

function hintOf({ used, limit }: WarmerSlots): string {
  if (limit === 0 && used === 0) return t.noneHint;
  if (used > limit) return t.over;
  return used === limit ? `${t.full} ${t.hint}` : t.hint;
}

/** Vagas do plano em uso. Sem vaga livre, o atalho para os planos. */
export function SlotsSummary({ slots }: { slots: WarmerSlots }) {
  const { used, limit } = slots;
  const label = limit === 0 && used === 0 ? t.none : t.used(used, limit);
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label={t.title}
      sx={{
        p: 2, borderRadius: 3, display: 'flex', gap: 2, flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'stretch', sm: 'center' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary">{t.title}</Typography>
          <Typography variant="subtitle1" component="p" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>{label}</Typography>
        </Box>
        {limit > 0 && (
          <LinearProgress
            variant="determinate"
            value={Math.min(100, (used / limit) * 100)}
            color={used > limit ? 'warning' : 'primary'}
            aria-label={t.title}
            aria-valuetext={label}
            sx={{ height: 6, borderRadius: 3, my: 1 }}
          />
        )}
        <Typography variant="caption" color="text.secondary" component="p">{hintOf(slots)}</Typography>
      </Box>
      {slotsFull(slots) && (
        <Tooltip title={t.seePlansTooltip} describeChild>
          <Button component={RouterLink} to={WARMER_PLANS_PATH} variant="outlined" sx={{ minHeight: 44, flexShrink: 0 }}>
            {t.seePlans}
          </Button>
        </Tooltip>
      )}
    </Paper>
  );
}
