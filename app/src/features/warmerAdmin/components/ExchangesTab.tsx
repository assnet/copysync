import { useSearchParams } from 'react-router-dom';
import { Box, Button, Chip, IconButton, MenuItem, Stack, TextField, Tooltip } from '@mui/material';
import { MessagesSquare, RefreshCw, SearchX } from 'lucide-react';
import { AppIcon } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { formatInternationalPhone } from '@/features/sessions/utils';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { EMPTY_EXCHANGE_FILTERS, isPeriodInvalid, toExchangeQuery, type ExchangeFilterState } from '../exchangeRules';
import { useCursorList } from '../hooks/useCursorList';
import { WARMER_NUMBER_PARAM } from '../paths';
import { warmerAdminStrings } from '../strings';
import { warmerExchangesStrings } from '../strings/exchanges';
import { warmerSharedStrings } from '../strings/shared';
import type { WarmerExchange } from '../types';
import { CursorListFrame } from './CursorListFrame';
import { ExchangeDrawer } from './ExchangeDrawer';
import { ExchangesTable } from './ExchangesTable';

const s = warmerExchangesStrings;
const EXCHANGE_PARAM = 'exchangeId';

/** Conversas entre números. O número em foco e a conversa aberta ficam na URL; os demais filtros, na aba. */
export default function ExchangesTab() {
  const [filters, setFilters] = usePersistedState<ExchangeFilterState>('warmerAdmin.exchanges.filters', EMPTY_EXCHANGE_FILTERS);
  const [params, setParams] = useSearchParams();
  const blurPhone = useBlur('warmerAdmin.phone');
  const numberId = params.get(WARMER_NUMBER_PARAM);
  const query = toExchangeQuery(filters, numberId);
  const list = useCursorList<WarmerExchange>(JSON.stringify(query), (cursor) => adminWarmerService.listExchanges(query, cursor));

  const setParam = (name: string, value: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  });
  const clear = () => {
    setFilters(EMPTY_EXCHANGE_FILTERS);
    setParam(WARMER_NUMBER_PARAM, null);
  };
  const patch = (value: Partial<ExchangeFilterState>) => setFilters((prev) => ({ ...prev, ...value }));

  const periodInvalid = isPeriodInvalid(filters);
  const filtered = numberId !== null || Object.values(filters).some(Boolean);
  const first = list.items[0];
  const focused = first && [first.initiator, first.responder].find((p) => p.numberId === numberId);

  const dateField = (key: 'from' | 'to', label: string) => (
    <TextField
      type="datetime-local"
      size="small"
      label={label}
      value={filters[key]}
      onChange={(e) => patch({ [key]: e.target.value })}
      InputLabelProps={{ shrink: true }}
      error={key === 'to' && periodInvalid}
      helperText={key === 'to' && periodInvalid ? s.filters.periodInvalid : undefined}
    />
  );

  return (
    <Stack gap={2} sx={{ minWidth: 0 }}>
      <Box role="search" aria-label={s.filters.label}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr auto' }, alignItems: 'start' }}>
          <TextField
            select
            size="small"
            label={s.filters.status}
            value={filters.status}
            onChange={(e) => patch({ status: e.target.value as ExchangeFilterState['status'] })}
            InputLabelProps={{ shrink: true }}
            SelectProps={{ displayEmpty: true }}
          >
            <MenuItem value="">{warmerSharedStrings.all}</MenuItem>
            {Object.entries(s.statuses).map(([id, label]) => <MenuItem key={id} value={id}>{label}</MenuItem>)}
          </TextField>
          {dateField('from', s.filters.from)}
          {dateField('to', s.filters.to)}
          <Tooltip title={warmerAdminStrings.common.refresh} arrow>
            <IconButton aria-label={warmerAdminStrings.common.refresh} onClick={() => void list.reload()} sx={{ width: 44, height: 44, justifySelf: 'end' }}>
              <AppIcon icon={RefreshCw} size="md" />
            </IconButton>
          </Tooltip>
        </Box>
        {filtered && (
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ mt: 1 }}>
            {numberId && (
              <Chip
                size="small"
                label={<>{s.filters.number}{focused && <>: <Blurred when={blurPhone} inline>{formatInternationalPhone(focused.phone)}</Blurred></>}</>}
                onDelete={() => setParam(WARMER_NUMBER_PARAM, null)}
              />
            )}
            <Button size="small" onClick={clear}>{warmerSharedStrings.clearFilters}</Button>
          </Stack>
        )}
      </Box>

      <CursorListFrame
        list={list}
        empty={filtered
          ? {
            title: s.empty.filteredTitle,
            icon: <AppIcon icon={SearchX} size="lg" />,
            action: <Button sx={{ mt: 1 }} onClick={clear}>{warmerSharedStrings.clearFilters}</Button>,
          }
          : { title: s.empty.title, description: s.empty.description, icon: <AppIcon icon={MessagesSquare} size="lg" /> }}
      >
        <ExchangesTable items={list.items} onOpen={(id) => setParam(EXCHANGE_PARAM, id)} />
      </CursorListFrame>

      <ExchangeDrawer exchangeId={params.get(EXCHANGE_PARAM)} onClose={() => setParam(EXCHANGE_PARAM, null)} />
    </Stack>
  );
}
