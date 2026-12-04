import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '@/test/renderWithTheme';

const svc = vi.hoisted(() => ({ getOverview: vi.fn() }));
vi.mock('@/services/saverAdmin.service', () => ({ saverAdminService: svc }));
vi.mock('@mui/x-charts/BarChart', () => ({ BarChart: () => <div data-testid="bar-chart" /> }));

import OverviewTab from './OverviewTab';
import type { SaverAdminOverview } from '../adminTypes';
import { saverOverviewStrings as O } from '../strings/overview';
import { overview } from '../testFixtures';

const open = (data: SaverAdminOverview, mode: 'light' | 'dark' = 'light') => {
  svc.getOverview.mockResolvedValue(data);
  return renderWithTheme(<MemoryRouter><OverviewTab /></MemoryRouter>, mode);
};

describe('OverviewTab do Saver', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['light', 'dark'] as const)('mostra o motor funcionando, os indicadores, os planos e as pausas (%s)', async (mode) => {
    open(overview(), mode);
    expect(await screen.findByText(O.engine.running.title)).toBeInTheDocument();
    const kpis = within(screen.getByRole('group', { name: O.kpis.aria }));
    expect(kpis.getByText('2.145')).toBeInTheDocument();
    expect(kpis.getByText('2 prontas')).toBeInTheDocument();
    expect(kpis.getByRole('link', { name: O.kpis.contacts.open })).toHaveAttribute('href', '/admin/saver/contacts');
    const plans = within(screen.getByRole('table', { name: O.plans.aria }));
    expect(plans.getByRole('row', { name: /LITE 1 1/ })).toBeInTheDocument();
    expect(screen.getByText('Suporte: 1 ativa')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: O.pauses.aria })).getByText(O.pauses.reasons.ENGINE_RATE_LIMITED!)).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: O.exports.aria })).getByRole('row', { name: '04/12 2 1' })).toBeInTheDocument();
  });

  it('pausa geral vira faixa de aviso com atalho para as configurações', async () => {
    open(overview({ engine: { workerEnabled: true, extractionPaused: true, queueRunning: false } }));
    expect(await screen.findByText(O.engine.paused.title)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: O.engine.openSettings })).toHaveAttribute('href', '/admin/saver/settings');
  });

  it('tarefas desligadas no ambiente ganham da pausa, e não há atalho que resolva', async () => {
    open(overview({ engine: { workerEnabled: false, extractionPaused: true, queueRunning: false } }));
    expect(await screen.findByText(O.engine.jobsDisabled.title)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: O.engine.openSettings })).not.toBeInTheDocument();
  });

  it('o gráfico de 14 dias tem a alternativa em tabela com os mesmos números', async () => {
    const user = userEvent.setup();
    open(overview());
    await user.click(await screen.findByRole('button', { name: O.trend.showTable }));
    const table = within(screen.getByRole('table', { name: O.trend.tableAria }));
    expect(table.getByRole('row', { name: '03/12 4 0 1 0 5' })).toBeInTheDocument();
    expect(table.getByRole('row', { name: `04/12 (${O.trend.today}) 2 0 0 1 3` })).toBeInTheDocument();
  });

  it('falha na primeira leitura oferece tentar de novo', async () => {
    svc.getOverview.mockRejectedValueOnce({ status: 503, code: 'SAVER_OVERVIEW_UNAVAILABLE' }).mockResolvedValue(overview());
    const user = userEvent.setup();
    renderWithTheme(<MemoryRouter><OverviewTab /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(O.engine.running.title)).toBeInTheDocument();
  });
});
