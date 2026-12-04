import { useEffect, useState } from 'react';
import { Box, Button, Chip, InputAdornment, MenuItem, TextField } from '@mui/material';
import { Search } from 'lucide-react';
import { AppIcon } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { warmerAdminStrings } from '../strings';
import { warmerNumbersStrings } from '../strings/numbers';
import { warmerSharedStrings } from '../strings/shared';
import type { WarmerNumberFilters } from '../types';

const s = warmerNumbersStrings.filters;
const SEARCH_DEBOUNCE_MS = 400;

/** `tenantName` só para o chip: o filtro da API é pelo id. */
export type NumbersFilterState = Required<WarmerNumberFilters> & { tenantName: string };

export const EMPTY_NUMBER_FILTERS: NumbersFilterState = {
  tenantId: '', tenantName: '', status: '', pauseReason: '', breakerState: '', search: '',
};

interface Props {
  value: NumbersFilterState;
  onChange: (patch: Partial<NumbersFilterState>) => void;
}

export function NumbersFilters({ value, onChange }: Props) {
  const blurTenant = useBlur('warmerAdmin.tenantName');
  const [search, setSearch] = useState(value.search);

  // "Limpar filtros" muda o valor por fora do campo.
  useEffect(() => setSearch(value.search), [value.search]);
  useEffect(() => {
    if (search === value.search) return;
    const timer = setTimeout(() => onChange({ search }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, value.search, onChange]);

  const select = <K extends 'status' | 'pauseReason' | 'breakerState'>(key: K, label: string, all: string, options: [string, string][]) => (
    <TextField
      select
      size="small"
      label={label}
      value={value[key]}
      onChange={(e) => onChange({ [key]: e.target.value } as Partial<NumbersFilterState>)}
      InputLabelProps={{ shrink: true }}
      SelectProps={{ displayEmpty: true }}
    >
      <MenuItem value="">{all}</MenuItem>
      {options.map(([id, text]) => <MenuItem key={id} value={id}>{text}</MenuItem>)}
    </TextField>
  );

  const active = Object.values(value).some(Boolean);
  return (
    <Box role="search" aria-label={s.label}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '2fr 1fr 1fr 1fr' } }}>
        <TextField
          size="small"
          label={s.search}
          placeholder={s.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputLabelProps={{ shrink: true }}
          inputProps={{ maxLength: 100 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><AppIcon icon={Search} size="sm" /></InputAdornment> }}
        />
        {select('status', s.status, s.statusAll, Object.entries(s.statuses))}
        {select('pauseReason', s.pauseReason, warmerSharedStrings.all, Object.entries(warmerAdminStrings.pauseReasons))}
        {select('breakerState', s.breaker, warmerSharedStrings.all, Object.entries(warmerAdminStrings.breakerStates).map(([id, b]) => [id, b.label]))}
      </Box>
      {active && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mt: 1 }}>
          {value.tenantId && (
            <Chip
              size="small"
              label={<>{s.tenantOnly}: <Blurred when={blurTenant} inline>{value.tenantName}</Blurred></>}
              onDelete={() => onChange({ tenantId: '', tenantName: '' })}
            />
          )}
          <Button size="small" onClick={() => onChange(EMPTY_NUMBER_FILTERS)}>{warmerSharedStrings.clearFilters}</Button>
        </Box>
      )}
    </Box>
  );
}
