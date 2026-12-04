import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { chartColors } from '@/features/opsMetrics/chartColors';
import type { MapModel } from '../../map/mapModel';
import { MATRIX_ALPHA, matrixSteps } from '../../map/matrixScale';
import { linkWidth, widthReferences } from '../../map/wheelLayout';
import { formatInteger } from '../../numberFormat';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';
import type { WarmerNumberState } from '../../types';
import { StateMark } from './MapLabels';

const t = M.legend;

/** Ensina a ler em uma frase e mostra as chaves: volume, sentido e só os estados que aparecem. */
export function MapLegend({ model, view }: { model: MapModel; view: 'wheel' | 'matrix' }) {
  const { mode } = useTheme().palette;
  const colors = chartColors(mode);
  const [sentColor, receivedColor] = colors.ordered;
  const states = (Object.keys(S.states) as WarmerNumberState[]).filter((s) => model.nodes.some((n) => n.state === s));
  const item = { display: 'inline-flex', alignItems: 'center', gap: 0.75 } as const;
  const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2, rowGap: 0.75 } as const;
  const line = (stroke: string, width: number, dashed = false) => (
    <svg width="26" height="16" aria-hidden><path d="M1 8H25" stroke={stroke} strokeWidth={width} strokeDasharray={dashed ? '3 4' : undefined} /></svg>
  );
  const text = (children: string) => <Typography component="span" variant="caption">{children}</Typography>;

  return (
    <Box component="section" aria-label={t.aria} sx={{ borderTop: 1, borderColor: 'divider', mt: 2, pt: 2, display: 'grid', gap: 1.25 }}>
      <Typography variant="body2">{view === 'wheel' ? t.read : t.readMatrix}</Typography>
      {view === 'wheel' ? (
        <Box sx={row}>
          {widthReferences(model.maxSent).length > 0 && (
            <Box sx={{ ...item, gap: 1.25 }}>
              <Typography component="span" variant="caption" color="text.secondary">{t.volume}</Typography>
              {widthReferences(model.maxSent).map((n) => (
                <Box key={n} component="span" sx={item}>{line(sentColor, linkWidth(n, model.maxSent, model.nodes.length))}{text(formatInteger(n))}</Box>
              ))}
            </Box>
          )}
          <Box component="span" sx={item}>{line(colors.other, 1.5, true)}{text(t.nothing)}</Box>
          <Box component="span" sx={item}>
            {line(sentColor, 4)}{text(t.sent)}{line(receivedColor, 4)}{text(t.received)}
            <Typography component="span" variant="caption" color="text.secondary">({t.activeHint})</Typography>
          </Box>
          <Typography component="span" variant="caption" color="text.secondary">{t.size}</Typography>
        </Box>
      ) : model.maxSent > 0 && (
        <Box sx={row}>
          <Typography component="span" variant="caption" color="text.secondary">{t.volume}</Typography>
          {matrixSteps(model.maxSent).map(({ level, from, to }) => (
            <Box key={level} component="span" sx={item}>
              <Box component="span" sx={{ width: 16, height: 16, borderRadius: 0.5, bgcolor: alpha(sentColor, MATRIX_ALPHA[mode][level]) }} />
              {text(from === to ? formatInteger(from) : `${formatInteger(from)}–${formatInteger(to)}`)}
            </Box>
          ))}
        </Box>
      )}
      <Box sx={row}>
        <Typography component="span" variant="caption" color="text.secondary">{t.states}</Typography>
        {states.map((state) => <Box key={state} component="span" sx={item}><StateMark state={state} />{text(S.states[state].label)}</Box>)}
      </Box>
    </Box>
  );
}
