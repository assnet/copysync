import { useEffect, useRef, useState } from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, ToggleButton, Tooltip, Typography, useMediaQuery,
  useTheme,
} from '@mui/material';
import { LineChart } from '@mui/x-charts/LineChart';
import { ChartLine, Table2 } from 'lucide-react';
import { AppIcon, SectionCard } from '@/components';
import { chartColors } from '@/features/opsMetrics/chartColors';
import { formatInteger } from '../numberFormat';
import { isTrendEmpty, shortDay } from '../overviewRules';
import { warmerOverviewStrings } from '../strings/overview';
import type { WarmerTrendDay } from '../types';

const t = warmerOverviewStrings.trend;
const SERIES = ['sent', 'delivered', 'failed'] as const;

/** Enviadas, entregues e falhas por dia, em gráfico ou tabela com os mesmos números. */
export function OverviewTrendChart({ trend }: { trend: WarmerTrendDay[] }) {
  const theme = useTheme();
  const small = useMediaQuery(theme.breakpoints.down('md'));
  const [asTable, setAsTable] = useState(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const colors = chartColors(theme.palette.mode);
  const color = { sent: colors.ordered[0], delivered: colors.ordered[2], failed: colors.ordered[1] };
  const empty = isTrendEmpty(trend);
  const today = trend[trend.length - 1]?.day;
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
        <Tooltip title={toggleLabel}>
          <ToggleButton
            value="table"
            size="small"
            selected={asTable}
            onChange={() => setAsTable((v) => !v)}
            aria-label={toggleLabel}
            sx={{ minWidth: 44, minHeight: { xs: 44, sm: 36 } }}
          >
            <AppIcon icon={asTable ? ChartLine : Table2} size="sm" />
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
                {SERIES.map((key) => <TableCell key={key} align="right">{t[key]}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {trend.map((d) => (
                <TableRow key={d.day}>
                  <TableCell component="th" scope="row">{fullDay(d.day)}</TableCell>
                  {SERIES.map((key) => (
                    <TableCell key={key} align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatInteger(d[key])}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Box component="figure" role="group" aria-label={t.chartAria} sx={{ m: 0 }}>
          <Box aria-hidden ref={plotRef}>
            <LineChart
              height={small ? 220 : 280}
              skipAnimation
              series={SERIES.map((key) => ({
                id: key,
                label: t[key],
                data: trend.map((d) => d[key]),
                color: color[key],
                curve: 'linear' as const,
                showMark: false,
                valueFormatter: (v: number | null) => (v === null ? null : formatInteger(v)),
              }))}
              xAxis={[{
                data: trend.map((d) => d.day),
                scaleType: 'point',
                valueFormatter: (day: string, ctx) => (ctx.location === 'tick' ? shortDay(day) : fullDay(day)),
              }]}
              yAxis={[{ width: 48, min: 0, tickMinStep: 1, valueFormatter: (v: number) => formatInteger(v) }]}
              grid={{ horizontal: true }}
              slotProps={{ legend: { position: { vertical: 'top', horizontal: 'start' } }, tooltip: { trigger: 'axis' } }}
              // À direita sobra espaço para o último rótulo do eixo, que é centrado no ponto.
              margin={{ top: 8, right: 28, bottom: 0, left: 0 }}
              sx={{
                '& .MuiChartsGrid-line': { stroke: theme.palette.divider },
                '& .MuiLineElement-root': { strokeWidth: 2 },
              }}
            />
          </Box>
        </Box>
      )}
    </SectionCard>
  );
}
