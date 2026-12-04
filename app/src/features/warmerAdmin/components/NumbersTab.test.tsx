import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { PrivacyProvider } from '@/features/privacy';

const svc = vi.hoisted(() => ({
  listNumbers: vi.fn(), getNumber: vi.fn(), runNumberAction: vi.fn(), listRestrictions: vi.fn(), listExchanges: vi.fn(),
  getExtraNumbers: vi.fn(), setExtraNumbers: vi.fn(), setTenantPlan: vi.fn(), searchTenants: vi.fn(),
}));
const tenant = vi.hoisted(() => ({ activeTenantId: 't1', tenants: [{ id: 't1', name: 'Loja Azul' }, { id: 't2', name: 'Loja Verde' }], loadTenants: vi.fn() }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => tenant }));
vi.mock('@/services/adminWarmer.service', () => ({ adminWarmerService: svc }));

import NumbersTab from './NumbersTab';
import { WARMER_RELEASE_PATH, warmerNumberPath } from '../paths';
import { warmerAdminStrings } from '../strings';
import { warmerNumbersStrings as s } from '../strings/numbers';
import { warmerReleaseStrings as r } from '../strings/release';
import { warmerSharedStrings } from '../strings/shared';
import { adminNumber, counters, exchange, restriction } from '../testFixtures';

const tab = (path = '/admin/warmer/numbers') =>
  renderWithTheme(<PrivacyProvider><MemoryRouter initialEntries={[path]}><NumbersTab /></MemoryRouter></PrivacyProvider>);
const rows = () => screen.queryAllByTestId('warmer-number-row');
const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });
const access = (over = {}) => ({ tenantId: 't1', tenantName: 'Loja Azul', tenantStatus: 'ACTIVE', productActive: true, planSlug: 'WARMER_PRO', planNumbers: 5, extraNumbers: 0, slots: { used: 2, limit: 5 }, ...over });
const NO_FILTER = { tenantId: '', status: '', pauseReason: '', breakerState: '', search: '' };

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  tenant.loadTenants.mockResolvedValue(undefined);
  svc.listNumbers.mockResolvedValue(page([adminNumber()]));
  svc.listRestrictions.mockResolvedValue(page([]));
  svc.listExchanges.mockResolvedValue(page([]));
  svc.getNumber.mockResolvedValue({ number: adminNumber(), last7Days: counters({ sent: 77 }) });
});

