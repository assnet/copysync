import {
  Box, Button, Card, Chip, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography, useMediaQuery,
  useTheme,
} from '@mui/material';
import { RefreshCw } from 'lucide-react';
import { AppIcon } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { saverPlanBySlug } from '@/features/saver/plans/catalog';
import { HeadHint } from '@/features/warmerAdmin/components/HeadHint';
import { formatDateTime, formatDay } from '@/features/warmerAdmin/tabFormat';
import type { SaverAdminAccountRow } from '../adminTypes';
import { saverAreaStrings as S } from '../strings/area';
import { saverAccountsStrings } from '../strings/accounts';
import { UsageBar } from './UsageBar';

const s = saverAccountsStrings.table;
const u = saverAccountsStrings.usage;
/** Com a tabela rolando para o lado, a ação continua à vista. */
const STICKY_END = { position: 'sticky', right: 0, bgcolor: 'background.paper' } as const;

interface Props {
  items: SaverAdminAccountRow[];
  onManage: (account: SaverAdminAccountRow) => void;
}

const planName = (slug: string | null | undefined) => (slug ? saverPlanBySlug(slug)?.name ?? S.planOther : S.planNone);

function Identity({ account }: { account: SaverAdminAccountRow }) {
  const blurred = useBlur('saverAdmin.tenantNames');
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap><Blurred when={blurred} inline>{account.name}</Blurred></Typography>
      <Typography variant="caption" color="text.secondary" component="p" noWrap><Blurred when={blurred} inline>{account.slug}</Blurred></Typography>
      {account.tenantStatus !== 'ACTIVE' && (
        <Chip size="small" color="warning" variant="outlined" label={S.tenantStatuses[account.tenantStatus]} sx={{ mt: 0.5 }} />
      )}
    </Box>
  );
}

function Plan({ account }: { account: SaverAdminAccountRow }) {
  const { product } = account;
  const active = product?.status === 'ACTIVE';
  const since = product?.inactiveSince ? formatDay(product.inactiveSince) : null;
  return (
    <Stack direction="row" alignItems="center" gap={0.75} flexWrap="wrap">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{planName(product?.planSlug)}</Typography>
      <Tooltip title={!active && since ? s.inactiveSince(since) : ''} arrow>
        <Chip size="small" color={active ? 'success' : 'default'} variant="outlined" label={active ? s.active : s.inactive} />
      </Tooltip>
      {account.autoRefreshEnabled && (
        <Tooltip title={s.autoRefresh} arrow>
          <Box component="span" sx={{ display: 'inline-flex', color: 'text.secondary' }}>
            <AppIcon icon={RefreshCw} size="sm" label={s.autoRefresh} />
          </Box>
        </Tooltip>
      )}
    </Stack>
  );
}

function Source({ account }: { account: SaverAdminAccountRow }) {
  if (!account.product) return <>{S.none}</>;
  const source = S.sources[account.product.source];
  return (
    <Tooltip title={source.help} arrow enterTouchDelay={0}>
      <Chip tabIndex={0} size="small" variant={account.product.source === 'ADMIN' ? 'filled' : 'outlined'} label={source.label} />
    </Tooltip>
  );
}

function Usage({ account }: { account: SaverAdminAccountRow }) {
  const inactive = account.product?.status !== 'ACTIVE';
  return (
    <Stack gap={0.75} sx={{ minWidth: 0 }}>
      <UsageBar label={u.groups} usage={account.usage.groups} inactive={inactive} />
      <UsageBar label={u.contacts} usage={account.usage.contacts} inactive={inactive} />
      <UsageBar label={u.scans} usage={account.usage.scansLast24h} inactive={inactive} />
    </Stack>
  );
}

function ManageButton({ account, onManage, fullWidth }: { account: SaverAdminAccountRow; onManage: Props['onManage']; fullWidth?: boolean }) {
  const blurred = useBlur('saverAdmin.tenantNames');
  return (
    <Button
      variant="outlined"
      size="small"
      fullWidth={fullWidth}
      onClick={() => onManage(account)}
      aria-label={blurred ? undefined : s.manageAria(account.name)}
      sx={{ minHeight: 44, whiteSpace: 'nowrap' }}
    >
      {s.manage}
    </Button>
  );
}

const sessionsText = ({ sessions }: SaverAdminAccountRow) => s.sessionsValue(sessions.connected, sessions.total);
const lastText = (account: SaverAdminAccountRow) => formatDateTime(account.lastExtractionAt) ?? s.never;

/** Contas com o Saver: tabela a partir de `md`, cartões no celular. */
export function AccountsTable({ items, onManage }: Props) {
  const theme = useTheme();
  const cards = useMediaQuery(theme.breakpoints.down('md'));

  if (cards) {
    return (
      <Stack component="ul" gap={1.5} aria-label={s.aria} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {items.map((account) => (
          <Card component="li" key={account.id} data-testid="saver-account-row" sx={{ p: 2 }}>
            <Stack gap={1.5}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                <Identity account={account} />
                <Source account={account} />
              </Stack>
              <Plan account={account} />
              <Usage account={account} />
              <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 2, rowGap: 0.25, m: 0 }}>
                <Typography component="dt" variant="caption" color="text.secondary">{s.sessions}</Typography>
                <Typography component="dd" variant="caption" sx={{ m: 0, textAlign: 'right' }}>{sessionsText(account)}</Typography>
                <Typography component="dt" variant="caption" color="text.secondary">{s.lastExtraction}</Typography>
                <Typography component="dd" variant="caption" sx={{ m: 0, textAlign: 'right' }}>{lastText(account)}</Typography>
              </Box>
              <ManageButton account={account} onManage={onManage} fullWidth />
            </Stack>
          </Card>
        ))}
      </Stack>
    );
  }

  return (
    <TableContainer component={Card}>
      <Table size="small" aria-label={s.aria}>
        <TableHead>
          <TableRow>
            <TableCell>{s.account}</TableCell>
            <TableCell>{s.plan}</TableCell>
            <TableCell><HeadHint label={s.source} hint={s.sourceHint} /></TableCell>
            <TableCell sx={{ minWidth: 220 }}><HeadHint label={s.usage} hint={s.usageHint} /></TableCell>
            <TableCell><HeadHint label={s.sessions} hint={s.sessionsHint} /></TableCell>
            <TableCell>{s.lastExtraction}</TableCell>
            <TableCell sx={STICKY_END} />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((account) => (
            <TableRow key={account.id} data-testid="saver-account-row" hover>
              <TableCell sx={{ maxWidth: 240 }}><Identity account={account} /></TableCell>
              <TableCell><Plan account={account} /></TableCell>
              <TableCell><Source account={account} /></TableCell>
              <TableCell sx={{ py: 1.25 }}><Usage account={account} /></TableCell>
              <TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                <Box component="span" aria-label={s.sessionsAria(account.sessions.connected, account.sessions.total)}>{sessionsText(account)}</Box>
              </TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap', color: account.lastExtractionAt ? 'text.primary' : 'text.secondary' }}>{lastText(account)}</TableCell>
              <TableCell align="right" sx={STICKY_END}><ManageButton account={account} onManage={onManage} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
