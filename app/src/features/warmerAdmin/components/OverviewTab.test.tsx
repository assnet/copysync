import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '@/test/renderWithTheme';
import { adminWarmerService } from '@/services/adminWarmer.service';
import type { WarmerAdminOverview, WarmerDailyCounters } from '../types';
import OverviewTab from './OverviewTab';

vi.mock('@mui/x-charts/LineChart', () => ({ LineChart: () => <div data-testid="line-chart" /> }));

const zero: WarmerDailyCounters = { sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0 };

function overview(patch: Partial<WarmerAdminOverview> = {}): WarmerAdminOverview {
  return {
    engine: { enabled: true, jobsEnabled: true, withinActiveHours: true },
    numbers: { active: 8, paused: 1, connected: 7, breakersOpen: 1, restrictionsOpen: 1 },
    today: { dialogues: { running: 2, done: 31, aborted: 1 }, messages: { ...zero, sent: 200, delivered: 190, received: 188, failed: 3 }, deliveryPercent: 95 },
    coverage: { percent: 82.1, talkedPairs: 23, possiblePairs: 28 },
    trend: [{ day: '2026-12-02', ...zero, sent: 120, delivered: 110 }, { day: '2026-12-03', ...zero, sent: 200, delivered: 190, failed: 3 }],
    ...patch,
  };
}

const open = (data: WarmerAdminOverview, mode: 'light' | 'dark' = 'light') => {
  vi.spyOn(adminWarmerService, 'getOverview').mockResolvedValue(data);
  return renderWithTheme(<MemoryRouter><OverviewTab /></MemoryRouter>, mode);
};

describe('OverviewTab', () => {
  beforeEach(() => sessionStorage.clear());

  it.each(['light', 'dark'] as const)('mostra o estado do motor e os indicadores (%s)', async (mode) => {
    open(overview(), mode);
    expect(await screen.findByText('O motor está funcionando')).toBeInTheDocument();
    const kpis = screen.getByRole('group', { name: 'Indicadores de hoje' });
    expect(within(kpis).getByText('7 conectados, 1 pausado')).toBeInTheDocument();
    expect(within(kpis).getByText('1 possível restrição, 1 em descanso')).toBeInTheDocument();
    expect(within(kpis).getByText('23 de 28 pares em 30 dias')).toBeInTheDocument();
  });

  it('motor desligado leva às configurações', async () => {
    open(overview({ engine: { enabled: false, jobsEnabled: true, withinActiveHours: true } }));
    expect(await screen.findByText('O motor está desligado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir configurações' })).toHaveAttribute('href', '/admin/warmer/settings');
  });

  it('sem envio não inventa 0 % de entrega', async () => {
    open(overview({ today: { dialogues: { running: 0, done: 0, aborted: 0 }, messages: zero, deliveryPercent: null } }));
    expect(await screen.findByText('Sem envios')).toBeInTheDocument();
  });

  it('a tabela traz os mesmos números do gráfico', async () => {
    open(overview());
    await userEvent.click(await screen.findByRole('button', { name: 'Ver em tabela' }));
    const row = screen.getByRole('row', { name: /03\/12/ });
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['200', '190', '3']);
  });

  it('erro na primeira leitura oferece nova tentativa', async () => {
    const read = vi.spyOn(adminWarmerService, 'getOverview').mockRejectedValueOnce(new Error('500')).mockResolvedValue(overview());
    renderWithTheme(<MemoryRouter><OverviewTab /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('O motor está funcionando')).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(2);
  });
});
