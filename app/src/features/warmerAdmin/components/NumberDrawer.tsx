import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Divider, IconButton, Skeleton, Stack, Tooltip, Typography } from '@mui/material';
import { RefreshCw } from 'lucide-react';
import { AppIcon, ServiceUpdatingState } from '@/components';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { formatDateTime, formatDay } from '../tabFormat';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { numberActions } from '../numberRules';
import { warmerExchangesPath } from '../paths';
import { warmerAdminStrings, warmerBreakerReasonLabel } from '../strings';
import { warmerNumbersStrings } from '../strings/numbers';
import type { WarmerAdminNumber, WarmerExchange, WarmerNumberAction } from '../types';
import { ExchangeStatusChip } from './ExchangeStatusChip';
import { CountersGrid, NumberIdentity } from './NumbersTable';
import { RestrictionItem } from './RestrictionItem';
import { WarmerDrawer } from './WarmerDrawer';
import { WarmerPhone, WarmerTenantName } from './WarmerPrivateText';
import { WarmerStateChip } from './WarmerStateChip';

const s = warmerNumbersStrings;
const d = s.detail;
const RECENT_EXCHANGES = 5;

interface Props {
  numberId: string | null;
  /** Muda depois de uma ação: relê o detalhe aberto. */
  version: number;
  onClose: () => void;
  onAction: (number: WarmerAdminNumber, action: WarmerNumberAction) => void;
  onRelease: (number: WarmerAdminNumber) => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box component="section">
      <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>{title}</Typography>
      {children}
    </Box>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack direction="row" justifyContent="space-between" gap={2}>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, minWidth: 0, textAlign: 'right', overflowWrap: 'anywhere' }}>{children}</Typography>
    </Stack>
  );
}

