import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, useLocation } from 'react-router-dom';

const svc = vi.hoisted(() => ({ getAccess: vi.fn() }));
const tenant = vi.hoisted(() => ({ products: ['WARMER'] as string[] }));
const auth = vi.hoisted(() => ({ isSuperAdmin: false }));
vi.mock('@/services/warmer.service', () => ({ warmerService: svc }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, user: { id: 'u1', isSuperAdmin: auth.isSuperAdmin } }),
}));
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ activeTenantId: 't1', tenantsLoaded: true, tenants: [{ id: 't1', role: 'ADMIN', products: tenant.products }] }),
}));
vi.mock('@/app/AppLayout', () => ({ AppLayout: () => <Outlet /> }));
vi.mock('@/features/settings/components/SettingsLayout', () => ({ SettingsLayout: () => <Outlet /> }));
vi.mock('@/pages/SessionsPage', () => ({ default: () => <p>tela sessões</p> }));
vi.mock('@/pages/settings/SubscriptionPage', () => ({ SubscriptionPage: () => <p>tela assinatura</p> }));
vi.mock('@/features/warmer/pages/WarmerNumbersPage', () => ({ WarmerNumbersPage: () => <p>tela números</p> }));
vi.mock('@/features/warmer/pages/WarmerPlansPage', () => ({ WarmerPlansPage: () => <p>tela planos</p> }));
vi.mock('@/pages/admin/AdminWarmerPage', () => ({ AdminWarmerPage: () => <p>tela admin</p> }));

import { resetWarmerAccessCache } from '@/features/warmer/hooks/useWarmerAccess';
import { AppRoutes } from './AppRoutes';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /><Where /></MemoryRouter>);

beforeEach(() => {
  resetWarmerAccessCache();
  tenant.products = ['WARMER'];
  auth.isSuperAdmin = false;
  svc.getAccess.mockResolvedValue({ visible: true });
});

describe('conta só com o Aquecedor', () => {
  it.each(['/', '/rota-que-nao-existe'])('%s começa em /warmer', async (path) => {
    open(path);
    expect(await screen.findByText('tela números')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/warmer');
  });

  it('fora da audiência o início para na assinatura, sem laço', async () => {
    svc.getAccess.mockResolvedValue({ visible: false });
    open('/');
    expect(await screen.findByText('tela assinatura')).toBeInTheDocument();
  });

  it.each(['/settings/sessions', '/sessions'])('abre Sessões por %s', async (path) => {
    open(path);
    expect(await screen.findByText('tela sessões')).toBeInTheDocument();
  });
});

describe('rotas do Aquecedor', () => {
  it('sem o produto: /warmer leva à vitrine, que abre', async () => {
    tenant.products = ['AFFILIATES', 'CHAT'];
    open('/warmer');
    expect(await screen.findByText('tela planos')).toBeInTheDocument();
  });

  it('admin: a raiz abre o mapa', async () => {
    auth.isSuperAdmin = true;
    open('/admin/warmer');
    expect(await screen.findByText('tela admin')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/warmer/map');
  });

  it('admin: usuário comum não entra', async () => {
    open('/admin/warmer/numbers');
    expect(await screen.findByTestId('where')).not.toHaveTextContent('/admin');
    expect(screen.queryByText('tela admin')).toBeNull();
  });
});
