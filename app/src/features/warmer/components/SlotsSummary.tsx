import { Box, Button, Paper, Tooltip, Typography, useTheme } from '@mui/material';
import { Flame, Pause, type LucideIcon } from 'lucide-react';
import { Link as RouterLink } from 'react-router-dom';
import { AppIcon } from '@/components';
import { WARMER_PLANS_PATH } from '@/features/products';
import { accountProgress, accountSummaryText, slotCells, type SlotCell } from '../journey';
import { slotsFull } from '../rules';
import { warmerStrings } from '../strings';
import type { WarmerPlan, WarmerSessionItem, WarmerSlots } from '../types';
import { REDUCED_MOTION, coldFill, flicker, heatGradient, onHeat, popIn, trackColor, warmWash } from '../warmerStyle';

const t = warmerStrings.slots;

function hintOf({ used, limit }: WarmerSlots): string {
  if (limit === 0 && used === 0) return t.noneHint;
  if (used > limit) return t.over;
  return used === limit ? `${t.full} ${t.hint}` : t.hint;
}

const LEGEND: Record<SlotCell, string> = { hot: t.legendHot, held: t.legendHeld, free: t.legendFree };
const CELL_ICON: Record<SlotCell, LucideIcon | null> = { hot: Flame, held: Pause, free: null };

interface Props {
  slots: WarmerSlots;
  sessions?: readonly WarmerSessionItem[];
  plan?: WarmerPlan | null;
}

/** Vagas do plano, uma marca por vaga, e o andamento da conta em uma frase. Sem vaga livre, o atalho para os planos. */
export function SlotsSummary({ slots, sessions = [], plan }: Props) {
  const theme = useTheme();
  const { used, limit } = slots;
  const none = limit === 0 && used === 0;
  const label = none ? t.none : t.used(used, limit);
  const cells = limit > 0 && limit === slotCells(slots, sessions).length ? slotCells(slots, sessions) : [];
  const progress = accountProgress(sessions, plan);
  const warming = progress.warming > 0;
  const kinds = (['hot', 'held', 'free'] as const).filter((k) => cells.includes(k));

  const cellSx = (kind: SlotCell, i: number) => ({
    width: 32, height: 32, borderRadius: '10px', display: 'grid', placeItems: 'center', flexShrink: 0,
    animation: `${popIn} 260ms ease-out ${Math.min(i, 12) * 45}ms both`,
    [REDUCED_MOTION]: { animation: 'none' },
    ...(kind === 'hot'
      ? { background: heatGradient(theme, 0.1, 0.75), color: onHeat(theme) }
      : kind === 'held'
        ? { bgcolor: trackColor(theme), color: 'text.secondary', border: `1.5px solid ${coldFill(theme)}` }
        : { border: `1.5px dashed ${coldFill(theme)}`, opacity: 0.7 }),
  });

  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label={t.title}
      sx={{
        position: 'relative', overflow: 'hidden', p: { xs: 2, sm: 2.5 }, borderRadius: 3, display: 'flex', gap: 2,
        flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'stretch', md: 'center' },
      }}
    >
      <Box aria-hidden sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: warmWash(theme, 0.5), opacity: warming ? 1 : 0 }} />

      <Box
        aria-hidden
        sx={{
          position: 'relative', width: 56, height: 56, borderRadius: '18px', flexShrink: 0, display: { xs: 'none', sm: 'grid' }, placeItems: 'center',
          ...(warming
            ? { background: heatGradient(theme, 0, 1), color: onHeat(theme) }
            : { bgcolor: trackColor(theme), color: 'text.secondary' }),
        }}
      >
        <Box sx={{ display: 'grid', transformOrigin: '50% 90%', animation: warming ? `${flicker} 2.8s ease-in-out infinite` : 'none', [REDUCED_MOTION]: { animation: 'none' } }}>
          <AppIcon icon={Flame} size="lg" />
        </Box>
      </Box>

      <Box sx={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {!none && <Typography component="p" data-testid="account-summary" sx={{ fontWeight: 700, fontSize: '1.0625rem', lineHeight: 1.35 }}>{accountSummaryText(progress)}</Typography>}

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary">{t.title}</Typography>
          <Typography variant="subtitle1" component="p" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>{label}</Typography>
        </Box>

        {cells.length > 0 && (
          <>
            <Box role="img" aria-label={`${t.title}: ${label}`} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {cells.map((kind, i) => {
                const icon = CELL_ICON[kind];
                // Vagas não têm identidade: a posição é a chave.
                return <Box key={i} data-slot={kind} sx={cellSx(kind, i)}>{icon && <AppIcon icon={icon} size="sm" />}</Box>;
              })}
            </Box>
            <Box aria-hidden sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5 }}>
              {kinds.map((kind) => {
                const icon = CELL_ICON[kind];
                return (
                  <Box key={kind} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Box sx={{ ...cellSx(kind, 0), width: 16, height: 16, borderRadius: '5px', animation: 'none', '& svg': { width: 10, height: 10 } }}>
                      {icon && <AppIcon icon={icon} size="sm" />}
                    </Box>
                    <Typography variant="caption" color="text.secondary">{LEGEND[kind]}</Typography>
                  </Box>
                );
              })}
            </Box>
          </>
        )}

        <Typography variant="caption" color="text.secondary" component="p">{hintOf(slots)}</Typography>
      </Box>

      {slotsFull(slots) && (
        <Tooltip title={t.seePlansTooltip} describeChild>
          <Button component={RouterLink} to={WARMER_PLANS_PATH} variant="outlined" sx={{ position: 'relative', minHeight: 44, flexShrink: 0 }}>
            {t.seePlans}
          </Button>
        </Tooltip>
      )}
    </Paper>
  );
}
