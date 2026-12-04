import { lazy, Suspense, type ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Box, Skeleton, Tab, Tabs, useMediaQuery, useTheme } from '@mui/material';
import { PageHeader } from '@/components';
import { useSelectedTabInView } from '@/hooks/useSelectedTabInView';
import { activeWarmerAdminTab, WARMER_ADMIN_TABS, type WarmerAdminTabId } from '@/features/warmerAdmin/paths';
import { warmerAdminStrings as S } from '@/features/warmerAdmin/strings';

/** Cada aba em chunk próprio. */
const TAB_CONTENT: Record<WarmerAdminTabId, ComponentType> = {
  map: lazy(() => import('@/features/warmerAdmin/components/map/MapTab')),
  overview: lazy(() => import('@/features/warmerAdmin/components/OverviewTab')),
  numbers: lazy(() => import('@/features/warmerAdmin/components/NumbersTab')),
  exchanges: lazy(() => import('@/features/warmerAdmin/components/ExchangesTab')),
  settings: lazy(() => import('@/features/warmerAdmin/components/SettingsTab')),
  content: lazy(() => import('@/features/warmerAdmin/components/ContentTab')),
};

/** Aquecedor (super admin): cabeçalho e abas por sub-rota; cada aba lê os próprios dados. */
export function AdminWarmerPage() {
  const activeTab = activeWarmerAdminTab(useLocation().pathname);
  const tabsRef = useSelectedTabInView(activeTab);
  const theme = useTheme();
  const compactTabs = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const Content = TAB_CONTENT[activeTab];

  return (
    // Espaço no fim: o botão flutuante de suporte não cobre as ações da última linha.
    <Box sx={{ minWidth: 0, pb: 10 }}>
      <PageHeader title={S.pageTitle} subtitle={S.pageSubtitle} sx={{ mb: 2 }} />
      <Tabs
        ref={tabsRef}
        value={activeTab}
        aria-label={S.tabs.aria}
        variant="scrollable"
        scrollButtons={compactTabs ? true : 'auto'}
        allowScrollButtonsMobile
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {WARMER_ADMIN_TABS.map((tab) => (
          <Tab key={tab.id} label={S.tabs[tab.id]} value={tab.id} component={Link} to={tab.path} />
        ))}
      </Tabs>
      <Suspense fallback={<Skeleton variant="rounded" height={320} role="status" aria-label={S.common.loading} />}>
        <Content />
      </Suspense>
    </Box>
  );
}
