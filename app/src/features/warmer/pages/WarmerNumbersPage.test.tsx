import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { serviceUpdatingStrings } from '@/components';
import { PrivacyProvider } from '@/features/privacy';
import { sessionStrings } from '@/features/sessions/strings';
import { renderWithTheme } from '@/test/renderWithTheme';
import type { WarmerNumber, WarmerOverview, WarmerPlan, WarmerSessionItem } from '../types';

const svc = vi.hoisted(() => ({
  getOverview: vi.fn(), acceptTerm: vi.fn(), enable: vi.fn(), setActive: vi.fn(), remove: vi.fn(),
  resumeAfterRestriction: vi.fn(), createDedicatedSession: vi.fn(),
}));
const sessions = vi.hoisted(() => ({
  connect: vi.fn(), reconnect: vi.fn(), delete: vi.fn(), getStatus: vi.fn(), getQr: vi.fn(), getById: vi.fn(),
}));
vi.mock('@/services/warmer.service', () => ({ warmerService: svc }));
vi.mock('@/services/session.service', () => ({ sessionService: sessions }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ activeTenantId: 't1' }) }));

import { WARMER_POLL_MS } from '../hooks/useWarmerOverview';
import { warmerStrings as s } from '../strings';
import { WarmerNumbersPage } from './WarmerNumbersPage';

const warming: WarmerNumber = { id: 'n1', state: 'WARMING', pauseReason: null, day: 4, phase: 2 };
const item = (over: Partial<WarmerSessionItem> = {}): WarmerSessionItem => ({
  sessionId: 's1', name: 'Vendas', phone: '5511999990000', sessionStatus: 'CONNECTED', dedicated: false, number: null, unavailableReason: null, ...over,
});
const plan: WarmerPlan = {
  phases: [{ phase: 1, fromDay: 1, untilDay: 3 }, { phase: 2, fromDay: 4, untilDay: 7 }, { phase: 3, fromDay: 8, untilDay: 14 }, { phase: 4, fromDay: 15, untilDay: null }],
};
const overview = (rows: WarmerSessionItem[], over: Partial<WarmerOverview> = {}): WarmerOverview => ({
  slots: { used: 2, limit: 5 }, term: { version: s.term.version, accepted: true }, canManage: true, plan, sessions: rows, ...over,
});
const apiError = (code: string, meta?: Record<string, unknown>) => Object.assign(new Error(code), { code, meta });

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
const page = (mode: 'light' | 'dark' = 'light') => renderWithTheme(
  <PrivacyProvider>
    <MemoryRouter initialEntries={['/warmer']}>
      <Routes><Route path="*" element={<><WarmerNumbersPage /><Where /></>} /></Routes>
    </MemoryRouter>
  </PrivacyProvider>,
  mode,
);
const toggle = (name = 'Vendas') => screen.findByRole('switch', { name: s.row.toggle(name) }).catch(() => screen.findByRole('checkbox', { name: s.row.toggle(name) }));

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  svc.getOverview.mockResolvedValue(overview([item()]));
});