describe('NumbersTab', () => {
  it('pausa com confirmação e troca a linha pelo que a API devolveu', async () => {
    svc.runNumberAction.mockResolvedValue(adminNumber({ status: 'PAUSED', state: 'PAUSED', pauseReason: 'ADMIN' }));
    const user = userEvent.setup();
    tab();
    await waitFor(() => expect(rows()).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: s.table.menu }));
    expect(screen.queryByRole('menuitem', { name: s.actions.RESUME.label })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: s.actions.PAUSE.label }));
    expect(svc.runNumberAction).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: s.actions.PAUSE.confirm }));
    expect(svc.runNumberAction).toHaveBeenCalledWith('n1', 'PAUSE');
    expect(await screen.findByText(s.actions.PAUSE.done)).toBeInTheDocument();
    expect(within(rows()[0]!).getByText(warmerAdminStrings.states.PAUSED.label)).toBeInTheDocument();
  });

  it('ação que não vale mais (409) explica e relê só a linha', async () => {
    svc.runNumberAction.mockRejectedValue({ status: 409, code: 'WARMER_ACTION_NOT_ALLOWED', meta: { reason: 'NOT_ACTIVE' } });
    svc.getNumber.mockResolvedValue({ number: adminNumber({ status: 'REMOVED', state: 'REMOVED' }), last7Days: counters() });
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: s.table.menu }));
    await user.click(screen.getByRole('menuitem', { name: s.actions.PAUSE.label }));
    await user.click(await screen.findByRole('button', { name: s.actions.PAUSE.confirm }));
    expect(await screen.findByText(warmerSharedStrings.errors.action.NOT_ACTIVE!)).toBeInTheDocument();
    expect(await within(rows()[0]!).findByText(warmerAdminStrings.states.REMOVED.label)).toBeInTheDocument();
    expect(svc.listNumbers).toHaveBeenCalledTimes(1);
  });

  it('pausar um número já pausado pelo cliente avisa que ele não retoma mais', async () => {
    svc.listNumbers.mockResolvedValue(page([adminNumber({ status: 'PAUSED', state: 'PAUSED', pauseReason: 'USER' })]));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: s.table.menu }));
    await user.click(screen.getByRole('menuitem', { name: s.actions.PAUSE.label }));
    expect(await screen.findByRole('dialog', { name: s.pauseLocked.title })).toHaveTextContent(s.pauseLocked.description);
  });

  it('cursor recusado recomeça do início com aviso', async () => {
    svc.listNumbers
      .mockResolvedValueOnce(page([adminNumber()], 'velho'))
      .mockRejectedValueOnce({ status: 400, code: 'WARMER_CURSOR_INVALID' })
      .mockResolvedValueOnce(page([adminNumber({ id: 'n9' })]));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: warmerSharedStrings.loadMore }));
    expect(await screen.findByText(warmerSharedStrings.cursorRestarted)).toBeInTheDocument();
    expect(svc.listNumbers.mock.calls.map(([, cursor]) => cursor)).toEqual([null, 'velho', null]);
    expect(rows()).toHaveLength(1);
  });

  it('filtro vai para a API e volta depois de recarregar', async () => {
    const user = userEvent.setup();
    const first = tab();
    await waitFor(() => expect(svc.listNumbers).toHaveBeenCalledWith(NO_FILTER, null));
    await user.click(screen.getByRole('combobox', { name: s.filters.status }));
    await user.click(await screen.findByRole('option', { name: s.filters.statuses.REMOVED }));
    await waitFor(() => expect(svc.listNumbers).toHaveBeenLastCalledWith({ ...NO_FILTER, status: 'REMOVED' }, null));
    first.unmount();
    svc.listNumbers.mockClear();
    tab();
    await waitFor(() => expect(svc.listNumbers).toHaveBeenCalledWith({ ...NO_FILTER, status: 'REMOVED' }, null));
  });

  it('link do mapa abre o detalhe de um número fora da página carregada', async () => {
    const far = adminNumber({ id: 'n77', phone: '5521988887777' });
    svc.getNumber.mockResolvedValue({ number: far, last7Days: counters() });
    tab(warmerNumberPath('n77'));
    const drawer = within(await screen.findByRole('dialog', { name: s.detail.title }));
    expect(await drawer.findByText('+55 (21) 98888-7777')).toBeInTheDocument();
    expect(svc.getNumber).toHaveBeenCalledWith('n77');
  });

  it('abre o detalhe pelo id da URL, com semana, evidência e conversas', async () => {
    svc.listRestrictions.mockResolvedValue(page([restriction()]));
    svc.listExchanges.mockResolvedValue(page([exchange()]));
    tab('/admin/warmer/numbers?numberId=n1');
    const drawer = within(await screen.findByRole('dialog', { name: s.detail.title }));
    expect(await drawer.findByText('77')).toBeInTheDocument();
    expect(await drawer.findByText(/5 mensagens dele não chegaram a 3 números/)).toBeInTheDocument();
    expect(await drawer.findByRole('link', { name: s.detail.exchangesAll })).toHaveAttribute('href', '/admin/warmer/exchanges?numberId=n1');
    expect(svc.getNumber).toHaveBeenCalledWith('n1');
  });

  it('restrição resolvida diz quem resolveu, sem mostrar id, e o nome pode ser borrado', async () => {
    window.localStorage.setItem('privacy.blur', JSON.stringify(['warmerAdmin.userName']));
    const done = { resolvedAt: '2026-12-03T16:00:00.000Z', resolution: 'RESUMED' } as const;
    svc.listRestrictions.mockResolvedValue(page([
      restriction({ ...done, id: 'r1', resolvedByUserId: 'u1', resolvedByName: 'Ana Souza' }),
      restriction({ ...done, id: 'r2', resolvedByUserId: 'u2' }),
      restriction({ ...done, id: 'r3' }),
    ]));
    tab('/admin/warmer/numbers?numberId=n1');
    const drawer = within(await screen.findByRole('dialog', { name: s.detail.title }));
    expect(await drawer.findByText('Ana Souza')).toHaveAttribute('data-blurred');
    expect(drawer.getByText(new RegExp(s.restrictions.resolvedByDeleted))).toBeInTheDocument();
    expect(drawer.getByText(new RegExp(s.restrictions.resolvedBySystem))).toBeInTheDocument();
    expect(drawer.queryByText(/u2/)).not.toBeInTheDocument();
    window.localStorage.removeItem('privacy.blur');
  });

  it('só número aquecendo mostra a hora da próxima conversa', async () => {
    const nextPlanAt = '2026-12-03T12:00:00.000Z';
    svc.getNumber.mockResolvedValue({ number: adminNumber({ status: 'PAUSED', state: 'PAUSED', pauseReason: 'USER', nextPlanAt }), last7Days: counters() });
    tab('/admin/warmer/numbers?numberId=n1');
    expect(await screen.findByText(s.detail.nextPlanNone)).toBeInTheDocument();
  });

  it('estado vazio leva a liberar a conta ativa', async () => {
    svc.listNumbers.mockResolvedValue(page([]));
    svc.getExtraNumbers.mockResolvedValue(access({ productActive: false, planSlug: null, planNumbers: 0, extraNumbers: 0, slots: { used: 0, limit: 0 } }));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: r.open }));
    const dialog = within(await screen.findByRole('dialog', { name: r.title }));
    expect(dialog.getByRole('combobox', { name: r.tenant })).toHaveValue('Loja Azul');
    expect(await dialog.findByText(r.planMissing)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: r.release })).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: r.planOption('PRO', 5) }));
    await user.click(dialog.getByRole('button', { name: r.release }));
    expect(svc.setTenantPlan).toHaveBeenCalledWith('t1', { status: 'ACTIVE', planSlug: 'WARMER_PRO' });
    expect(svc.setExtraNumbers).toHaveBeenCalledWith('t1', 0);
    expect(await screen.findByText(r.done.released)).toBeInTheDocument();
    expect(tenant.loadTenants).toHaveBeenCalled();
  });

  it('conta já liberada: só os extras mudam, com aviso de vaga faltando', async () => {
    svc.getExtraNumbers.mockResolvedValue(access({ planSlug: 'WARMER_LITE', planNumbers: 1, extraNumbers: 3, slots: { used: 3, limit: 4 } }));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: s.table.menu }));
    await user.click(screen.getByRole('menuitem', { name: s.menu.release }));
    const field = await screen.findByRole('textbox', { name: r.extras });
    await user.clear(field);
    await user.type(field, '501');
    expect(screen.getByText(r.extrasInvalid)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: r.save })).toBeDisabled();
    await user.clear(field);
    await user.type(field, '0');
    expect(screen.getByText(r.below(3, 1))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: r.save }));
    expect(svc.setExtraNumbers).toHaveBeenCalledWith('t1', 0);
    expect(svc.setTenantPlan).not.toHaveBeenCalled();
  });

  it('recarregar a página mantém o plano escolhido; cancelar esquece', async () => {
    svc.getExtraNumbers.mockResolvedValue(access());
    const user = userEvent.setup();
    const open = () => renderWithTheme(<PrivacyProvider><MemoryRouter initialEntries={[WARMER_RELEASE_PATH]}><NumbersTab /></MemoryRouter></PrivacyProvider>);
    const max = { name: r.planOption('MAX', 15) };
    const first = open();
    await user.click(await screen.findByRole('button', max));
    first.unmount();
    const second = open();
    expect(await screen.findByRole('button', { ...max, pressed: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: warmerSharedStrings.cancel }));
    second.unmount();
    open();
    expect(await screen.findByRole('button', { ...max, pressed: false })).toBeInTheDocument();
  });

  it('conta que paga pela cobrança: aviso de não trocar o plano e de que a suspensão não se sustenta', async () => {
    svc.getExtraNumbers.mockResolvedValue(access({ source: 'BILLING' }));
    const user = userEvent.setup();
    tab(WARMER_RELEASE_PATH);
    expect(await screen.findByText(r.billingTitle)).toBeInTheDocument();
    expect(screen.getByText(r.billing)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: r.suspend }));
    const confirm = within(await screen.findByRole('dialog', { name: r.suspendTitle }));
    expect(confirm.getByText(r.suspendBillingDescription)).toBeInTheDocument();
    expect(confirm.queryByText(r.suspendDescription)).not.toBeInTheDocument();
  });

  it('conta liberada pelo suporte não mostra o aviso de cobrança', async () => {
    svc.getExtraNumbers.mockResolvedValue(access({ source: 'ADMIN' }));
    tab(WARMER_RELEASE_PATH);
    await screen.findByRole('button', { name: r.suspend });
    expect(screen.queryByText(r.billingTitle)).not.toBeInTheDocument();
  });

  it('suspender avisa que os números pausam antes de chamar a API', async () => {
    svc.getExtraNumbers.mockResolvedValue(access());
    const user = userEvent.setup();
    tab(WARMER_RELEASE_PATH);
    await user.click(await screen.findByRole('button', { name: r.suspend }));
    const confirm = within(await screen.findByRole('dialog', { name: r.suspendTitle }));
    expect(confirm.getByText(r.suspendDescription)).toBeInTheDocument();
    expect(svc.setTenantPlan).not.toHaveBeenCalled();
    await user.click(confirm.getByRole('button', { name: r.suspend }));
    expect(svc.setTenantPlan).toHaveBeenCalledWith('t1', { status: 'INACTIVE' });
    expect(await screen.findByText(r.done.suspended)).toBeInTheDocument();
  });

  it('acha qualquer conta pelo nome e usa o plano gravado, não as vagas', async () => {
    const match = { id: 't9', name: 'Loja Rosa', slug: 'loja-rosa', status: 'ACTIVE', productActive: true, planSlug: 'WARMER_MAX' };
    svc.searchTenants.mockResolvedValue([match]);
    svc.getExtraNumbers.mockImplementation(async (id: string) =>
      (id === 't9' ? access({ tenantId: 't9', tenantName: 'Loja Rosa', planSlug: 'WARMER_MAX', planNumbers: 5 }) : access()));
    const user = userEvent.setup();
    tab(WARMER_RELEASE_PATH);
    const field = await screen.findByRole('combobox', { name: r.tenant });
    await screen.findByRole('button', { name: r.suspend });
    await user.clear(field);
    await user.type(field, 'rosa');
    const option = await screen.findByRole('option', { name: /Loja Rosa/ });
    expect(option).toHaveTextContent('loja-rosa · Liberado · MAX');
    expect(svc.searchTenants.mock.calls).toEqual([['rosa']]);
    await user.click(option);
    expect(await screen.findByRole('button', { name: r.planOption('MAX', 15), pressed: true })).toBeInTheDocument();
    expect(svc.getExtraNumbers).toHaveBeenLastCalledWith('t9');
    expect(field).toHaveValue('Loja Rosa');
  });

  it.each([['SUSPENDED', r.accountStatus.SUSPENDED], ['CANCELLED', r.accountStatus.CANCELLED]])('conta %s: o aviso fica no diálogo depois de escolher', async (tenantStatus, label) => {
    svc.getExtraNumbers.mockResolvedValue(access({ tenantStatus }));
    tab(WARMER_RELEASE_PATH);
    expect(await screen.findByText(`${label}. ${r.accountBlocked}`)).toBeInTheDocument();
  });

  it('conta ativa não mostra aviso de situação', async () => {
    svc.getExtraNumbers.mockResolvedValue(access());
    tab(WARMER_RELEASE_PATH);
    await screen.findByRole('button', { name: r.suspend });
    expect(screen.queryByText(new RegExp(r.accountBlocked))).not.toBeInTheDocument();
  });

  it('com uma conta já escolhida, digitar por cima procura outra', async () => {
    svc.getExtraNumbers.mockResolvedValue(access());
    svc.searchTenants.mockResolvedValue([]);
    const user = userEvent.setup();
    tab(WARMER_RELEASE_PATH);
    const field = await screen.findByRole('combobox', { name: r.tenant });
    await screen.findByRole('button', { name: r.suspend });
    await user.type(field, 'rosa', { initialSelectionStart: 0, initialSelectionEnd: 'Loja Azul'.length });
    expect(field).toHaveValue('rosa');
    await waitFor(() => expect(svc.searchTenants).toHaveBeenCalledWith('rosa'));
  });

  it('busca sem resultado e busca com falha dizem o que houve', async () => {
    svc.getExtraNumbers.mockResolvedValue(access());
    svc.searchTenants.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('rede'));
    const user = userEvent.setup();
    tab(WARMER_RELEASE_PATH);
    const field = await screen.findByRole('combobox', { name: r.tenant });
    await screen.findByRole('button', { name: r.suspend });
    await user.clear(field);
    await user.type(field, 'zz');
    expect(await screen.findByText(r.searchNone)).toBeInTheDocument();
    await user.type(field, 'z');
    expect(await screen.findByText(r.searchFailed)).toBeInTheDocument();
  });
});
