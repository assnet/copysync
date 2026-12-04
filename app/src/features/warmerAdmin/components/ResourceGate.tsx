import type { ReactNode } from 'react';
import { Alert, Button, Skeleton } from '@mui/material';
import { ServiceUpdatingState } from '@/components';
import type { WarmerResource } from '../hooks/useWarmerResource';
import { warmerAdminStrings } from '../strings';

/** Carregando, fora do ar ou erro da 1ª leitura; com dado, desenha a seção. */
export function ResourceGate<T>({ resource, children }: { resource: WarmerResource<T>; children: (data: T) => ReactNode }) {
  if (resource.data !== null) return <>{children(resource.data)}</>;
  if (resource.unavailable) return <ServiceUpdatingState onRetry={resource.reload} compact />;
  if (resource.error) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void resource.reload()}>{warmerAdminStrings.common.retry}</Button>}>
        {warmerAdminStrings.common.loadFailed}
      </Alert>
    );
  }
  return <Skeleton variant="rounded" height={160} role="status" aria-label={warmerAdminStrings.common.loading} />;
}
