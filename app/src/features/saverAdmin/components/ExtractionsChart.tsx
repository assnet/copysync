import { useEffect, useRef, useState } from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, ToggleButton, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import { ChartColumn, Table2 } from 'lucide-react';
import { AppIcon, SectionCard } from '@/components';
import { chartColors } from '@/features/opsMetrics/chartColors';
import type { SaverExtractionDay } from '../adminTypes';
import { isTrendEmpty, shortDay, toExtractionSeries } from '../overviewRules';
import { n } from '../strings/area';
import { saverOverviewStrings } from '../strings/overview';

const t = saverOverviewStrings.trend;
const SERIES = ['done', 'partial', 'failed', 'other'] as const;

/** Extrações por dia e como terminaram, em gráfico de barras empilhadas ou tabela com os mesmos números. */
export function ExtractionsChart({ days }: { days: SaverExtractionDay[] }) {
  const theme = useTheme();
  const small = useMediaQuery(theme.breakpoints.down('md'));
  const [asTable, setAsTable] = useState(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const colors = chartColors(theme.palette.mode);
  const color = { done: colors.ordered[2], partial: colors.ordered[0], failed: colors.ordered[1], other: colors.other };
  const empty = isTrendEmpty(days);
  const rows = toExtractionSeries(days);
  const today = rows[rows.length - 1]?.day;
  const fullDay = (day: string) => (day === today ? `${shortDay(day)} (${t.today})` : shortDay(day));
  // O SVG do gráfico entra na ordem do teclado sem nada acionável: a leitura por teclado é a tabela.
  useEffect(() => {
    plotRef.current?.querySelectorAll('svg').forEach((svg) => svg.setAttribute('tabindex', '-1'));
  });

  const toggleLabel = asTable ? t.showChart : t.showTable;
  return (
    <SectionCard
      title={t.title}
      subtitle={t.subtitle}
      action={empty ? undefined : (
        <Tooltip title={toggleLabel} arrow>
          <ToggleButton
            value="table"
            size="small"
            selected={asTable}
            onChange={() => setAsTable((v) => !v)}
            aria-label={toggleLabel}
            sx={{ minWidth: 44, minHeight: { xs: 44, sm: 36 } }}
          >
            <AppIcon icon={asTable ? ChartColumn : Table2} size="sm" />
          </ToggleButton>
        </Tooltip>
      )}
    >
      {empty ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 5, textAlign: 'center' }}>{t.empty}</Typography>
      ) : asTable ? (
        <TableContainer>
          <Table size="small" aria-label={t.tableAria}>
            <TableHead>
              <TableRow>
                <TableCell>{t.day}</TableCell>
                {SERIES.map((key) => (
                  <TableCell key={key} align="right">
                    {key === 'other' ? <Tooltip title={t.otherHint} arrow><span>{t.other}</span></Tooltip> : t[key]}
                  </TableCell>
                ))}
                <TableCell align="right">{t.total}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((d) => (
                <TableRow key={d.day}>
                  <TableCell component="th" scope="row" sx={{ whiteSpace: 'nowrap' }}>{fullDay(d.day)}</TableCell>
                  {SERIES.map((key) => (
                    <TableCell key={key} align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{n(d[key])}</TableCell>
                  ))}
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{n(d.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Box component="figure" role="group" aria-label={t.chartAria} sx={{ m: 0 }}>
          <Box aria-hidden ref={plotRef}>
            <BarChart
              height={small ? 220 : 280}
              skipAnimation
              series={SERIES.map((key) => ({
                id: key,
                label: t[key],
                data: rows.map((d) => d[key]),
                color: color[key],
                stack: 'extractions',
                valueFormatter: (v: number | null) => (v === null ? null : n(v)),
              }))}
              xAxis={[{
                data: rows.map((d) => d.day),
                scaleType: 'band',
                valueFormatter: (day: string, ctx) => (ctx.location === 'tick' ? shortDay(day) : fullDay(day)),
              }]}
              yAxis={[{ width: 40, min: 0, tickMinStep: 1, valueFormatter: (v: number) => n(v) }]}
              grid={{ horizontal: true }}
              slotProps={{ legend: { position: { vertical: 'top', horizontal: 'start' } }, tooltip: { trigger: 'axis' } }}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              sx={{ '& .MuiChartsGrid-line': { stroke: theme.palette.divider } }}
            />
          </Box>
        </Box>
      )}
    </SectionCard>
  );
}
