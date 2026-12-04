import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';

const svc = vi.hoisted(() => ({ getAccess: vi.fn() }));
vi.mock('@/services/warmer.service', () => ({ warmerService: svc }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ activeTenantId: 't1' }) }));

import { WarmerRoute } from './WarmerRoute';
import { resetWarmerAccessCache } from '../hooks/useWarmerAccess';

function renderAt(mode: 'light' | 'dark' = 'light') {
  return renderWithTheme(
    <MemoryRouter initialEntries={['/warmer']}>
      <Routes>
        <Route element={<WarmerRoute />}>
          <Route path="/warmer" element={<p>warmer</p>} />
        </Route>
        <Route path="/settings/subscription" element={<p>assinatura</p>} />
      </Routes>
    </MemoryRouter>,
    mode,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmerAccessCache();
});

describe('WarmerRoute (audiência)', () => {
  it.each(['light', 'dark'] as const)('visível abre a tela (%s)', async (mode) => {
    svc.getAccess.mockResolvedValue({ visible: true });
    renderAt(mode);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(await screen.findByText('warmer')).toBeInTheDocument();
  });

  it('fora da audiência vai para a assinatura (sem laço no início)', async () => {
    svc.getAccess.mockResolvedValue({ visible: false });
    renderAt();
    expect(await screen.findByText('assinatura')).toBeInTheDocument();
  });

  it('erro na consulta fecha e sai do cache', async () => {
    svc.getAccess.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ visible: true });
    const first = renderAt();
    expect(await screen.findByText('assinatura')).toBeInTheDocument();
    first.unmount();
    renderAt();
    expect(await screen.findByText('warmer')).toBeInTheDocument();
    expect(svc.getAccess).toHaveBeenCalledTimes(2);
  });
});
