import {
  Box, Card, IconButton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import { ArrowLeftRight, ChevronRight } from 'lucide-react';
import { AppIcon } from '@/components';
import { exchangeSeconds } from '../exchangeRules';
import { warmerExchangesStrings } from '../strings/exchanges';
import { formatDateTime, formatDuration } from '../tabFormat';
import type { WarmerExchange, WarmerExchangeParty } from '../types';
import { ExchangeStatusChip } from './ExchangeStatusChip';
import { HeadHint } from './HeadHint';
import { WarmerPhone, WarmerTenantName } from './WarmerPrivateText';

const s = warmerExchangesStrings.list;
const NUMERIC = { fontVariantNumeric: 'tabular-nums' } as const;

function Party({ party, compact = false }: { party: WarmerExchangeParty; compact?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <WarmerPhone phone={party.phone} focusable={false} typographyProps={{ variant: 'body2', sx: { fontWeight: 600, ...NUMERIC, ...(compact && { fontSize: 12, letterSpacing: 0 }) } }} />
      <WarmerTenantName name={party.tenantName} focusable={false} typographyProps={{ variant: 'caption', component: 'p', color: 'text.secondary' }} />
    </Box>
  );
}

function OpenButton({ onOpen }: { onOpen: () => void }) {
  return (
    <Tooltip title={s.open} arrow>
      <IconButton
        aria-label={s.open}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        sx={{ width: 44, height: 44 }}
      >
        <AppIcon icon={ChevronRight} size="md" />
      </IconButton>
    </Tooltip>
  );
}

/** Uma linha por conversa; em tela estreita vira lista de cartões. A linha inteira abre a conversa. */
export function ExchangesTable({ items, onOpen }: { items: WarmerExchange[]; onOpen: (id: string) => void }) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('md'));

  if (compact) {
    return (
      <Stack component="ul" aria-label={s.label} gap={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {items.map((e) => (
          <Card component="li" key={e.id} variant="outlined" data-testid="warmer-exchange-row" onClick={() => onOpen(e.id)} sx={{ p: 1.75, cursor: 'pointer' }}>
            <Stack direction="row" alignItems="center" gap={1}>
              <Box sx={{ flex: 1, minWidth: 0 }}><Party party={e.initiator} compact /></Box>
              <Box sx={{ color: 'text.secondary', display: 'flex' }}><AppIcon icon={ArrowLeftRight} size="sm" /></Box>
              <Box sx={{ flex: 1, minWidth: 0 }}><Party party={e.responder} compact /></Box>
            </Stack>
            <Stack direction="row" alignItems="center" gap={1} sx={{ mt: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <ExchangeStatusChip status={e.status} />
                <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5, ...NUMERIC }}>
                  {[formatDateTime(e.startedAt), s.progressValue(e.sent, e.turns), s.arrived(e.received)].join(' · ')}
                </Typography>
              </Box>
              <OpenButton onOpen={() => onOpen(e.id)} />
            </Stack>
          </Card>
        ))}
      </Stack>
    );
  }

  return (
    <TableContainer component={Card} variant="outlined" sx={{ overflowX: 'auto' }}>
      <Table size="small" aria-label={s.label} sx={{ minWidth: 820, '& .MuiTableCell-root': { px: { md: 1.25, xl: 2 } }, '& tbody tr:last-of-type td': { borderBottom: 0 } }}>
        <TableHead>
          <TableRow>
            <TableCell>{s.starts}</TableCell>
            <TableCell>{s.replies}</TableCell>
            <TableCell>{s.status}</TableCell>
            <TableCell align="right"><HeadHint label={s.progress} hint={s.progressHelp} /></TableCell>
            <TableCell>{s.startedAt}</TableCell>
            <TableCell>{s.duration}</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((e) => (
            <TableRow key={e.id} hover data-testid="warmer-exchange-row" onClick={() => onOpen(e.id)} sx={{ cursor: 'pointer' }}>
              <TableCell sx={{ maxWidth: 200 }}><Party party={e.initiator} /></TableCell>
              <TableCell sx={{ maxWidth: 200 }}><Party party={e.responder} /></TableCell>
              <TableCell><ExchangeStatusChip status={e.status} /></TableCell>
              <TableCell align="right" sx={{ whiteSpace: 'nowrap', ...NUMERIC }}>
                <Typography variant="body2">{s.progressValue(e.sent, e.turns)}</Typography>
                <Typography variant="caption" color="text.secondary">{s.arrived(e.received)}</Typography>
              </TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap', ...NUMERIC }}>{formatDateTime(e.startedAt)}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap', ...NUMERIC }}>{formatDuration(exchangeSeconds(e))}</TableCell>
              <TableCell align="right" sx={{ py: 0.5 }}><OpenButton onOpen={() => onOpen(e.id)} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