describe('lista', () => {
  it.each(['light', 'dark'] as const)('vagas, telefone, estado, dia e fase (%s)', async (mode) => {
    svc.getOverview.mockResolvedValue(overview([item({ number: warming }), item({ sessionId: 's2', name: 'Novo', phone: null, dedicated: true, sessionStatus: 'PENDING', unavailableReason: 'NOT_CONNECTED' })]));
    page(mode);
    expect(screen.getByRole('status', { name: s.page.loading })).toBeInTheDocument();
    expect(await screen.findByText(s.slots.used(2, 5))).toBeInTheDocument();
    expect(screen.getByText('+55 (11) 99999-0000')).toBeInTheDocument();
    expect(screen.getByText(s.status.WARMING.label)).toBeInTheDocument();
    // Mostrador da evolução: dia até a manutenção, fase e o que vem a seguir
    expect(screen.getByRole('progressbar', { name: s.journey.label })).toHaveAttribute('aria-valuetext', 'Dia 4 de 14 até a manutenção. Fase 2 de 4.');
    expect(screen.getByText('A fase 3 começa em 4 dias.')).toBeInTheDocument();
    expect(screen.getByTestId('account-summary')).toHaveTextContent(s.summary.warming(1));
    expect(screen.getByRole('img', { name: `${s.slots.title}: ${s.slots.used(2, 5)}` }).querySelectorAll('[data-slot]')).toHaveLength(5);
    expect(await toggle()).toBeChecked();
    // Motivo escrito na tela, não só no Tooltip
    expect(await toggle('Novo')).toBeDisabled();
    expect(screen.getByText(s.status.NOT_CONNECTED.hint)).toBeInTheDocument();
    expect(screen.getByText(s.row.dedicated)).toBeInTheDocument();
  });

  it('nome e telefone borram pelas flags', async () => {
    window.localStorage.setItem('privacy.blur', JSON.stringify(['warmer.sessionName', 'warmer.phone']));
    page();
    expect((await screen.findByText('Vendas')).closest('[data-blurred]')).not.toBeNull();
    expect(screen.getByText('+55 (11) 99999-0000').closest('[data-blurred]')).not.toBeNull();
  });

  it('API antiga, sem o plano das fases: mostra só dia e fase', async () => {
    svc.getOverview.mockResolvedValue({ ...overview([item({ number: warming })]), plan: undefined });
    page();
    expect(await screen.findByText('Dia 4 · Fase 2')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('operador só lê', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ number: warming })], { canManage: false }));
    page();
    expect(await screen.findByText(s.page.readOnly)).toBeInTheDocument();
    expect(document.querySelector('input[type="checkbox"]')).toBeNull();
    expect(screen.queryByRole('button', { name: s.page.connectDedicated })).toBeNull();
    expect(screen.queryByRole('button', { name: s.row.removeAria('Vendas') })).toBeNull();
  });

  it('vazio oferece o número só para aquecer e as sessões', async () => {
    svc.getOverview.mockResolvedValue(overview([], { slots: { used: 0, limit: 5 } }));
    page();
    expect(await screen.findByText(s.empty.title)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s.page.connectDedicated })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: s.empty.sessions })).toHaveAttribute('href', '/settings/sessions');
    // Fases planejadas: só a faixa de dias
    const planned = within(screen.getByRole('region', { name: s.empty.planTitle }));
    expect(planned.getByText('Dias 4 a 7')).toBeInTheDocument();
    expect(planned.getByText('Do dia 15 em diante')).toBeInTheDocument();
    expect(screen.getByTestId('account-summary')).toHaveTextContent(s.summary.none);
  });

  it('API fora: estado de atualização; outro erro: mensagem e nova tentativa', async () => {
    svc.getOverview.mockRejectedValueOnce(Object.assign(new Error('x'), { serviceUnavailable: true }));
    const first = page();
    expect(await screen.findByText(serviceUpdatingStrings.title)).toBeInTheDocument();
    first.unmount();
    svc.getOverview.mockRejectedValueOnce(apiError('INTERNAL'));
    page();
    expect(await screen.findByText(s.errors.generic!)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: s.page.retry }));
    expect(await screen.findByText('Vendas')).toBeInTheDocument();
  });

  it('atualiza sozinha e, se falhar, mantém a última leitura com aviso', async () => {
    vi.useFakeTimers();
    try {
      page();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByText('Vendas')).toBeInTheDocument();
      svc.getOverview.mockRejectedValueOnce(Object.assign(new Error('x'), { serviceUnavailable: true }));
      await act(() => vi.advanceTimersByTimeAsync(WARMER_POLL_MS));
      expect(screen.getByText(s.page.staleData)).toBeInTheDocument();
      expect(screen.getByText('Vendas')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(WARMER_POLL_MS));
      expect(screen.queryByText(s.page.staleData)).toBeNull();
      expect(svc.getOverview).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ligar, pausar e remover', () => {
  it('liga com o termo já aceito', async () => {
    svc.enable.mockResolvedValue(item({ number: { ...warming, day: 1, phase: 1 } }));
    page();
    await userEvent.click(await toggle());
    expect(svc.enable).toHaveBeenCalledWith('s1');
    expect(svc.acceptTerm).not.toHaveBeenCalled();
    expect(await screen.findByText(s.toast.enabled)).toBeInTheDocument();
  });

  it('primeira vez: exige marcar o termo, aceita e só então liga', async () => {
    svc.getOverview.mockResolvedValue(overview([item()], { term: { version: s.term.version, accepted: false } }));
    svc.acceptTerm.mockResolvedValue(undefined);
    svc.enable.mockResolvedValue(item({ number: warming }));
    page();
    await userEvent.click(await toggle());
    const dialog = await screen.findByRole('dialog', { name: s.term.title });
    const accept = within(dialog).getByRole('button', { name: s.term.accept });
    expect(accept).toBeDisabled();
    expect(svc.enable).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: s.term.checkbox }));
    await userEvent.click(accept);
    await waitFor(() => expect(svc.enable).toHaveBeenCalledWith('s1'));
    expect(svc.acceptTerm).toHaveBeenCalledWith(s.term.version);
  });

  it('termo de outra versão na API: pede recarregar, sem aceite', async () => {
    svc.getOverview.mockResolvedValue(overview([item()], { term: { version: '2099-01-01', accepted: false } }));
    page();
    await userEvent.click(await toggle());
    expect(await screen.findByText(s.term.staleTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s.term.reload })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: s.term.accept })).toBeNull();
  });

  it('termo mudou entre a leitura e o clique: a recusa da API abre o termo', async () => {
    svc.enable.mockRejectedValue(apiError('WARMER_TERM_REQUIRED', { noticeVersion: '2099-01-01' }));
    page();
    await userEvent.click(await toggle());
    expect(await screen.findByText(s.term.staleTitle)).toBeInTheDocument();
  });

  it('sem vaga: avisa antes de chamar a API e leva aos planos', async () => {
    svc.getOverview.mockResolvedValue(overview([item()], { slots: { used: 5, limit: 5 } }));
    page();
    await userEvent.click(await toggle());
    expect(await screen.findByText(s.confirm.limitBody(5))).toBeInTheDocument();
    expect(svc.enable).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: s.confirm.limitAction }));
    expect(screen.getByTestId('where')).toHaveTextContent('/warmer/plans');
  });

  it('limite recusado pela API também leva aos planos', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ number: { ...warming, state: 'PAUSED', pauseReason: 'PLAN_LIMIT' } })]));
    svc.setActive.mockRejectedValue(apiError('PLAN_LIMIT_REACHED', { key: 'warmer_numbers', limit: 1 }));
    page();
    await userEvent.click(await toggle());
    expect(svc.setActive).toHaveBeenCalledWith('n1', true);
    expect(await screen.findByText(s.confirm.limitBody(1))).toBeInTheDocument();
  });

  it('pausa pelo liga/desliga', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ number: warming })]));
    svc.setActive.mockResolvedValue(item({ number: { ...warming, state: 'PAUSED', pauseReason: 'USER' } }));
    page();
    await userEvent.click(await toggle());
    expect(svc.setActive).toHaveBeenCalledWith('n1', false);
    expect(await screen.findByText(s.toast.paused)).toBeInTheDocument();
  });

  it('remover pede confirmação', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ number: warming })]));
    svc.remove.mockResolvedValue(undefined);
    page();
    await userEvent.click(await screen.findByRole('button', { name: s.row.removeAria('Vendas') }));
    expect(svc.remove).not.toHaveBeenCalled();
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: s.confirm.removeAction }));
    await waitFor(() => expect(svc.remove).toHaveBeenCalledWith('n1'));
  });

  it('sessão só de aquecimento: exclui a sessão, nunca "remover"', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ dedicated: true, number: warming })]));
    sessions.delete.mockResolvedValue(undefined);
    page();
    await userEvent.click(await screen.findByRole('button', { name: s.row.deleteSessionAria('Vendas') }));
    expect(screen.queryByRole('button', { name: s.row.removeAria('Vendas') })).toBeNull();
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: s.confirm.deleteAction }));
    await waitFor(() => expect(sessions.delete).toHaveBeenCalledWith('s1'));
    expect(svc.remove).not.toHaveBeenCalled();
  });

  it('possível restrição: orienta na tela, trava o liga/desliga e retoma só com confirmação', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ number: { ...warming, state: 'RESTRICTED', pauseReason: 'RESTRICTION' } })]));
    svc.resumeAfterRestriction.mockResolvedValue(item({ number: warming }));
    page();
    expect(await screen.findByText('Possível restrição')).toBeInTheDocument();
    expect(screen.getByText(s.status.RESTRICTED.hint)).toBeInTheDocument();
    expect(await toggle()).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: s.row.resumeAria('Vendas') }));
    expect(svc.resumeAfterRestriction).not.toHaveBeenCalled();
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: s.confirm.resumeAction }));
    await waitFor(() => expect(svc.resumeAfterRestriction).toHaveBeenCalledWith('n1'));
  });

  it('número trocado: remove o antigo e habilita o atual', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ number: { ...warming, state: 'PHONE_CHANGED' } })]));
    svc.remove.mockResolvedValue(undefined);
    svc.enable.mockResolvedValue(item({ number: warming }));
    page();
    await userEvent.click(await screen.findByRole('button', { name: s.row.useCurrentPhone }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: s.confirm.phoneAction }));
    await waitFor(() => expect(svc.enable).toHaveBeenCalledWith('s1'));
    expect(svc.remove).toHaveBeenCalledWith('n1');
  });

  it('telefone já em aquecimento: explica sem dizer de quem', async () => {
    svc.enable.mockRejectedValue(apiError('WARMER_NUMBER_ALREADY_ENROLLED'));
    page();
    await userEvent.click(await toggle());
    expect(await screen.findByText(s.errors.WARMER_NUMBER_ALREADY_ENROLLED!)).toBeInTheDocument();
  });
});

