import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import type { SessionItem } from '@/types/api.types';
import { SessionCard } from './SessionCard';
import { SessionConnectedPanel } from './SessionConnectedPanel';
import { sessionStrings } from '../strings';

const session = (ingestionMode?: SessionItem['ingestionMode']): SessionItem => ({
  id: 's1', tenantId: 't1', name: 'Chip novo', engine: 'baileys', phone: null, externalRef: null, status: 'CONNECTED',
  lastConnectedAt: null, lastDisconnectedAt: null, lastSeenAt: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
  ...(ingestionMode ? { ingestionMode } : {}),
});
const card = (s: SessionItem, mode: 'light' | 'dark' = 'light') =>
  renderWithTheme(<SessionCard session={s} onRequestQr={vi.fn()} onStatusChange={vi.fn()} onDeleted={vi.fn()} />, mode);

describe('sessão só de aquecimento', () => {
  it.each(['light', 'dark'] as const)('cartão mostra o chip com explicação no Tooltip (%s)', async (mode) => {
    card(session('WARMER'), mode);
    await userEvent.hover(screen.getByText(sessionStrings.card.warmerOnlyChip));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(sessionStrings.card.warmerOnlyTooltip);
  });

  it('sessão completa ou de API antiga fica sem o chip', () => {
    card(session('FULL'));
    card(session());
    expect(screen.queryByText(sessionStrings.card.warmerOnlyChip)).toBeNull();
  });

  it('ao conectar não manda para o Monitoramento, onde ela não aparece', () => {
    renderWithTheme(<MemoryRouter><SessionConnectedPanel session={session('WARMER')} onDone={vi.fn()} /></MemoryRouter>);
    expect(screen.getByText(sessionStrings.done.warmerOnlyBody)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: sessionStrings.done.nextMonitoring })).toBeNull();
  });
});
