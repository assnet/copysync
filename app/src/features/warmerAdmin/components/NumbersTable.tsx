import { useState, type MouseEvent } from 'react';
import {
  Box, Card, Divider, IconButton, Menu, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { EllipsisVertical, Flame } from 'lucide-react';
import { AppIcon } from '@/components';
import { formatCount, formatDateTime } from '../tabFormat';
import { numberActions } from '../numberRules';
import { warmerAdminStrings } from '../strings';
import { warmerNumbersStrings } from '../strings/numbers';
import { warmerSharedStrings } from '../strings/shared';
import type { WarmerAdminNumber, WarmerNumberAction } from '../types';
import { HeadHint } from './HeadHint';
import { WarmerPhone, WarmerTenantName } from './WarmerPrivateText';
import { WarmerStateChip } from './WarmerStateChip';

const s = warmerNumbersStrings;
const NUMERIC = { fontVariantNumeric: 'tabular-nums' } as const;
/** Só cabe inteira em tela larga; o worker também está no detalhe. */
const WIDE_ONLY = { display: { xs: 'none', xl: 'table-cell' } } as const;
/** Com a tabela rolando para o lado, as ações continuam à vista. */
const STICKY_END = { position: 'sticky', right: 0, bgcolor: 'background.paper' } as const;

interface Props {
  items: WarmerAdminNumber[];
  onOpen: (number: WarmerAdminNumber) => void;
  onAction: (number: WarmerAdminNumber, action: WarmerNumberAction) => void;
  onRelease: (number: WarmerAdminNumber) => void;
  onOnlyTenant: (number: WarmerAdminNumber) => void;
}

function RowMenu({ number, ...on }: { number: WarmerAdminNumber } & Omit<Props, 'items'>) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const pick = (run: () => void) => () => {
    setAnchor(null);
    run();
  };
  const actions = numberActions(number);
  return (
    // O menu é portal: sem isto o clique num item abriria também o detalhe da linha.
    <Box component="span" onClick={(e: MouseEvent) => e.stopPropagation()}>
      <Tooltip title={s.table.menu} arrow>
        <IconButton
          aria-label={s.table.menu}
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ width: 44, height: 44 }}
        >
          <AppIcon icon={EllipsisVertical} size="md" />
        </IconButton>
      </Tooltip>
      <Menu open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)}>
        <MenuItem onClick={pick(() => on.onOpen(number))}>{s.menu.details}</MenuItem>
        {actions.length > 0 && <Divider />}
        {actions.map((action) => (
          <MenuItem key={action} onClick={pick(() => on.onAction(number, action))} sx={action === 'REMOVE' ? { color: 'error.main' } : undefined}>
            {s.actions[action].label}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={pick(() => on.onRelease(number))}>{s.menu.release}</MenuItem>
        <MenuItem onClick={pick(() => on.onOnlyTenant(number))}>{s.menu.onlyTenant}</MenuItem>
      </Menu>
    </Box>
  );
}

/** Telefone, nome da sessão e a marca de sessão só para aquecer. */
export function NumberIdentity({ number }: { number: Pick<WarmerAdminNumber, 'phone' | 'sessionName' | 'dedicated'> }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <WarmerPhone phone={number.phone} focusable={false} typographyProps={{ variant: 'body2', sx: { fontWeight: 600, ...NUMERIC } }} />
      <Stack direction="row" alignItems="center" gap={0.5} sx={{ minWidth: 0, color: 'text.secondary' }}>
        {number.dedicated && (
          <Tooltip title={warmerAdminStrings.dedicated} arrow>
            <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0 }}>
              <AppIcon icon={Flame} size="sm" label={warmerAdminStrings.dedicated} />
            </Box>
          </Tooltip>
        )}
        <WarmerTenantName name={number.sessionName} focusable={false} typographyProps={{ variant: 'caption', component: 'p' }} />
      </Stack>
    </Box>
  );
}

function StateCell({ number }: { number: WarmerAdminNumber }) {
  const until = number.breaker.state === 'OPEN' ? formatDateTime(number.breaker.until) : null;
  const note = number.openRestriction
    ? warmerAdminStrings.signals[number.openRestriction.signal]?.label
    : until
      ? s.table.restAt(until)
      : number.pauseReason && warmerAdminStrings.pauseReasons[number.pauseReason];
  return (
    <Stack alignItems="flex-start" gap={0.25}>
      <WarmerStateChip state={number.state} pauseReason={number.pauseReason} />
      {note && <Typography variant="caption" color="text.secondary">{note}</Typography>}
    </Stack>
  );
}

const stageOf = (n: WarmerAdminNumber) => `${warmerAdminStrings.day(n.day)} · ${warmerAdminStrings.phase(n.phase)}`;