describe('conectar número só para aquecer', () => {
  async function fillUntilCreate() {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: s.page.connectDedicated }));
    await user.type(await screen.findByRole('textbox', { name: sessionStrings.wizard.phone.label }), '11999990000');
    await user.click(screen.getByRole('button', { name: s.dedicated.next }));
    await user.type(await screen.findByRole('textbox', { name: sessionStrings.wizard.name.label }), 'Chip novo');
    return user;
  }

  it('número, nome, QR e pronto; o passo sobrevive a recarregar e some ao concluir', async () => {
    svc.createDedicatedSession.mockResolvedValue({ sessionId: 's9', name: 'Chip novo', declaredPhone: '5511999990000', status: 'PENDING' });
    sessions.connect.mockResolvedValue({ status: 'CONNECTING' });
    sessions.getStatus.mockResolvedValue({ status: 'AWAITING_QR' });
    sessions.getQr.mockResolvedValue({ qrCode: 'qr-1' });
    const first = page();
    const user = await fillUntilCreate();
    await user.click(screen.getByRole('button', { name: s.dedicated.name.submit }));
    expect(await screen.findByRole('img', { name: sessionStrings.connect.qrAlt })).toBeInTheDocument();
    expect(svc.createDedicatedSession).toHaveBeenCalledWith({ name: 'Chip novo', declaredPhone: '5511999990000' });
    expect(sessions.connect).toHaveBeenCalledWith('s9');
    first.unmount();

    sessions.getStatus.mockResolvedValue({ status: 'CONNECTED' });
    sessions.getById.mockResolvedValue({ id: 's9', engine: 'baileys', phone: '5511999990000', ingestionMode: 'WARMER' });
    const second = page();
    expect(await screen.findByText(sessionStrings.done.warmerOnlyBody)).toBeInTheDocument();
    expect(svc.createDedicatedSession).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: sessionStrings.done.nextMonitoring })).toBeNull();
    await user.click(screen.getByRole('button', { name: s.dedicated.finish }));
    second.unmount();

    page();
    await screen.findByText('Vendas');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sem vaga na criação: leva aos planos', async () => {
    svc.createDedicatedSession.mockRejectedValue(apiError('PLAN_LIMIT_REACHED', { limit: 2 }));
    page();
    const user = await fillUntilCreate();
    await user.click(screen.getByRole('button', { name: s.dedicated.name.submit }));
    expect(await screen.findByText(s.confirm.limitBody(2))).toBeInTheDocument();
  });

  it('sessão caída: reconecta pelo mesmo diálogo, direto no QR, e fecha ao conectar', async () => {
    svc.getOverview.mockResolvedValue(overview([item({ sessionStatus: 'DISCONNECTED', number: { ...warming, state: 'DISCONNECTED' } })]));
    sessions.reconnect.mockResolvedValue({ status: 'CONNECTING' });
    sessions.getStatus.mockResolvedValue({ status: 'CONNECTED' });
    sessions.getQr.mockResolvedValue({ qrCode: null });
    sessions.getById.mockResolvedValue({ id: 's1', engine: 'baileys', phone: '5511999990000' });
    page();
    await userEvent.click(await screen.findByRole('button', { name: s.row.connectAria('Vendas') }));
    expect(sessions.reconnect).toHaveBeenCalledWith('s1');
    expect(await screen.findByText(s.toast.connected)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
