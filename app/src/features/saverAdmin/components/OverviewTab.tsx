import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert, AlertTitle, Box, Button, Card, CardContent, Chip, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Tooltip, Typography,
} from '@mui/material';
import type { LucideIcon } from 'lucide-react';
import { Building2, CirclePause, Contact, ListOrdered, TriangleAlert, UsersRound } from 'lucide-react';
import { AppIcon, SectionCard, ServiceUpdatingState } from '@/components';
import { HelpTip } from '@/features/opsMetrics/components/HelpTip';
import { saverPlanBySlug } from '@/features/saver/plans/catalog';
import { usePolledRead } from '@/features/warmerAdmin/hooks/usePolledRead';
import { formatServerTime } from '@/features/warmerAdmin/numberFormat';
import { saverAdminService } from '@/services/saverAdmin.service';
import type { SaverAdminOverview } from '../adminTypes';
import { engineBanner, exportDays, shortDay } from '../overviewRules';
import { saverAdminTabPath } from '../paths';
import { n, saverAreaStrings as S } from '../strings/area';
import { saverOverviewStrings as O } from '../strings/overview';
import { ExtractionsChart } from './ExtractionsChart';

const k = O.kpis;
const NUMERIC = { fontVariantNumeric: 'tabular-nums' } as const;
const BANNER_SEVERITY = { running: 'success', paused: 'warning', jobsDisabled: 'error' } as const;

function EngineBannerAlert({ engine }: { engine: SaverAdminOverview['engine'] }) {
  const banner = engineBanner(engine);
  return (
    <Alert
      severity={BANNER_SEVERITY[banner]}
      action={banner === 'paused' ? (
        <Button color="inherit" size="small" component={Link} to={saverAdminTabPath('settings')}>{O.engine.openSettings}</Button>
      ) : undefined}
      // Nome de variável do servidor não tem onde quebrar: sem isto o aviso rola de lado no celular.
      sx={{ alignItems: 'center', '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'anywhere' } }}
    >
      <AlertTitle sx={{ mb: 0 }}>{O.engine[banner].title}</AlertTitle>
      {O.engine[banner].text}
    </Alert>
  );
}

interface KpiProps {
  label: string;
  help: string;
  icon: LucideIcon;
  value: string;
  context: string;
  /** Cor do valor quando pede ação. */
  critical?: boolean;
  children?: ReactNode;
}

function Kpi({ label, help, icon, value, context, critical, children }: KpiProps) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'text.secondary' }}>
          <AppIcon icon={icon} />
          <Typography variant="body2" component="h3" sx={{ fontWeight: 600, flex: 1, minWidth: 0 }}>{label}</Typography>
          <HelpTip label={label} text={help} />
        </Stack>
        <Typography variant="h5" component="p" color={critical ? 'error.main' : 'text.primary'} sx={{ mt: 1, ...NUMERIC }}>{value}</Typography>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ mt: 0.5, minHeight: 30 }}>
          <Typography variant="caption" color="text.secondary" component="p">{context}</Typography>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}

const grid = {
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
} as const;

const pair = {
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' },
  alignItems: 'start',
} as const;

function KpiGrid({ overview }: { overview: SaverAdminOverview }) {
  const { accounts, groups, contacts, queue, pausedSessions } = overview;
  return (
    <Box sx={grid} role="group" aria-label={k.aria}>
      <Kpi label={k.accounts.label} help={k.accounts.help} icon={Building2} value={n(accounts.active)} context={k.accounts.context(accounts.inactive)}>
        <Button size="small" component={Link} to={saverAdminTabPath('accounts')} sx={{ my: -0.5, flexShrink: 0 }}>{k.accounts.open}</Button>
      </Kpi>
      <Kpi label={k.groups.label} help={k.groups.help} icon={UsersRound} value={n(groups.active)} context={k.groups.context(groups.removed)} />
      <Kpi label={k.contacts.label} help={k.contacts.help} icon={Contact} value={n(contacts.total)} context={k.contacts.context}>
        <Button size="small" component={Link} to={saverAdminTabPath('contacts')} sx={{ my: -0.5, flexShrink: 0 }}>{k.contacts.open}</Button>
      </Kpi>
      <Kpi
        label={k.queue.label}
        help={k.queue.help}
        icon={ListOrdered}
        value={k.queue.value(queue.ready)}
        context={k.queue.context(queue.running, queue.waiting)}
      />
      <Kpi
        label={k.failed.label}
        help={k.failed.help}
        icon={TriangleAlert}
        value={n(queue.failedLast24h)}
        critical={queue.failedLast24h > 0}
        context={queue.failedLast24h === 0 ? k.failed.none : k.failed.context}
      />
      <Kpi
        label={k.paused.label}
        help={k.paused.help}
        icon={CirclePause}
        value={n(pausedSessions.total)}
        context={pausedSessions.total === 0 || !pausedSessions.nextResumeAt ? k.paused.none : k.paused.next(formatServerTime(pausedSessions.nextResumeAt))}
      />
    </Box>
  );
}

const planName = (slug: string | null) => (slug === null ? S.planNone : saverPlanBySlug(slug)?.name ?? S.planOther);

