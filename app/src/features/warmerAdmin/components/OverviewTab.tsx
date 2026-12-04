import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert, AlertTitle, Box, Button, Card, CardContent, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import type { LucideIcon } from 'lucide-react';
import { CheckCheck, Flame, MessageSquare, MessagesSquare, Network, TriangleAlert } from 'lucide-react';
import { AppIcon, ServiceUpdatingState } from '@/components';
import { HelpTip } from '@/features/opsMetrics/components/HelpTip';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { formatInteger, formatPercent } from '../numberFormat';
import { usePolledRead } from '../hooks/usePolledRead';
import { attentionCount, engineBanner } from '../overviewRules';
import { WARMER_ADMIN_PATH } from '../paths';
import { warmerAdminStrings as S } from '../strings';
import { warmerOverviewStrings as O } from '../strings/overview';
import type { WarmerAdminOverview, WarmerEngineState } from '../types';
import { OverviewTrendChart } from './OverviewTrendChart';

const k = O.kpis;

const BANNER_SEVERITY = { running: 'success', disabled: 'warning', jobsDisabled: 'error', outsideHours: 'info' } as const;

function EngineBannerAlert({ engine }: { engine: WarmerEngineState }) {
  const banner = engineBanner(engine);
  return (
    <Alert
      severity={BANNER_SEVERITY[banner]}
      action={banner === 'disabled' ? (
        <Button color="inherit" size="small" component={Link} to={`${WARMER_ADMIN_PATH}/settings`}>{O.engine.openSettings}</Button>
      ) : undefined}
      sx={{ alignItems: 'center' }}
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
        <Typography variant="h5" component="p" color={critical ? 'error.main' : 'text.primary'} sx={{ mt: 1 }}>{value}</Typography>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>{context}</Typography>
        {children}
      </CardContent>
    </Card>
  );
}

const grid = {
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
} as const;

function KpiGrid({ overview }: { overview: WarmerAdminOverview }) {
  const { numbers, today, coverage } = overview;
  const { dialogues, messages, deliveryPercent } = today;
  const attention = attentionCount(overview);
  return (
    <Box sx={grid} role="group" aria-label={k.aria}>
      <Kpi
        label={k.active.label}
        help={k.active.help}
        icon={Flame}
        value={formatInteger(numbers.active)}
        context={k.active.context(numbers.connected, numbers.paused)}
      />
      <Kpi
        label={k.dialogues.label}
        help={k.dialogues.help}
        icon={MessagesSquare}
        value={formatInteger(dialogues.done)}
        context={k.dialogues.context(dialogues.running, dialogues.aborted)}
      />
      <Kpi
        label={k.messages.label}
        help={k.messages.help}
        icon={MessageSquare}
        value={formatInteger(messages.sent)}
        context={k.messages.context(messages.received, messages.failed)}
      />
      <Kpi
        label={k.delivery.label}
        help={k.delivery.help}
        icon={CheckCheck}
        value={deliveryPercent === null ? '–' : formatPercent(deliveryPercent)}
        context={deliveryPercent === null ? k.delivery.none : k.delivery.context(messages.delivered, messages.sent)}
      />
      <Kpi
        label={k.attention.label}
        help={k.attention.help}
        icon={TriangleAlert}
        value={formatInteger(attention)}
        critical={numbers.restrictionsOpen > 0}
        context={attention === 0 ? k.attention.none : k.attention.context(numbers.restrictionsOpen, numbers.breakersOpen)}
      />
      <Kpi
        label={k.coverage.label}
        help={k.coverage.help}
        icon={Network}
        value={coverage.possiblePairs === 0 ? '–' : formatPercent(coverage.percent)}
        context={coverage.possiblePairs === 0
          ? k.coverage.none
          : k.coverage.context(formatInteger(coverage.talkedPairs), formatInteger(coverage.possiblePairs))}
      >
        {coverage.possiblePairs > 0 && (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 0.5 }}>
            <LinearProgress
              variant="determinate"
              value={Math.min(100, coverage.percent)}
              aria-label={k.coverage.barAria}
              sx={{ flex: 1, height: 6, borderRadius: 3 }}
            />
            <Button size="small" component={Link} to={`${WARMER_ADMIN_PATH}/map`} sx={{ my: -0.5 }}>{k.coverage.openMap}</Button>
          </Stack>
        )}
      </Kpi>
    </Box>
  );
}

/** Visão geral: estado do motor, o dia de hoje e os últimos 14 dias. */
export default function OverviewTab() {
  const { data, failed, unavailable, loading, reload } = usePolledRead('overview', () => adminWarmerService.getOverview());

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
      <OverviewTrendChart trend={data.trend} />
      <Typography variant="caption" color="text.secondary">{O.updatedNow}</Typography>
    </Stack>
  );
}
