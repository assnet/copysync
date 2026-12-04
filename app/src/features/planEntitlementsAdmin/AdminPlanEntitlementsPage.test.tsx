import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '@/test/renderWithTheme';
import { AdminPlanEntitlementsPage } from '@/pages/admin/AdminPlanEntitlementsPage';
import { adminPlanEntitlementsService } from '@/services/adminPlanEntitlements.service';
import { planEntitlementsAdminStrings as t } from './strings';
import type { AdminPlanEntitlementList } from './types';

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

const KEY = 'marketplace_shein_enabled';
const NUM = 'offer_hunter_finds_per_day';
const NUM_LABEL = 'Achados por dia do Caçador';
const list = (): AdminPlanEntitlementList => ({
  plans: ['COPYSYNC_LITE', 'COPYSYNC_PRO', 'COPYSYNC_MAX'],
  entitlements: [
    { key: KEY, type: { kind: 'boolean' }, plans: { COPYSYNC_LITE: false, COPYSYNC_PRO: null, COPYSYNC_MAX: true } },
    { key: NUM, type: { kind: 'integer', min: 0, max: 100 }, plans: { COPYSYNC_LITE: 0, COPYSYNC_PRO: null, COPYSYNC_MAX: 10 } },
  ],
});
const numInput = (plan: string) => screen.findByRole('textbox', { name: t.number.aria(NUM_LABEL, plan) });
const saveBtn = (plan: string) => screen.getByRole('button', { name: t.number.save(NUM_LABEL, plan) });

