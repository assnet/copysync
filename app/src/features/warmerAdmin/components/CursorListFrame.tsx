import type { ReactNode } from 'react';
import { Alert, Button, CircularProgress, Skeleton, Stack, Typography } from '@mui/material';
import { EmptyState, ServiceUpdatingState } from '@/components';
import { CursorResetNotice } from '@/features/infraCosts/components/CursorResetNotice';
import type { CursorList } from '../hooks/useCursorList';
import { warmerAdminStrings } from '../strings';
import { warmerSharedStrings as s } from '../strings/shared';

interface Props<T> {
  list: CursorList<T>;
  empty: { title: string; description?: string; icon?: ReactNode; action?: ReactNode };
  children: ReactNode;
}

/** Carregando, fora do ar, erro, vazio e "carregar mais" das listas por cursor; a tabela vem em `children`. */
export function CursorListFrame<T>({ list, empty, children }: Props<T>) {
  if (list.items.length === 0) {
    if (list.unavailable) return <ServiceUpdatingState onRetry={list.reload} compact />;
    if (list.loading) {
      return (
        <Stack gap={1} role="status" aria-label={warmerAdminStrings.common.loading}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={52} />)}
        </Stack>
      );
    }
    if (list.error) {
      return (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void list.reload()}>{warmerAdminStrings.common.retry}</Button>}>
          {list.error}
        </Alert>
      );
    }
    return <EmptyState {...empty} sx={{ py: 6 }} />;
  }
  return (
    <Stack gap={1.5} sx={{ minWidth: 0 }} aria-busy={list.loading}>
      {list.restarted && <CursorResetNotice message={s.cursorRestarted} />}
      {list.error && <Alert severity="warning">{list.error}</Alert>}
      {children}
      {list.moreError && <Alert severity="error">{s.loadMoreFailed}</Alert>}
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2} flexWrap="wrap">
        <Typography variant="caption" color="text.secondary" role="status">{s.shown(list.items.length)}</Typography>
        {list.hasMore && (
          <Button
            variant="outlined"
            onClick={list.loadMore}
            disabled={list.loadingMore || list.loading}
            startIcon={list.loadingMore ? <CircularProgress size={16} color="inherit" /> : undefined}
            sx={{ minHeight: 44 }}
          >
            {list.loadingMore ? s.loadingMore : s.loadMore}
          </Button>
        )}
      </Stack>
    </Stack>
  );
}
