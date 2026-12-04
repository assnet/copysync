import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { ShieldCheck } from 'lucide-react';
import { AppIcon, SectionCard } from '@/components';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { useCursorList } from '../hooks/useCursorList';
import { warmerNumbersStrings } from '../strings/numbers';
import type { WarmerRestriction } from '../types';
import { CursorListFrame } from './CursorListFrame';
import { RestrictionItem } from './RestrictionItem';

const s = warmerNumbersStrings.restrictions;
type View = 'open' | 'resolved';

interface Props {
  /** Muda depois de uma ação em número: a restrição pode ter sido resolvida. */
  version: number;
  onOpenNumber: (numberId: string) => void;
}

export function RestrictionsSection({ version, onOpenNumber }: Props) {
  const [view, setView] = usePersistedState<View>('warmerAdmin.restrictions.view', 'open');
  const list = useCursorList<WarmerRestriction>(`${view}:${version}`, (cursor) =>
    adminWarmerService.listRestrictions({ open: view === 'open' }, cursor));

  return (
    <SectionCard
      title={s.title}
      subtitle={s.subtitle}
      headerSx={{ flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' } }}
      action={(
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          value={view}
          onChange={(_, next: View | null) => next && setView(next)}
          aria-label={s.filter}
        >
          <ToggleButton value="open" sx={{ px: 2 }}>{s.open}</ToggleButton>
          <ToggleButton value="resolved" sx={{ px: 2 }}>{s.resolved}</ToggleButton>
        </ToggleButtonGroup>
      )}
    >
      <CursorListFrame
        list={list}
        empty={view === 'open'
          ? { title: s.emptyOpen, description: s.emptyOpenDescription, icon: <AppIcon icon={ShieldCheck} size="lg" /> }
          : { title: s.emptyResolved }}
      >
        <Box
          component="ul"
          aria-label={s.title}
          sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}
        >
          {list.items.map((r) => <RestrictionItem key={r.id} restriction={r} onOpenNumber={() => onOpenNumber(r.numberId)} />)}
        </Box>
      </CursorListFrame>
    </SectionCard>
  );
}
