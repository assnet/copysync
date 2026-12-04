import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { PrivacyProvider } from '@/features/privacy';

const svc = vi.hoisted(() => ({
  getOverview: vi.fn(), listAccounts: vi.fn(), getSettings: vi.fn(), listContacts: vi.fn(), getSummary: vi.fn(), listTenants: vi.fn(),
  getContact: vi.fn(), exportContacts: vi.fn(),
}));
vi.mock('@/services/saverAdmin.service', () => ({ saverAdminService: svc }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenants: [], activeTenantId: null, loadTenants: vi.fn() }) }));
vi.mock('@mui/x-charts/BarChart', () => ({ BarChart: () => <div data-testid="bar-chart" /> }));

import { AdminSaverPage } from './AdminSaverPage';
import { SAVER_ADMIN_PATH, SAVER_ADMIN_TABS } from '@/features/saverAdmin/paths';
import { saverAdminStrings } from '@/features/saverAdmin/strings';
import { saverAreaStrings as S } from '@/features/saverAdmin/strings/area';
import { saverAccountsStrings } from '@/features/saverAdmin/strings/accounts';
import { saverOverviewStrings } from '@/features/saverAdmin/strings/overview';
import { saverSettingsStrings } from '@/features/saverAdmin/strings/settings';
import { account, overview, settingsView } from '@/features/saverAdmin/testFixtures';

/** As mesmas rotas de `AppRoutes`. */
const area = (path: string) => renderWithTheme(
  <PrivacyProvider>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={SAVER_ADMIN_PATH} element={<Navigate to={SAVER_ADMIN_TABS[0]!.path} replace />} />
        {SAVER_ADMIN_TABS.map(({ id, path: tabPath }) => <Route key={id} path={tabPath} element={<AdminSaverPage />} />)}
      </Routes>
    </MemoryRouter>
  </PrivacyProvider>,
);
const selected = () => screen.getByRole('tab', { selected: true });

beforeEach(() => {
  window.sessionStorage.clear();
  vi.clearAllMocks();
  svc.getOverview.mockResolvedValue(overview());
  svc.listAccounts.mockResolvedValue({ items: [account()], nextCursor: null });
  svc.getSettings.mockResolvedValue(settingsView());
  svc.listContacts.mockResolvedValue({ items: [], nextCursor: null });
  svc.getSummary.mockResolvedValue({ total: 0, filtered: 0, withPhone: 0, lidOnly: 0, topDdi: [], topDdd: [], ddiBase: 0, dddBase: 0 });
  svc.listTenants.mockResolvedValue({ items: [], nextCursor: null });
});

describe('AdminSaverPage', () => {
  it('o endereço antigo abre a visão geral, e a base de contatos fica a um clique, na aba', async () => {
    const user = userEvent.setup();
    area(SAVER_ADMIN_PATH);
    expect(await screen.findByText(saverOverviewStrings.engine.running.title)).toBeInTheDocument();
    expect(selected()).toHaveTextContent(S.tabs.overview);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([S.tabs.overview, S.tabs.accounts, S.tabs.contacts, S.tabs.settings]);
    await user.click(screen.getByRole('tab', { name: S.tabs.contacts }));
    expect(await screen.findByRole('button', { name: saverAdminStrings.export.button })).toBeInTheDocument();
    expect(await screen.findByText(saverAdminStrings.empty.title)).toBeInTheDocument();
    expect(selected()).toHaveTextContent(S.tabs.contacts);
    expect(svc.listContacts).toHaveBeenCalled();
  });

  it('cada sub-rota abre a própria aba e só lê os dados dela', async () => {
    const first = area(`${SAVER_ADMIN_PATH}/accounts`);
    expect(await screen.findByRole('table', { name: saverAccountsStrings.table.aria })).toBeInTheDocument();
    expect(svc.getOverview).not.toHaveBeenCalled();
    first.unmount();
    area(`${SAVER_ADMIN_PATH}/settings`);
    expect(await screen.findByRole('checkbox', { name: saverSettingsStrings.fields.extractionPaused.label })).toBeInTheDocument();
    expect(selected()).toHaveTextContent(S.tabs.settings);
    expect(svc.listContacts).not.toHaveBeenCalled();
  });
});
