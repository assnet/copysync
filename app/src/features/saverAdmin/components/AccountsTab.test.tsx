import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { PrivacyProvider } from '@/features/privacy';

const svc = vi.hoisted(() => ({ listAccounts: vi.fn(), getAccount: vi.fn(), searchTenants: vi.fn(), setTenantPlan: vi.fn() }));
vi.mock('@/services/saverAdmin.service', () => ({ saverAdminService: svc }));
const tenant = vi.hoisted(() => ({ tenants: [{ id: 'own', name: 'Conta Piloto' }], activeTenantId: 'own', loadTenants: vi.fn(async () => undefined) }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => tenant }));

import AccountsTab from './AccountsTab';
import { SAVER_RELEASE_PATH } from '../paths';
import { saverAreaStrings as S } from '../strings/area';
import { saverAccountsStrings as s } from '../strings/accounts';
import { account, accountDetail } from '../testFixtures';

const r = s.release;
const tab = (path = '/admin/saver/accounts') =>
  renderWithTheme(<PrivacyProvider><MemoryRouter initialEntries={[path]}><AccountsTab /></MemoryRouter></PrivacyProvider>);
const dialog = async () => within(await screen.findByRole('dialog', { name: r.title }));

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.clearAllMocks();
  svc.listAccounts.mockResolvedValue({ items: [account()], nextCursor: null });
  svc.getAccount.mockResolvedValue(accountDetail());
  svc.setTenantPlan.mockResolvedValue(undefined);
});

