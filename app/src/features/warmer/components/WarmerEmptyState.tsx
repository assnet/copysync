import type { ReactNode } from 'react';
import { Box, Paper, Typography, useTheme } from '@mui/material';
import { Check, Flame } from 'lucide-react';
import { AppIcon } from '@/components';
import { isValidPlan } from '../journey';
import { warmerStrings } from '../strings';
import type { WarmerPlan } from '../types';
import { REDUCED_MOTION, flicker, growIn, heatAt, heatGradient, onHeat, trackColor, warmWash } from '../warmerStyle';

const t = warmerStrings.empty;
const j = warmerStrings.journey;

interface Props {
  plan?: WarmerPlan | null;
  /** false = operador: sem os passos nem as ações. */
  canManage: boolean;
  action?: ReactNode;
}

/** Lista vazia: convida a conectar e mostra as fases planejadas (só a faixa de dias, WARM-16). */
export function WarmerEmptyState({ plan, canManage, action }: Props) {
  const theme = useTheme();
  const phases = isValidPlan(plan) ? plan.phases : [];
  const total = phases.length;

  return (
    <Paper
      variant="outlined"
      sx={{ position: 'relative', overflow: 'hidden', borderRadius: 3, px: { xs: 2, sm: 4 }, py: { xs: 4, sm: 5 }, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, textAlign: 'center' }}
    >
      <Box aria-hidden sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: warmWash(theme, 0.4) }} />

      <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
        <Box aria-hidden sx={{ width: 72, height: 72, borderRadius: '24px', display: 'grid', placeItems: 'center', background: heatGradient(theme, 0, 1), color: onHeat(theme) }}>
          <Box sx={{ display: 'grid', transformOrigin: '50% 90%', animation: `${flicker} 2.8s ease-in-out infinite`, [REDUCED_MOTION]: { animation: 'none' }, '& svg': { width: 34, height: 34 } }}>
            <AppIcon icon={Flame} size="lg" />
          </Box>
        </Box>
        <Typography variant="h6" component="h2">{t.title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>
          {canManage ? t.description : t.readOnlyDescription}
        </Typography>
      </Box>

      {canManage && (
        <Box component="ol" sx={{ position: 'relative', m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: { xs: 1, sm: 3 }, alignItems: { xs: 'flex-start', sm: 'center' } }}>
          {t.steps.map((step, i) => (
            <Box component="li" key={step} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box aria-hidden sx={{ width: 24, height: 24, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: '0.8125rem', fontWeight: 700, bgcolor: heatAt(theme, i / (t.steps.length - 1)), color: onHeat(theme) }}>
                {i + 1}
              </Box>
              <Typography variant="body2" fontWeight={600}>{step}</Typography>
            </Box>
          ))}
        </Box>
      )}

      {action && <Box sx={{ position: 'relative' }}>{action}</Box>}

      {total > 0 && (
        <Box component="section" aria-label={t.planTitle} sx={{ position: 'relative', width: 1, maxWidth: 640, textAlign: 'left' }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, textAlign: 'center' }}>{t.planTitle}</Typography>
          <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', columnGap: '6px', rowGap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: `repeat(${Math.min(total, 4)}, minmax(0, 1fr))` } }}>
            {phases.map((p, i) => {
              const last = p.untilDay === null;
              const from = total === 1 ? 1 : i / total;
              return (
                <Box component="li" key={p.phase} sx={{ minWidth: 0 }}>
                  <Box sx={{ height: 8, borderRadius: 4, bgcolor: trackColor(theme), overflow: 'hidden', mb: 0.75 }}>
                    <Box
                      sx={{
                        height: 1, background: heatGradient(theme, from, (i + 1) / total), transformOrigin: 'left center',
                        animation: `${growIn} 520ms cubic-bezier(0.22, 1, 0.36, 1) ${i * 130}ms both`, [REDUCED_MOTION]: { animation: 'none' },
                      }}
                    />
                  </Box>
                  <Typography variant="body2" fontWeight={700} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    {last && <AppIcon icon={Check} />}
                    {last ? j.maintenanceLabel : j.phaseLabel(p.phase)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {last ? j.fromDayOn(p.fromDay) : j.daysRange(p.fromDay, p.untilDay as number)}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Box>
      )}
    </Paper>
  );
}
