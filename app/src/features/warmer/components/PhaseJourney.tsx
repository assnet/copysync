import { Box, Tooltip, Typography, useTheme } from '@mui/material';
import { Check, Flame } from 'lucide-react';
import { AppIcon } from '@/components';
import { describeJourney, phaseRangeText, type WarmerJourney } from '../journey';
import { warmerStrings } from '../strings';
import {
  REDUCED_MOTION, coldFill, flicker, growIn, haloPulse, heatAt, heatGradient, onHeat, popIn, trackColor,
} from '../warmerStyle';

const t = warmerStrings.journey;
const MARK = 24;
const STILL = { [REDUCED_MOTION]: { animation: 'none', transition: 'none' } };

interface Props {
  journey: WarmerJourney;
  /** true = aquecendo agora: trilha quente e chama viva. Parado fica frio e sem movimento. */
  moving: boolean;
  /** Parado sem outra orientação na linha: explica que a contagem não anda. */
  showStopped?: boolean;
}

/** Evolução de um número pelas fases planejadas. Só dia e fase: nunca volume, parceiro nem nota (WARM-16). */
export function PhaseJourney({ journey, moving, showStopped = true }: Props) {
  const theme = useTheme();
  const { segments, rampDays, inMaintenance, phaseCount } = journey;
  const text = describeJourney(journey, moving);
  const compact = segments.length > 4;
  const paper = theme.palette.background.paper;
  const cold = coldFill(theme);
  const settle = segments.length * 110 + 320;

  const halo = (color: string) => moving && (
    <Box aria-hidden sx={{ position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: color, animation: `${haloPulse} 2.6s ease-out ${settle}ms infinite`, opacity: 0, ...STILL }} />
  );

  const maintenanceRange = phaseRangeText({ phase: phaseCount, fromDay: rampDays + 1, untilDay: null });
  const currentRange = inMaintenance
    ? t.maintenanceTooltip
    : t.phaseTooltip(phaseRangeText(segments.find((s) => s.current) ?? segments[0]!));

  return (
    <Box data-moving={moving} data-maintenance={inMaintenance} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography component="p" sx={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.3 }}>
          <Box component="span" sx={{ fontWeight: 700, fontSize: '1.0625rem' }}>{text.headline}</Box>
          {text.headlineSuffix && <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.875rem' }}> {text.headlineSuffix}</Box>}
        </Typography>
        <Tooltip title={currentRange} describeChild enterTouchDelay={0} leaveTouchDelay={6000}>
          <Typography variant="body2" component="span" tabIndex={0} sx={{ color: 'text.secondary', fontWeight: 600, fontVariantNumeric: 'tabular-nums', borderRadius: 1 }}>
            {text.phase}
          </Typography>
        </Tooltip>
      </Box>

      <Box
        role="progressbar"
        aria-label={t.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={journey.percent}
        aria-valuetext={text.spoken}
        sx={{ display: 'flex', alignItems: 'center', gap: '4px', height: MARK + 4 }}
      >
        {segments.map((seg, i) => {
          const from = (seg.fromDay - 1) / rampDays;
          const to = (seg.fromDay - 1 + seg.fill * seg.days) / rampDays;
          return (
            <Box key={seg.phase} sx={{ flex: `${seg.days} 1 0`, minWidth: 0, position: 'relative', height: 8, borderRadius: 4, bgcolor: trackColor(theme) }}>
              {seg.fill > 0 && (
                <Box
                  sx={{
                    position: 'absolute', inset: 0, width: `${seg.fill * 100}%`, borderRadius: 'inherit', overflow: 'hidden', bgcolor: cold,
                    transformOrigin: 'left center', animation: `${growIn} 520ms cubic-bezier(0.22, 1, 0.36, 1) ${i * 110}ms both`, ...STILL,
                  }}
                >
                  <Box sx={{ position: 'absolute', inset: 0, background: heatGradient(theme, from, to), opacity: moving ? 1 : 0, transition: 'opacity 420ms ease', ...STILL }} />
                </Box>
              )}
              {seg.current && (
                <Box sx={{ position: 'absolute', top: '50%', left: `${seg.fill * 100}%`, width: MARK, height: MARK, mt: `-${MARK / 2}px`, ml: `-${MARK / 2}px` }}>
                  <Box sx={{ position: 'relative', width: 1, height: 1, animation: `${popIn} 300ms ease-out ${i * 110 + 380}ms both`, ...STILL }}>
                    {halo(heatAt(theme, to))}
                    <Box
                      data-testid="journey-marker"
                      sx={{
                        position: 'absolute', inset: moving ? 0 : 3, borderRadius: '50%', display: 'grid', placeItems: 'center',
                        boxShadow: `0 0 0 2px ${paper}`,
                        ...(moving
                          ? { bgcolor: heatAt(theme, to), color: onHeat(theme) }
                          : { bgcolor: paper, border: `3px solid ${cold}` }),
                      }}
                    >
                      {moving && (
                        <Box sx={{ display: 'grid', transformOrigin: '50% 90%', animation: `${flicker} 2.8s ease-in-out infinite`, ...STILL }}>
                          <AppIcon icon={Flame} size="sm" strokeWidth={2.5} />
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Box>
              )}
            </Box>
          );
        })}

        <Box sx={{ position: 'relative', width: MARK, height: MARK, flexShrink: 0, animation: inMaintenance ? `${popIn} 320ms ease-out ${segments.length * 110 + 200}ms both` : 'none', ...STILL }}>
          {inMaintenance && halo(heatAt(theme, 1))}
          <Box
            data-testid="journey-maintenance"
            data-reached={inMaintenance}
            sx={{
              position: 'absolute', inset: 0, borderRadius: '50%', display: 'grid', placeItems: 'center',
              ...(inMaintenance && moving
                ? { bgcolor: heatAt(theme, 1), color: onHeat(theme) }
                : inMaintenance
                  ? { border: `2px solid ${cold}`, color: 'text.secondary' }
                  : { border: `2px dashed ${cold}`, color: 'text.secondary', opacity: 0.75 }),
            }}
          >
            <AppIcon icon={Check} size="sm" strokeWidth={3} />
          </Box>
        </Box>
      </Box>

      {/* Legenda visual: o leitor de tela já recebe dia e fase pelo progresso. */}
      <Box aria-hidden sx={{ display: 'flex', gap: '4px', color: 'text.secondary' }}>
        {segments.map((seg) => (
          <Box key={seg.phase} sx={{ flex: `${seg.days} 1 0`, minWidth: 0, display: 'flex' }}>
            <Tooltip title={phaseRangeText(seg)} enterTouchDelay={0}>
              <Typography variant="caption" component="span" sx={{ whiteSpace: 'nowrap', fontWeight: seg.current ? 700 : 400, color: seg.current ? 'text.primary' : 'inherit' }}>
                {compact ? seg.phase : t.phaseLabel(seg.phase)}
              </Typography>
            </Tooltip>
          </Box>
        ))}
        <Box sx={{ width: MARK, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title={maintenanceRange} enterTouchDelay={0}>
            <Typography variant="caption" component="span" sx={{ whiteSpace: 'nowrap', fontWeight: inMaintenance ? 700 : 400, color: inMaintenance ? 'text.primary' : 'inherit' }}>
              {t.maintenanceLabel}
            </Typography>
          </Tooltip>
        </Box>
      </Box>

      {(moving || showStopped) && <Typography variant="body2" color="text.secondary">{text.next}</Typography>}
    </Box>
  );
}
