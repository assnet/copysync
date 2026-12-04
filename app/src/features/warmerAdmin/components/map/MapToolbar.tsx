import { useMemo, useState } from 'react';
import {
  Autocomplete, Box, IconButton, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { Grid3x3, List, RefreshCw, Search, Waypoints } from 'lucide-react';
import { AppIcon } from '@/components';
import { useBlur } from '@/features/privacy';
import { formatInternationalPhone } from '@/features/sessions/utils';
import { useNumberSearch } from '../../hooks/useNumberSearch';
import { warmerMapStrings as M } from '../../strings/map';
import type { WarmerMapNode, WarmerMapWindow } from '../../types';
import { SessionName } from './MapLabels';

const t = M.toolbar;
const WINDOWS: readonly WarmerMapWindow[] = ['24h', '7d', '30d'];

export type MapView = 'wheel' | 'matrix';
type NumberOption = Pick<WarmerMapNode, 'id' | 'sessionName' | 'tenantName' | 'phone'>;

interface Props {
  window: WarmerMapWindow;
  onWindow: (window: WarmerMapWindow) => void;
  view: MapView;
  onView: (view: MapView) => void;
  /** Celular: a roda vira lista. */
  compact: boolean;
  nodes: readonly WarmerMapNode[];
  /** Há números fora do desenho: a busca também vai ao servidor. */
  searchServer: boolean;
  selected: WarmerMapNode | null;
  onSelect: (id: string | null) => void;
  updatedAt: string | null;
  onRefresh: () => void;
}

export function MapToolbar({
  window, onWindow, view, onView, compact, nodes, searchServer, selected, onSelect, updatedAt, onRefresh,
}: Props) {
  const [text, setText] = useState('');
  const blurred = useBlur('warmerAdmin.tenantName');
  const phoneBlurred = useBlur('warmerAdmin.phone');
  const search = useNumberSearch(text, searchServer);
  const options = useMemo<NumberOption[]>(() => {
    const known = new Set(nodes.map((n) => n.id));
    return [...nodes, ...search.items.filter((n) => !known.has(n.id))];
  }, [nodes, search.items]);
  // Mesma referência a cada releitura do mapa: o Autocomplete desfaz o que se digita quando o objeto do valor muda.
  const selectedId = selected?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => selected, [selectedId]);

  return (
    <Box
      role="group"
      aria-label={t.aria}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1.5,
        alignItems: 'center',
      }}
    >
      <ToggleButtonGroup
        exclusive
        size="small"
        fullWidth={compact}
        value={view}
        aria-label={t.view}
        onChange={(_, next: MapView | null) => { if (next) onView(next); }}
      >
        <ToggleButton value="wheel" sx={{ gap: 0.75, px: 1.5, minHeight: 44, textTransform: 'none' }}>
          <AppIcon icon={compact ? List : Waypoints} />{compact ? t.list : t.wheel}
        </ToggleButton>
        <ToggleButton value="matrix" sx={{ gap: 0.75, px: 1.5, minHeight: 44, textTransform: 'none' }}>
          <AppIcon icon={Grid3x3} />{t.matrix}
        </ToggleButton>
      </ToggleButtonGroup>
      <ToggleButtonGroup
        exclusive
        size="small"
        fullWidth={compact}
        value={window}
        aria-label={t.window}
        onChange={(_, next: WarmerMapWindow | null) => { if (next) onWindow(next); }}
      >
        {WINDOWS.map((w) => (
          <ToggleButton key={w} value={w} aria-label={t.windowAria[w]} sx={{ px: 1.5, minHeight: 44, textTransform: 'none', whiteSpace: 'nowrap' }}>
            {t.windows[w]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Autocomplete<NumberOption>
        options={options}
        value={value}
        inputValue={text}
        onInputChange={(_, value) => setText(value)}
        onChange={(_, option) => onSelect(option?.id ?? null)}
        getOptionLabel={(o) => o.sessionName}
        getOptionKey={(o) => o.id}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        filterOptions={(all, { inputValue }) => {
          const query = inputValue.trim().toLocaleLowerCase('pt-BR');
          const digits = query.replace(/\D/g, '');
          return all.filter((o) =>
            `${o.sessionName} ${o.tenantName}`.toLocaleLowerCase('pt-BR').includes(query) || (digits.length >= 3 && o.phone.includes(digits)));
        }}
        loading={search.loading}
        loadingText={t.searchLoading}
        noOptionsText={t.searchNone}
        renderOption={({ key, ...props }, o) => (
          <Box component="li" key={key} {...props}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}><SessionName name={o.sessionName} /></Typography>
              <Typography variant="caption" component="p" color="text.secondary" noWrap>
                <SessionName name={o.tenantName} />{!phoneBlurred && ` · ${formatInternationalPhone(o.phone)}`}
              </Typography>
            </Box>
          </Box>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder={t.searchPlaceholder}
            slotProps={{
              htmlInput: { ...params.inputProps, 'aria-label': t.search },
              input: {
                ...params.InputProps,
                startAdornment: <Box sx={{ display: 'flex', pl: 0.5, color: 'text.secondary' }}><AppIcon icon={Search} size="sm" /></Box>,
              },
            }}
            sx={{
              '& .MuiInputBase-root': { minHeight: 44 },
              '& input': { filter: blurred && selected ? 'blur(5px)' : undefined },
            }}
          />
        )}
        sx={{ flex: { xs: '1 1 100%', sm: '1 1 220px' }, maxWidth: { sm: 360 } }}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ml: 'auto' }}>
        {updatedAt && <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{t.updatedAt(updatedAt)}</Typography>}
        <Tooltip title={t.refresh}>
          <IconButton aria-label={t.refresh} onClick={onRefresh} sx={{ width: 44, height: 44 }}>
            <AppIcon icon={RefreshCw} size="md" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
