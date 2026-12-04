import { Alert, Box, Button, IconButton, Skeleton, Stack, Tooltip, Typography } from '@mui/material';
import { Image, Mic, RefreshCw, Sticker, type LucideIcon } from 'lucide-react';
import { AppIcon, ServiceUpdatingState } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { exchangeSeconds } from '../exchangeRules';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { warmerAdminStrings } from '../strings';
import { exchangeErrorText, warmerExchangesStrings } from '../strings/exchanges';
import { formatDateTime, formatDuration, formatTime } from '../tabFormat';
import type { WarmerExchangeMessage, WarmerExchangeParty, WarmerMessageKind } from '../types';
import { ChatBubble } from './ChatBubble';
import { ExchangeStatusChip } from './ExchangeStatusChip';
import { WarmerDrawer } from './WarmerDrawer';
import { WarmerPhone, WarmerTenantName } from './WarmerPrivateText';

const s = warmerExchangesStrings;
const d = s.detail;
const MEDIA_ICON: Record<Exclude<WarmerMessageKind, 'TEXT'>, LucideIcon> = { IMAGE: Image, VOICE: Mic, STICKER: Sticker };

/** Só os horários que já existem, na ordem em que acontecem. */
function MessageTimes({ message: m }: { message: WarmerExchangeMessage }) {
  const steps = [
    [d.times.planned, m.dueAt],
    [d.times.sent, m.sentAt],
    [d.times.delivered, m.deliveredAt],
    [d.times.arrived, m.receivedAt],
    [d.times.read, m.readAt],
  ] as const;
  return (
    <Box component="dl" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.25, m: 0, justifyContent: 'inherit' }}>
      {steps.map(([label, at]) => {
        const time = formatTime(at);
        return time && (
          <Box key={label} sx={{ display: 'flex', gap: 0.5, fontVariantNumeric: 'tabular-nums' }}>
            <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
            <Typography component="dd" variant="caption" sx={{ m: 0 }}>{time}</Typography>
          </Box>
        );
      })}
    </Box>
  );
}

function Message({ message: m, sender, side }: { message: WarmerExchangeMessage; sender: WarmerExchangeParty; side: 'left' | 'right' }) {
  const blurText = useBlur('warmerAdmin.messageText');
  const failed = m.status === 'FAILED' || m.status === 'SKIPPED';
  return (
    <ChatBubble
      side={side}
      pending={m.status !== 'SENT' && !failed}
      failed={failed}
      footer={(
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: side === 'right' ? 'flex-end' : 'flex-start', justifyContent: side === 'right' ? 'flex-end' : 'flex-start' }}>
          {m.status !== 'SENT' && <Typography variant="caption" color={failed ? 'error' : 'text.secondary'}>{s.messageStatuses[m.status]}</Typography>}
          <MessageTimes message={m} />
          {m.errorCode && <Typography variant="caption" color="error">{exchangeErrorText(m.errorCode)}</Typography>}
        </Box>
      )}
    >
      <WarmerPhone phone={sender.phone} typographyProps={{ variant: 'caption', color: 'text.secondary', component: 'p' }} />
      {m.kind !== 'TEXT' && (
        <Stack direction="row" alignItems="center" gap={0.75}>
          <AppIcon icon={MEDIA_ICON[m.kind]} size="sm" />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.kinds[m.kind]}</Typography>
        </Stack>
      )}
      {m.body && <Blurred when={blurText}><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{m.body}</Typography></Blurred>}
    </ChatBubble>
  );
}

function Party({ label, party }: { label: string; party: WarmerExchangeParty }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <WarmerPhone phone={party.phone} typographyProps={{ variant: 'body2', sx: { fontWeight: 600 } }} />
      <WarmerTenantName name={party.sessionName} typographyProps={{ variant: 'caption', component: 'p' }} />
      <WarmerTenantName name={party.tenantName} typographyProps={{ variant: 'caption', component: 'p', color: 'text.secondary' }} />
    </Box>
  );
}

/** Conversa em linha do tempo: um balão por mensagem, com horários e erro explicado. Aberta pelo id da URL. */
export function ExchangeDrawer({ exchangeId, onClose }: { exchangeId: string | null; onClose: () => void }) {
  const { data, loading, error, notFound, unavailable, reload } = useWarmerResource(exchangeId, () => adminWarmerService.getExchange(exchangeId!));
  return (
    <WarmerDrawer
      open={exchangeId !== null}
      title={d.title}
      onClose={onClose}
      action={(
        <Tooltip title={warmerAdminStrings.common.refresh} arrow>
          <IconButton onClick={() => void reload()} aria-label={warmerAdminStrings.common.refresh} sx={{ width: 44, height: 44 }}>
            <AppIcon icon={RefreshCw} size="md" />
          </IconButton>
        </Tooltip>
      )}
    >
      {!data && unavailable && <ServiceUpdatingState onRetry={reload} compact />}
      {!data && notFound && <Alert severity="info">{d.gone}</Alert>}
      {!data && error && !unavailable && !notFound && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{warmerAdminStrings.common.retry}</Button>}>
          {error}
        </Alert>
      )}
      {!data && loading && !error && (
        <Stack gap={1.5} role="status" aria-label={warmerAdminStrings.common.loading}>
          {[96, 56, 56, 56].map((h, i) => <Skeleton key={i} variant="rounded" height={h} />)}
        </Stack>
      )}
      {data && (
        <Stack gap={2}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
            <Party label={s.list.starts} party={data.initiator} />
            <Party label={s.list.replies} party={data.responder} />
          </Box>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <ExchangeStatusChip status={data.status} />
            <Typography variant="caption" color="text.secondary">
              {[formatDateTime(data.startedAt), formatDuration(exchangeSeconds(data)), d.meta(s.strategies[data.strategy], s.sources[data.source])].join(' · ')}
            </Typography>
          </Stack>
          {data.abortReason && (
            <Alert severity="warning">
              <Typography variant="subtitle2" component="p">{d.interrupted}</Typography>
              {s.abortReasons[data.abortReason] ?? exchangeErrorText(data.abortReason)}
            </Alert>
          )}
          <Stack component="ol" gap={2} aria-label={d.timeline} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {data.messages.map((m) => {
              const fromInitiator = m.senderId === data.initiator.numberId;
              return (
                <Message
                  key={m.id}
                  message={m}
                  sender={fromInitiator ? data.initiator : data.responder}
                  side={fromInitiator ? 'left' : 'right'}
                />
              );
            })}
          </Stack>
        </Stack>
      )}
    </WarmerDrawer>
  );
}