describe('AdminPlanEntitlementsPage', () => {
  it('mostra a tabela chave × plano com rótulo legível e estado dos switches (escuro)', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
    expect(await screen.findByText('Afiliado Shein')).toBeInTheDocument();
    expect(screen.getByText(t.features[KEY].description)).toBeInTheDocument();
    for (const p of ['LITE', 'PRO', 'MAX']) expect(screen.getByRole('columnheader', { name: p })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'MAX') })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'PRO') })).not.toBeChecked();
    expect(screen.getByLabelText(t.notPresetHint)).toBeInTheDocument();
  });

  it('troca pede confirmação, chama PUT e mostra clientes atualizados', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    const set = vi.spyOn(adminPlanEntitlementsService, 'set').mockResolvedValue({
      planSlug: 'COPYSYNC_PRO', key: KEY, value: true, tenantsUpdated: 12,
    });
    const user = userEvent.setup();
    renderWithTheme(<AdminPlanEntitlementsPage />);
    const sw = await screen.findByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'PRO') });
    await user.click(sw);
    expect(set).not.toHaveBeenCalled();
    expect(screen.getByText(t.confirm.titleOn('Afiliado Shein', 'PRO'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.confirm.confirmOn }));
    expect(set).toHaveBeenCalledWith('COPYSYNC_PRO', KEY, true);
    expect(await screen.findByText(t.saved('Afiliado Shein', 'PRO', true, 12))).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'PRO') })).toBeChecked();
  });

  it('cancelar não chama PUT', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    const set = vi.spyOn(adminPlanEntitlementsService, 'set');
    const user = userEvent.setup();
    renderWithTheme(<AdminPlanEntitlementsPage />);
    await user.click(await screen.findByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'MAX') }));
    await user.click(screen.getByRole('button', { name: t.confirm.cancel }));
    expect(set).not.toHaveBeenCalled();
    expect(await screen.findByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'MAX') })).toBeChecked();
  });

  it('erro no PUT mostra mensagem e mantém o valor', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    vi.spyOn(adminPlanEntitlementsService, 'set').mockRejectedValue(Object.assign(new Error('x'), { code: 'VALIDATION_ERROR' }));
    const user = userEvent.setup();
    renderWithTheme(<AdminPlanEntitlementsPage />);
    await user.click(await screen.findByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'MAX') }));
    await user.click(screen.getByRole('button', { name: t.confirm.confirmOff }));
    expect(await screen.findByText(t.errors.VALIDATION_ERROR)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'MAX') })).toBeChecked());
  });

  it('chave numérica: campo com o valor, sem Switch; ausente mostra dica de 0', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
    expect(await numInput('MAX')).toHaveValue('10');
    expect(await numInput('PRO')).toHaveValue('');
    expect(screen.queryByRole('checkbox', { name: t.switchAria(NUM_LABEL, 'MAX') })).not.toBeInTheDocument();
    expect(screen.getByLabelText(t.notPresetHintNumber)).toBeInTheDocument();
    expect(saveBtn('MAX')).toBeDisabled();
  });

  it('chave numérica: digitar não grava; salvar pede confirmação "de X para Y" e grava o inteiro', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    const set = vi.spyOn(adminPlanEntitlementsService, 'set').mockResolvedValue({
      planSlug: 'COPYSYNC_MAX', key: NUM, value: 25, tenantsUpdated: 3,
    });
    const user = userEvent.setup();
    renderWithTheme(<AdminPlanEntitlementsPage />);
    const input = await numInput('MAX');
    await user.clear(input);
    await user.type(input, '25');
    expect(set).not.toHaveBeenCalled();
    await user.click(saveBtn('MAX'));
    expect(set).not.toHaveBeenCalled();
    expect(screen.getByText(t.confirm.titleNumber(NUM_LABEL, 'MAX'))).toBeInTheDocument();
    expect(screen.getByText(t.confirm.descriptionNumber(10, 25, 'MAX'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.confirm.confirmNumber }));
    expect(set).toHaveBeenCalledWith('COPYSYNC_MAX', NUM, 25);
    expect(await screen.findByText(t.savedNumber(NUM_LABEL, 'MAX', 25, 3))).toBeInTheDocument();
    expect(await numInput('MAX')).toHaveValue('25');
  });

  it('chave numérica: fora da faixa ou não inteiro mostra erro e não deixa salvar', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(list());
    const set = vi.spyOn(adminPlanEntitlementsService, 'set');
    const user = userEvent.setup();
    renderWithTheme(<AdminPlanEntitlementsPage />);
    const input = await numInput('MAX');
    for (const bad of ['101', '2.5', '-1', 'abc']) {
      await user.clear(input);
      await user.type(input, bad);
      expect(screen.getByText(t.number.invalid(0, 100))).toBeInTheDocument();
      expect(saveBtn('MAX')).toBeDisabled();
      await user.type(input, '{Enter}');
    }
    expect(set).not.toHaveBeenCalled();
    expect(screen.queryByText(t.confirm.titleNumber(NUM_LABEL, 'MAX'))).not.toBeInTheDocument();
  });

  it('plano de outro produto: célula "—" sem controle; plano sem nenhum recurso editável não vira coluna (claro)', async () => {
    const owned = ['COPYSYNC_LITE', 'COPYSYNC_PRO', 'COPYSYNC_MAX'];
    const saver = { SAVER_LITE: null, SAVER_PRO: null, SAVER_MAX: null };
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue({
      plans: [...owned, 'SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX'],
      entitlements: list().entitlements.map((r) => ({
        ...r, plans: { ...r.plans, ...saver }, editablePlans: r.key === NUM ? [...owned, 'SAVER_LITE'] : owned,
      })),
    });
    renderWithTheme(<AdminPlanEntitlementsPage />, 'light');
    expect(await screen.findByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'MAX') })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: t.switchAria('Afiliado Shein', 'Saver LITE') })).not.toBeInTheDocument();
    expect(screen.getByLabelText(t.otherProduct.aria('Afiliado Shein', 'Saver LITE'))).toHaveTextContent('—');
    expect(screen.getByRole('textbox', { name: t.number.aria(NUM_LABEL, 'Saver LITE') })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([t.columns.feature, 'LITE', 'PRO', 'MAX', 'Saver LITE', t.columns.audience]);
  });

  it('falha ao carregar mostra erro com tentar de novo', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockRejectedValue(new Error('x'));
    renderWithTheme(<AdminPlanEntitlementsPage />);
    expect(await screen.findByText(t.errors.load)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.retry })).toBeInTheDocument();
  });

  it('coluna "Só super admin": Switch só na linha com audiência; demais mostram "—"; troca confirma e chama a rota', async () => {
    const HUNTER = 'offer_hunter_enabled';
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue({
      ...list(),
      entitlements: [
        ...list().entitlements.map((r) => ({ ...r, superAdminOnly: null })),
        { key: HUNTER, type: { kind: 'boolean' }, plans: { COPYSYNC_MAX: true }, superAdminOnly: true },
      ],
    });
    const setAudience = vi.spyOn(adminPlanEntitlementsService, 'setAudience').mockResolvedValue({ key: HUNTER, superAdminOnly: false });
    const user = userEvent.setup();
    renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
    const sw = await screen.findByRole('checkbox', { name: t.audience.aria('Caçador de Ofertas') });
    expect(screen.getByRole('columnheader', { name: t.columns.audience })).toBeInTheDocument();
    expect(sw).toBeChecked();
    expect(screen.getByTestId(`audience-${KEY}`)).toHaveTextContent('—');
    expect(screen.getByTestId(`audience-${NUM}`)).toHaveTextContent('—');
    expect(screen.queryByRole('checkbox', { name: t.audience.aria('Afiliado Shein') })).not.toBeInTheDocument();
    await user.click(sw);
    expect(setAudience).not.toHaveBeenCalled();
    expect(screen.getByText(t.audience.titleOff('Caçador de Ofertas'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.audience.confirmOff }));
    expect(setAudience).toHaveBeenCalledWith(HUNTER, false);
    expect(await screen.findByText(t.audience.saved('Caçador de Ofertas', false))).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: t.audience.aria('Caçador de Ofertas') })).not.toBeChecked());
  });

  it('linha "Saver" só de audiência: "—" nas colunas de plano, Switch só em "Só super admin"', async () => {
    vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue({
      plans: ['COPYSYNC_LITE', 'COPYSYNC_PRO', 'COPYSYNC_MAX'],
      entitlements: [...list().entitlements.map((r) => ({ ...r, superAdminOnly: false })), { key: 'saver', plans: {}, superAdminOnly: true }],
    });
    renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
    expect(await screen.findByText('Saver')).toBeInTheDocument();
    for (const p of ['LITE', 'PRO', 'MAX']) expect(screen.queryByRole('checkbox', { name: t.switchAria('Saver', p) })).toBeNull();
    expect(screen.getAllByLabelText(t.audience.noneAria)).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: t.audience.aria('Saver') })).toBeChecked();
  });

  it('serviço da audiência chama PUT /:key/audience', async () => {
    const { apiClient } = await import('@/services/apiClient');
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { data: { key: 'offer_hunter_enabled', superAdminOnly: true } } });
    await expect(adminPlanEntitlementsService.setAudience('offer_hunter_enabled', true)).resolves.toEqual({ key: 'offer_hunter_enabled', superAdminOnly: true });
    expect(put).toHaveBeenCalledWith('/admin/plan-entitlements/offer_hunter_enabled/audience', { superAdminOnly: true });
  });
});
