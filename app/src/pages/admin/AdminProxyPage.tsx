import { Alert, Box, Button, CircularProgress } from '@mui/material';
import { PageHeader, ServiceUpdatingState } from '@/components';
import { proxyAdminStrings as t } from '@/features/proxyAdmin/strings';
import { useProxySettings } from '@/features/proxyAdmin/useProxySettings';
import ProxySettingsForm from '@/features/proxyAdmin/components/ProxySettingsForm';

export const PROXY_PATH = '/admin/proxy';

/** Configuração do proxy de leitura dos marketplaces (super admin). */
export function AdminProxyPage() {
  const proxy = useProxySettings();

  return (
    <Box>
      <PageHeader title={t.pageTitle} subtitle={t.pageSubtitle} sx={{ mb: 2 }} />

      {proxy.loadUnavailable && !proxy.view ? (
        <ServiceUpdatingState onRetry={proxy.reload} />
      ) : proxy.loading && !proxy.view ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress aria-label={t.loading} />
        </Box>
      ) : proxy.loadError || !proxy.view ? (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={() => void proxy.reload()}>{t.retry}</Button>}
        >
          {proxy.loadError ?? t.errors.loadFailed}
        </Alert>
      ) : (
        <ProxySettingsForm view={proxy.view} proxy={proxy} />
      )}
    </Box>
  );
}
