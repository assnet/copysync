import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Card, Skeleton, Stack, useMediaQuery, useTheme } from '@mui/material';
import { Waypoints } from 'lucide-react';
import { AppIcon, EmptyState, ServiceUpdatingState } from '@/components';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { usePolledRead } from '../../hooks/usePolledRead';
import { buildMapModel } from '../../map/mapModel';
import { formatServerTime } from '../../numberFormat';
import { WARMER_RELEASE_PATH } from '../../paths';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';
import type { WarmerMapWindow } from '../../types';
import { ExchangeList, LIST_ITEM_PREFIX } from './ExchangeList';
import { ExchangeMatrix } from './ExchangeMatrix';
import { ExchangeWheel, type ActivePair } from './ExchangeWheel';
import { MapHighlights } from './MapHighlights';
import { MapLegend } from './MapLegend';
import { MapNodeCard } from './MapNodeCard';
import { MapSummary } from './MapSummary';
import { MapToolbar, type MapView } from './MapToolbar';

interface MapState {
  window: WarmerMapWindow;
  view: MapView;
  selectedId: string | null;
  /** O número escolhido não cabia no desenho: a leitura vem recortada nele. */
  focused: boolean;
}

const INITIAL: MapState = { window: '7d', view: 'wheel', selectedId: null, focused: false };

function parseState(raw: unknown): MapState {
  const v = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<MapState>;
  const selectedId = typeof v.selectedId === 'string' ? v.selectedId : null;
  return {
    window: v.window === '24h' || v.window === '30d' ? v.window : '7d',
    view: v.view === 'matrix' ? 'matrix' : 'wheel',
    selectedId,
    focused: v.focused === true && selectedId !== null,
  };
}

/** Mapa de trocas: frase-resumo, desenho (roda, matriz ou lista no celular) e, ao lado, o que olhar primeiro. */
export default function MapTab() {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const [state, setState] = usePersistedState<MapState>('warmerAdmin.map', INITIAL, { scope: 'tab', version: 1, deserialize: parseState });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [activePair, setActivePair] = useState<ActivePair | null>(null);
  const focus = state.focused ? state.selectedId : null;
  const { data, stale, loading, failed, unavailable, reload } = usePolledRead(
    `${state.window}|${focus ?? ''}`,
    () => adminWarmerService.getMap(state.window, focus),
  );
  const model = useMemo(() => (data ? buildMapModel(data) : null), [data]);

  const select = useCallback((id: string | null) => {
    setHoverId(null);
    setActivePair(null);
    setState((prev) => {
      if (id === null) return { ...prev, selectedId: null, focused: false };
      // Fora do desenho, a leitura passa a ser dele; dentro de um recorte, escolher um parceiro recentra o recorte.
      return { ...prev, selectedId: id, focused: prev.focused || !(model?.byId.has(id) ?? true) };
    });
  }, [model, setState]);

  if (!data || !model) {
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
        <Skeleton variant="rounded" height={44} />
        <Skeleton variant="rounded" height={96} />
        <Skeleton variant="rounded" height={520} />
      </Stack>
    );
  }

  const selected = state.selectedId === null ? null : (model.byId.get(state.selectedId) ?? null);
  const active = (hoverId !== null ? model.byId.get(hoverId) : undefined) ?? selected;
  const list = compact && state.view === 'wheel';

  const openInList = (id: string) => {
    select(id);
    requestAnimationFrame(() => document.getElementById(`${LIST_ITEM_PREFIX}${id}`)?.scrollIntoView({ block: 'start' }));
  };
  const highlights = (
    <MapHighlights
      model={model}
      activePair={activePair}
      onPair={setActivePair}
      onOpen={list ? openInList : undefined}
      hint={list ? M.highlights.hintList : state.view === 'matrix' ? M.highlights.hintMatrix : M.highlights.hint}
    />
  );

  const toolbar = (
    <MapToolbar
      window={state.window}
      onWindow={(window) => setState((prev) => ({ ...prev, window }))}
      view={state.view}
      onView={(view) => { setHoverId(null); setActivePair(null); setState((prev) => ({ ...prev, view })); }}
      compact={compact}
      nodes={model.nodes}
      searchServer={!model.complete}
      selected={selected}
      // No celular o cartão dele fica abaixo da dobra: sem rolar até lá, a escolha pareceria não ter feito nada.
      onSelect={(id) => (list && id !== null ? openInList(id) : select(id))}
      updatedAt={formatServerTime(data.to)}
      onRefresh={() => void reload()}
    />
  );

  if (model.nodes.length === 0 && data.focus === null) {
    return (
      <EmptyState
        icon={<AppIcon icon={Waypoints} size="lg" />}
        title={M.empty.title}
        description={M.empty.text}
        action={<Button variant="contained" component={Link} to={WARMER_RELEASE_PATH}>{M.empty.action}</Button>}
      />
    );
  }

  return (
    <Stack spacing={2}>
      {toolbar}
      {failed && <Alert severity="warning">{M.stale}</Alert>}
      <MapSummary map={data} model={model} />
      {data.focus !== null ? (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => select(null)}>{M.showAll}</Button>}>{M.remoteFocus}</Alert>
      ) : data.hiddenNodes > 0 && <Alert severity="info">{M.hidden(model.nodes.length, data.hiddenNodes)}</Alert>}

      <Box
        aria-busy={stale}
        sx={{
          display: 'grid',
          gap: 2,
          alignItems: 'start',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 320px' },
          opacity: stale ? 0.6 : 1,
          transition: 'opacity 160ms ease',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}
      >
        {list ? (
          <>
            {highlights}
            <ExchangeList model={model} selectedId={selected?.id ?? null} onSelect={select} />
          </>
        ) : (
          <Card sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}>
            {state.view === 'wheel' ? (
              <ExchangeWheel
                model={model}
                activeId={active?.id ?? null}
                selectedId={selected?.id ?? null}
                activePair={activePair}
                onHover={setHoverId}
                onSelect={select}
              />
            ) : <ExchangeMatrix model={model} selectedId={selected?.id ?? null} activePair={activePair} onSelect={select} />}
            <MapLegend model={model} view={state.view} />
          </Card>
        )}
        {!list && (active && !activePair
          ? <MapNodeCard model={model} node={active} pinned={active.id === selected?.id} onClose={() => select(null)} />
          : highlights)}
      </Box>
    </Stack>
  );
}