function RecentExchange({ exchange, numberId }: { exchange: WarmerExchange; numberId: string }) {
  const partner = exchange.initiator.numberId === numberId ? exchange.responder : exchange.initiator;
  return (
    <Stack component="li" direction="row" alignItems="center" gap={1} sx={{ py: 1, borderTop: 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" gap={0.5} alignItems="baseline">
          <Typography variant="body2" color="text.secondary">{d.with}</Typography>
          <WarmerPhone phone={partner.phone} typographyProps={{ variant: 'body2' }} />
        </Stack>
        <Typography variant="caption" color="text.secondary">{formatDateTime(exchange.startedAt)}</Typography>
      </Box>
      <ExchangeStatusChip status={exchange.status} />
    </Stack>
  );
}

/** Detalhe do número: semana, descanso, worker, conversas recentes e sinais de restrição. Aberto pelo id da URL. */
export function NumberDrawer({ numberId, version, onClose, onAction, onRelease }: Props) {
  const detail = useWarmerResource(numberId, () => adminWarmerService.getNumber(numberId!), version);
  const exchanges = useWarmerResource(numberId, () => adminWarmerService.listExchanges({ numberId: numberId! }), version);
  const restrictions = useWarmerResource(numberId, () => adminWarmerService.listRestrictions({ numberId: numberId! }), version);
  const reloadAll = () => {
    void detail.reload();
    void exchanges.reload();
    void restrictions.reload();
  };

  const number = detail.data?.number ?? null;
  return (
    <WarmerDrawer
      open={numberId !== null}
      title={d.title}
      onClose={onClose}
      action={(
        <Tooltip title={warmerAdminStrings.common.refresh} arrow>
          <IconButton onClick={reloadAll} aria-label={warmerAdminStrings.common.refresh} sx={{ width: 44, height: 44 }}>
            <AppIcon icon={RefreshCw} size="md" />
          </IconButton>
        </Tooltip>
      )}
    >
      {!number && detail.unavailable && <ServiceUpdatingState onRetry={detail.reload} compact />}
      {!number && detail.notFound && <Alert severity="info">{d.gone}</Alert>}
      {!number && detail.error && !detail.unavailable && !detail.notFound && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={reloadAll}>{warmerAdminStrings.common.retry}</Button>}>
          {detail.error}
        </Alert>
      )}
      {!number && detail.loading && !detail.error && (
        <Stack gap={1.5} role="status" aria-label={warmerAdminStrings.common.loading}>
          {[72, 120, 160].map((h) => <Skeleton key={h} variant="rounded" height={h} />)}
        </Stack>
      )}
      {number && detail.data && (
        <Stack gap={2.5} divider={<Divider flexItem />}>
          <Stack gap={1}>
            <NumberIdentity number={number} />
            <WarmerTenantName name={number.tenantName} typographyProps={{ variant: 'body2' }} />
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
              <WarmerStateChip state={number.state} pauseReason={number.pauseReason} />
              <Typography variant="body2" color="text.secondary">
                {`${warmerAdminStrings.day(number.day)} · ${warmerAdminStrings.phase(number.phase)}`}
              </Typography>
            </Stack>
            {number.pauseReason && <Typography variant="body2">{warmerAdminStrings.pauseReasons[number.pauseReason]}.</Typography>}
            <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 0.5 }}>
              {numberActions(number).map((action, i) => (
                <Button
                  key={action}
                  size="small"
                  variant={i === 0 ? 'contained' : 'outlined'}
                  color={action === 'REMOVE' ? 'error' : 'primary'}
                  onClick={() => onAction(number, action)}
                  sx={{ minHeight: 40 }}
                >
                  {s.actions[action].label}
                </Button>
              ))}
              <Button size="small" onClick={() => onRelease(number)} sx={{ minHeight: 40 }}>{d.release}</Button>
            </Stack>
          </Stack>

          <Section title={d.last7}><CountersGrid counters={detail.data.last7Days} /></Section>

          <Stack component="dl" gap={0.75} sx={{ m: 0 }}>
            <Fact label={warmerAdminStrings.health.label}>
              {number.healthScore === null ? warmerAdminStrings.health.none : warmerAdminStrings.health.value(number.healthScore)}
            </Fact>
            <Fact label={d.breaker}>
              {[
                warmerAdminStrings.breakerStates[number.breaker.state].label,
                number.breaker.state !== 'CLOSED' && warmerBreakerReasonLabel(number.breaker.reason),
                number.breaker.state === 'OPEN' && number.breaker.until && d.breakerUntil(formatDateTime(number.breaker.until) ?? ''),
                number.breaker.consecutiveFailures > 0 && d.breakerFailures(number.breaker.consecutiveFailures),
              ].filter(Boolean).join(' · ')}
            </Fact>
            <Fact label={d.sessionStatus}>{number.sessionStatus === 'CONNECTED' ? d.connected : d.notConnected}</Fact>
            <Fact label={d.worker}>{number.ownerWorkerId ?? s.table.noWorker}</Fact>
            <Fact label={d.nextPlan}>{(number.state === 'WARMING' && formatDateTime(number.nextPlanAt)) || d.nextPlanNone}</Fact>
            <Typography component="div" variant="caption" color="text.secondary">{d.since(formatDay(number.enrolledAt) ?? '')}</Typography>
          </Stack>

          <Section title={d.restrictions}>
            {restrictions.error && <Alert severity="error">{restrictions.error}</Alert>}
            {restrictions.loading && !restrictions.data && <Skeleton variant="rounded" height={56} />}
            {restrictions.data?.items.length === 0 && <Typography variant="body2" color="text.secondary">{d.restrictionsEmpty}</Typography>}
            <Stack component="ul" gap={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {restrictions.data?.items.map((r) => <RestrictionItem key={r.id} restriction={r} />)}
            </Stack>
          </Section>

          <Section title={d.exchanges}>
            {exchanges.error && <Alert severity="error">{exchanges.error}</Alert>}
            {exchanges.loading && !exchanges.data && <Skeleton variant="rounded" height={56} />}
            {exchanges.data?.items.length === 0 && <Typography variant="body2" color="text.secondary">{d.exchangesEmpty}</Typography>}
            <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {exchanges.data?.items.slice(0, RECENT_EXCHANGES).map((e) => <RecentExchange key={e.id} exchange={e} numberId={number.id} />)}
            </Box>
            {(exchanges.data?.items.length ?? 0) > 0 && (
              <Button component={Link} to={warmerExchangesPath(number.id)} size="small" sx={{ mt: 1 }}>{d.exchangesAll}</Button>
            )}
          </Section>
        </Stack>
      )}
    </WarmerDrawer>
  );
}