/** Uma linha por número; em tela estreita vira lista de cartões. A linha inteira abre o detalhe. */
export function NumbersTable({ items, ...on }: Props) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('md'));

  if (compact) {
    return (
      <Stack component="ul" aria-label={s.table.label} gap={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {items.map((n) => (
          <Card
            component="li"
            key={n.id}
            variant="outlined"
            data-testid="warmer-number-row"
            onClick={() => on.onOpen(n)}
            sx={{ p: 1.75, cursor: 'pointer' }}
          >
            <Stack direction="row" gap={1} alignItems="flex-start">
              <Box sx={{ flex: 1, minWidth: 0 }}><NumberIdentity number={n} /></Box>
              <RowMenu number={n} {...on} />
            </Stack>
            <Stack gap={0.75} sx={{ mt: 0.5 }}>
              <StateCell number={n} />
              <WarmerTenantName name={n.tenantName} focusable={false} typographyProps={{ variant: 'body2' }} />
              <Typography variant="caption" color="text.secondary" sx={NUMERIC}>
                {[stageOf(n), `${s.table.health}: ${n.healthScore ?? warmerSharedStrings.empty}`].join(' · ')}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={NUMERIC}>
                {`${s.table.today}: ${s.table.sent(n.today.sent)} · ${s.table.received(n.today.received)}`}
              </Typography>
            </Stack>
          </Card>
        ))}
      </Stack>
    );
  }

  return (
    <TableContainer component={Card} variant="outlined" sx={{ overflowX: 'auto' }}>
      <Table size="small" aria-label={s.table.label} sx={{ minWidth: 860, '& tbody tr:last-of-type td': { borderBottom: 0 } }}>
        <TableHead>
          <TableRow>
            <TableCell>{s.table.number}</TableCell>
            <TableCell>{s.table.tenant}</TableCell>
            <TableCell>{s.table.state}</TableCell>
            <TableCell><HeadHint label={s.table.stage} hint={warmerAdminStrings.phaseHelp} /></TableCell>
            <TableCell align="right"><HeadHint label={s.table.health} hint={s.table.healthHelp} /></TableCell>
            <TableCell align="right"><HeadHint label={s.table.today} hint={s.table.todayHelp} /></TableCell>
            <TableCell sx={WIDE_ONLY}><HeadHint label={s.table.worker} hint={s.table.workerHelp} /></TableCell>
            <TableCell align="right" sx={STICKY_END}>{s.table.actions}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((n) => (
            <TableRow key={n.id} hover data-testid="warmer-number-row" onClick={() => on.onOpen(n)} sx={{ cursor: 'pointer' }}>
              <TableCell sx={{ maxWidth: 200 }}><NumberIdentity number={n} /></TableCell>
              <TableCell sx={{ maxWidth: 180 }}>
                <WarmerTenantName name={n.tenantName} focusable={false} typographyProps={{ variant: 'body2' }} />
              </TableCell>
              <TableCell><StateCell number={n} /></TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{stageOf(n)}</TableCell>
              <TableCell align="right" sx={NUMERIC}>{n.healthScore ?? warmerSharedStrings.empty}</TableCell>
              <TableCell align="right" sx={{ whiteSpace: 'nowrap', ...NUMERIC }}>
                <Typography variant="body2">{s.table.sent(n.today.sent)}</Typography>
                <Typography variant="body2" color="text.secondary">{s.table.received(n.today.received)}</Typography>
                {n.today.failed > 0 && <Typography variant="caption" color="error">{s.table.failedToday(n.today.failed)}</Typography>}
              </TableCell>
              <TableCell sx={{ maxWidth: 130, ...WIDE_ONLY }}>
                <Tooltip title={n.ownerWorkerId ?? ''} arrow>
                  <Typography variant="caption" color="text.secondary" noWrap component="p" sx={{ fontFamily: n.ownerWorkerId ? 'monospace' : undefined }}>
                    {n.ownerWorkerId ?? s.table.noWorker}
                  </Typography>
                </Tooltip>
              </TableCell>
              <TableCell align="right" sx={{ py: 0.5, ...STICKY_END }}><RowMenu number={n} {...on} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** Contagens em grade, para o detalhe. */
export function CountersGrid({ counters }: { counters: WarmerAdminNumber['today'] }) {
  const labels = s.detail.counters;
  return (
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 1.5, m: 0 }}>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
        // `column-reverse`: o número vem em cima, mas o leitor de tela ouve o rótulo primeiro.
        <Box key={key} sx={{ display: 'flex', flexDirection: 'column-reverse', justifyContent: 'flex-end' }}>
          <Typography component="dt" variant="caption" color="text.secondary">{labels[key]}</Typography>
          <Typography component="dd" variant="h6" sx={{ m: 0, lineHeight: 1.2, ...NUMERIC }}>{formatCount(counters[key])}</Typography>
        </Box>
      ))}
    </Box>
  );
}
