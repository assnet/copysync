import { useEffect, useState } from 'react';
import { Box, Button, InputAdornment, MenuItem, TextField } from '@mui/material';
import { Search } from 'lucide-react';
import { AppIcon } from '@/components';
import { SAVER_PLAN_CATALOG } from '@/features/saver/plans/catalog';
import type { SaverAccountFilters } from '../adminTypes';
import { saverAreaStrings } from '../strings/area';
import { saverAccountsStrings } from '../strings/accounts';

const s = saverAccountsStrings.filters;
const SEARCH_DEBOUNCE_MS = 400;

export const EMPTY_ACCOUNT_FILTERS: SaverAccountFilters = { search: '', plan: '', status: '' };

const PLANS = SAVER_PLAN_CATALOG.map((p) => p.planSlug as string);

/** Filtros lidos do navegador: só valores que a API aceita; o resto = sem filtro. */
export function readAccountFilters(raw: unknown): SaverAccountFilters {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_ACCOUNT_FILTERS;
  const saved = raw as Record<string, unknown>;
  return {
    search: typeof saved.search === 'string' ? saved.search.slice(0, 80) : '',
    plan: PLANS.includes(saved.plan as string) ? (saved.plan as SaverAccountFilters['plan']) : '',
    status: saved.status === 'ACTIVE' || saved.status === 'INACTIVE' ? saved.status : '',
  };
}

interface Props {
  value: SaverAccountFilters;
  onChange: (patch: Partial<SaverAccountFilters>) => void;
}

export function AccountsFilters({ value, onChange }: Props) {
  const [search, setSearch] = useState(value.search);

  // "Limpar filtros" muda o valor por fora do campo.
  useEffect(() => setSearch(value.search), [value.search]);
  useEffect(() => {
    if (search === value.search) return undefined;
    const timer = setTimeout(() => onChange({ search }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, value.search, onChange]);

  const active = Object.values(value).some(Boolean);
  return (
    <Box role="search" aria-label={s.label}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '2fr 1fr 1fr' } }}>
        <TextField
          size="small"
          label={s.search}
          placeholder={s.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputLabelProps={{ shrink: true }}
          inputProps={{ maxLength: 80 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><AppIcon icon={Search} size="sm" /></InputAdornment> }}
          sx={{ gridColumn: { sm: '1 / -1', lg: 'auto' } }}
        />
        <TextField
          select
          size="small"
          label={s.plan}
          value={value.plan}
          onChange={(e) => onChange({ plan: e.target.value as SaverAccountFilters['plan'] })}
          InputLabelProps={{ shrink: true }}
          SelectProps={{ displayEmpty: true }}
        >
          <MenuItem value="">{s.planAll}</MenuItem>
          {SAVER_PLAN_CATALOG.map((p) => <MenuItem key={p.planSlug} value={p.planSlug}>{p.name}</MenuItem>)}
        </TextField>
        <TextField
          select
          size="small"
          label={s.status}
          value={value.status}
          onChange={(e) => onChange({ status: e.target.value as SaverAccountFilters['status'] })}
          InputLabelProps={{ shrink: true }}
          SelectProps={{ displayEmpty: true }}
        >
          <MenuItem value="">{s.statusAll}</MenuItem>
          {Object.entries(s.statuses).map(([id, text]) => <MenuItem key={id} value={id}>{text}</MenuItem>)}
        </TextField>
      </Box>
      {active && <Button size="small" sx={{ mt: 1 }} onClick={() => onChange(EMPTY_ACCOUNT_FILTERS)}>{saverAreaStrings.common.clearFilters}</Button>}
    </Box>
  );
}