describe('AccountsTab do Saver', () => {
  it('lista a conta com plano, origem e uso × limite legível', async () => {
    svc.listAccounts.mockResolvedValue({
      items: [account({ usage: { groups: { used: 50, limit: 50 }, contacts: { used: null, limit: null }, scansLast24h: { used: 3, limit: 100 } } })],
      nextCursor: null,
    });
    tab();
    const row = within(await screen.findByTestId('saver-account-row'));
    expect(row.getByText('Loja Azul')).toBeInTheDocument();
    expect(row.getByText('PRO')).toBeInTheDocument();
    expect(row.getByText(S.sources.ADMIN.label)).toBeInTheDocument();
    expect(row.getByText(`50 de 50 · ${s.usage.full}`)).toBeInTheDocument();
    // Contatos não entram na lista (a API não conta por página): só em Gerenciar.
    expect(row.queryByText(s.usage.contacts)).not.toBeInTheDocument();
    expect(row.getByRole('progressbar', { name: s.usage.aria(s.usage.scans, 3, 100) })).toHaveAttribute('aria-valuenow', '3');
  });

  it('uso maior que o limite (limite reduzido depois) diz que está acima, sem passar de 100% na barra', async () => {
    svc.listAccounts.mockResolvedValue({
      items: [account({ usage: { groups: { used: 12, limit: 8 }, contacts: { used: null, limit: 10_000 }, scansLast24h: { used: 3, limit: 20 } } })],
      nextCursor: null,
    });
    tab();
    const row = within(await screen.findByTestId('saver-account-row'));
    expect(row.getByText(`12 de 8 · ${s.usage.over}`)).toBeInTheDocument();
    expect(row.getByRole('progressbar', { name: s.usage.aria(s.usage.groups, 12, 8) })).toHaveAttribute('aria-valuenow', '100');
  });

  it('os filtros vão para a API e sobrevivem ao reload', async () => {
    const user = userEvent.setup();
    const first = tab();
    await screen.findByTestId('saver-account-row');
    await user.click(screen.getByRole('combobox', { name: s.filters.plan }));
    await user.click(screen.getByRole('option', { name: 'MAX' }));
    await waitFor(() => expect(svc.listAccounts).toHaveBeenLastCalledWith({ search: '', plan: 'SAVER_MAX', status: '' }, null));
    first.unmount();
    tab();
    await waitFor(() => expect(svc.listAccounts).toHaveBeenLastCalledWith({ search: '', plan: 'SAVER_MAX', status: '' }, null));
  });

  it('"Carregar mais" manda só o cursor recebido', async () => {
    svc.listAccounts
      .mockResolvedValueOnce({ items: [account()], nextCursor: 'c1' })
      .mockResolvedValueOnce({ items: [account({ id: 't2', tenantId: 't2', name: 'Loja Verde' })], nextCursor: null });
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('Loja Verde')).toBeInTheDocument();
    expect(svc.listAccounts).toHaveBeenLastCalledWith({ search: '', plan: '', status: '' }, 'c1');
  });

  it('sem conta nenhuma, o estado vazio leva a liberar a conta ativa do super admin', async () => {
    svc.listAccounts.mockResolvedValue({ items: [], nextCursor: null });
    svc.getAccount.mockResolvedValue(accountDetail({ tenantId: 'own', name: 'Conta Piloto', product: null }));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: r.open }));
    const d = await dialog();
    expect(svc.getAccount).toHaveBeenCalledWith('own');
    expect(await d.findByText(r.planMissing)).toBeInTheDocument();
    expect(d.getByRole('button', { name: r.release })).toBeDisabled();
    await user.click(d.getByRole('button', { name: /^LITE/ }));
    await user.click(d.getByRole('button', { name: r.release }));
    expect(svc.setTenantPlan).toHaveBeenCalledWith('own', { status: 'ACTIVE', planSlug: 'SAVER_LITE' });
    expect(await screen.findByText(r.done.released)).toBeInTheDocument();
    expect(tenant.loadTenants).toHaveBeenCalled();
  });

  it('"Gerenciar" abre a conta da linha; trocar o plano avisa que a cobrança não corta e que o uso passa do novo limite', async () => {
    svc.getAccount.mockResolvedValue(accountDetail({ usage: { groups: { used: 12, limit: 50 }, contacts: { used: 1830, limit: 50_000 }, scansLast24h: { used: 3, limit: 100 } } }));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: s.table.manageAria('Loja Azul') }));
    const d = await dialog();
    expect(await d.findByText(r.manualTitle)).toBeInTheDocument();
    expect(d.getByRole('button', { name: r.save })).toBeDisabled();
    await user.click(d.getByRole('button', { name: /^LITE/ }));
    expect(d.getByText(r.below(r.belowLabels.groups, 12, 10))).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: r.save }));
    expect(svc.setTenantPlan).toHaveBeenCalledWith('t1', { status: 'ACTIVE', planSlug: 'SAVER_LITE' });
    expect(await screen.findByText(r.done.saved)).toBeInTheDocument();
  });

  it('conta que paga pela cobrança e está suspensa: aviso forte e aviso da conta', async () => {
    svc.getAccount.mockResolvedValue(accountDetail({
      tenantStatus: 'SUSPENDED',
      product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'BILLING', expiresAt: null, inactiveSince: null, updatedAt: '2026-12-01T12:00:00.000Z' },
    }));
    tab('/admin/saver/accounts?release=t1');
    const d = await dialog();
    expect(await d.findByText(r.billingTitle)).toBeInTheDocument();
    expect(d.getByText(r.billing)).toBeInTheDocument();
    expect(d.getByText(`${S.tenantStatuses.SUSPENDED}. ${r.accountBlocked}`)).toBeInTheDocument();
    expect(d.queryByText(r.manualTitle)).not.toBeInTheDocument();
  });

  it('suspender pede confirmação antes de gravar', async () => {
    const user = userEvent.setup();
    tab('/admin/saver/accounts?release=t1');
    const d = await dialog();
    await user.click(await d.findByRole('button', { name: r.suspend }));
    expect(svc.setTenantPlan).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog', { name: r.suspendTitle })).getByRole('button', { name: r.suspend }));
    expect(svc.setTenantPlan).toHaveBeenCalledWith('t1', { status: 'INACTIVE' });
    expect(await screen.findByText(r.done.suspended)).toBeInTheDocument();
  });

  it('limites dos planos e o aviso de uso acima vêm da API, não do catálogo da vitrine', async () => {
    const detail = accountDetail({ usage: { groups: { used: 7, limit: 50 }, contacts: { used: 1830, limit: 50_000 }, scansLast24h: { used: 3, limit: 100 } } });
    svc.getAccount.mockResolvedValue({ ...detail, planLimits: detail.planLimits.map((p) => (p.planSlug === 'SAVER_LITE' ? { ...p, groups: 5, contacts: 1_000 } : p)) });
    const user = userEvent.setup();
    tab('/admin/saver/accounts?release=t1');
    const d = await dialog();
    expect(await d.findByText('1.830 de 50.000')).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: r.planOption('LITE', r.groups(5), r.contacts(1_000)) }));
    expect(d.getByText(r.below(r.belowLabels.groups, 7, 5))).toBeInTheDocument();
    expect(d.getByText(r.below(r.belowLabels.contacts, 1830, 1_000))).toBeInTheDocument();
  });

  it('contagem de contatos indisponível: o diálogo abre, avisa e não compara contatos com o plano', async () => {
    svc.getAccount.mockResolvedValue(accountDetail({
      contactsUnavailable: true,
      usage: { groups: { used: 7, limit: 50 }, contacts: { used: null, limit: 50_000 }, scansLast24h: { used: 3, limit: 100 } },
    }));
    const user = userEvent.setup();
    tab('/admin/saver/accounts?release=t1');
    const d = await dialog();
    expect(await d.findByText(s.usage.unavailable)).toBeInTheDocument();
    expect(d.getByText(s.usage.unavailableHelp)).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: /^LITE/ }));
    expect(d.getByRole('button', { name: r.save })).toBeEnabled();
    expect(d.queryByText(/contatos e o plano escolhido/)).not.toBeInTheDocument();
  });

  it('suspender conta que paga pela cobrança avisa que a assinatura liga o Saver de novo', async () => {
    svc.getAccount.mockResolvedValue(accountDetail({
      product: { status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'BILLING', expiresAt: null, inactiveSince: null, updatedAt: '2026-12-01T12:00:00.000Z' },
    }));
    const user = userEvent.setup();
    tab('/admin/saver/accounts?release=t1');
    const d = await dialog();
    await user.click(await d.findByRole('button', { name: r.suspend }));
    const confirm = within(screen.getByRole('dialog', { name: r.suspendTitle }));
    expect(confirm.getByText(r.suspendBillingDescription)).toBeInTheDocument();
    expect(confirm.queryByText(r.suspendDescription)).not.toBeInTheDocument();
  });

  it('a busca por nome acha conta de fora e mostra a situação dela', async () => {
    svc.searchTenants.mockResolvedValue([{ id: 't9', name: 'Mercado Sol', slug: 'mercado-sol', status: 'ACTIVE', productActive: true, planSlug: 'SAVER_MAX' }]);
    svc.getAccount.mockImplementation(async (id: string) => accountDetail({ tenantId: id, name: id === 't9' ? 'Mercado Sol' : 'Conta Piloto' }));
    const user = userEvent.setup();
    tab(SAVER_RELEASE_PATH);
    const d = await dialog();
    await user.type(d.getByRole('combobox', { name: r.tenant }), 'merc');
    await user.click(await screen.findByRole('option', { name: /Mercado Sol/ }));
    expect(screen.getByRole('dialog', { name: r.title })).toBeInTheDocument();
    await waitFor(() => expect(svc.getAccount).toHaveBeenLastCalledWith('t9'));
    expect(svc.searchTenants).toHaveBeenCalledWith('merc');
  });
});