function PlansCard({ accounts }: { accounts: SaverAdminOverview['accounts'] }) {
  const p = O.plans;
  return (
    <SectionCard title={p.title} subtitle={p.subtitle}>
      {accounts.total === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>{p.empty}</Typography>
      ) : (
        <Stack gap={2}>
          <TableContainer>
            <Table size="small" aria-label={p.aria}>
              <TableHead>
                <TableRow>
                  <TableCell>{p.plan}</TableCell>
                  <TableCell align="right">{p.active}</TableCell>
                  <TableCell align="right">{p.inactive}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {accounts.byPlan.map((row) => (
                  <TableRow key={row.planSlug ?? 'none'}>
                    <TableCell component="th" scope="row">{planName(row.planSlug)}</TableCell>
                    <TableCell align="right" sx={{ ...NUMERIC, fontWeight: 600 }}>{n(row.active)}</TableCell>
                    <TableCell align="right" sx={{ ...NUMERIC, color: 'text.secondary' }}>{n(row.inactive)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Box>
            <Typography variant="subtitle2" component="h3" sx={{ mb: 0.75 }}>{p.sourceTitle}</Typography>
            <Stack direction="row" gap={1} flexWrap="wrap">
              {accounts.bySource.map((row) => (
                <Tooltip key={row.source} title={S.sources[row.source].help} arrow enterTouchDelay={0}>
                  <Chip tabIndex={0} variant="outlined" label={`${S.sources[row.source].label}: ${p.sourceValue(row.active, row.inactive)}`} />
                </Tooltip>
              ))}
            </Stack>
          </Box>
        </Stack>
      )}
    </SectionCard>
  );
}

function PausesCard({ paused }: { paused: SaverAdminOverview['pausedSessions'] }) {
  const p = O.pauses;
  return (
    <SectionCard title={p.title} subtitle={p.subtitle}>
      {paused.total === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>{p.empty}</Typography>
      ) : (
        <Stack gap={1.5}>
          <Box component="ul" aria-label={p.aria} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {paused.byReason.map((row) => (
              <Stack component="li" key={row.reason} direction="row" justifyContent="space-between" gap={2} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
                <Typography variant="body2">{p.reasons[row.reason] ?? p.reasonOther}</Typography>
                <Typography variant="body2" sx={{ ...NUMERIC, fontWeight: 600, whiteSpace: 'nowrap' }}>{p.count(row.count)}</Typography>
              </Stack>
            ))}
          </Box>
          {paused.nextResumeAt && <Typography variant="caption" color="text.secondary">{p.next(formatServerTime(paused.nextResumeAt))}</Typography>}
        </Stack>
      )}
    </SectionCard>
  );
}

function ExportsCard({ days }: { days: SaverAdminOverview['exportsByDay'] }) {
  const e = O.exports;
  const rows = exportDays(days);
  const total = rows.reduce((sum, d) => sum + d.tenant + d.platform, 0);
  return (
    <SectionCard title={e.title} subtitle={e.subtitle} action={total > 0 ? <Chip size="small" variant="outlined" label={e.total(total)} /> : undefined}>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>{e.empty}</Typography>
      ) : (
        <TableContainer sx={{ maxHeight: 280 }}>
          <Table size="small" stickyHeader aria-label={e.aria}>
            <TableHead>
              <TableRow>
                <TableCell>{e.day}</TableCell>
                <TableCell align="right">{e.tenant}</TableCell>
                <TableCell align="right">{e.platform}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((d) => (
                <TableRow key={d.day}>
                  <TableCell component="th" scope="row">{shortDay(d.day)}</TableCell>
                  <TableCell align="right" sx={NUMERIC}>{n(d.tenant)}</TableCell>
                  <TableCell align="right" sx={NUMERIC}>{n(d.platform)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </SectionCard>
  );
}

/** Visão geral: estado do motor, indicadores, contas por plano, extrações de 14 dias, pausas e exportações. */
export default function OverviewTab() {
  const { data, failed, unavailable, loading, reload } = usePolledRead('saver-overview', () => saverAdminService.getOverview());

  if (!data) {
    if (unavailable) return <ServiceUpdatingState onRetry={reload} />;
    if (failed && !loading) {
      return (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{S.common.retry}</Button>}>
          {S.common.loadFailed}
        </Alert>
      );
    }
    return (
      <Stack spacing={2} role="status" aria-label={S.common.loading}>
        <Skeleton variant="rounded" height={64} />
        <Box sx={grid}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} variant="rounded" height={118} />)}</Box>
        <Skeleton variant="rounded" height={340} />
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {failed && <Alert severity="warning">{O.staleAlert}</Alert>}
      <EngineBannerAlert engine={data.engine} />
      <KpiGrid overview={data} />
      <ExtractionsChart days={data.extractionsByDay} />
      <Box sx={pair}>
        <PlansCard accounts={data.accounts} />
        <Stack gap={2}>
          <PausesCard paused={data.pausedSessions} />
          <ExportsCard days={data.exportsByDay} />
        </Stack>
      </Box>
      <Typography variant="caption" color="text.secondary">{O.updatedNow}</Typography>
    </Stack>
  );
}
