import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '@/test/renderWithTheme';
import { AdminPlanEntitlementsPage } from '@/pages/admin/AdminPlanEntitlementsPage';
import { adminPlanEntitlementsService } from '@/services/adminPlanEntitlements.service';
import { confirmDetails, planEntitlementsAdminStrings as t } from './strings';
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

  describe('limites do Saver e do Aquecedor', () => {
    const AFF = ['COPYSYNC_LITE', 'COPYSYNC_PRO', 'COPYSYNC_MAX'];
    const SAVER = ['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX'];
    const WARMER = ['WARMER_LITE', 'WARMER_PRO', 'WARMER_MAX'];
    const GROUPS = 'saver_groups';
    const G = 'Grupos salvos';
    const full = (): AdminPlanEntitlementList => ({
      plans: [...AFF, ...SAVER, ...WARMER],
      tenantCounts: { COPYSYNC_MAX: 12, SAVER_LITE: 0, SAVER_PRO: 7, SAVER_MAX: 1, WARMER_LITE: 4 },
      entitlements: [
        { key: KEY, type: { kind: 'boolean' }, plans: { COPYSYNC_MAX: true }, product: 'AFFILIATES', editablePlans: AFF, superAdminOnly: null },
        { key: GROUPS, type: { kind: 'integer', min: 0, max: 10000, allowUnlimited: true }, plans: { SAVER_LITE: 10, SAVER_PRO: 50, SAVER_MAX: null }, unlimitedPlans: ['SAVER_MAX'], product: 'SAVER', editablePlans: SAVER, superAdminOnly: null },
        { key: 'saver_group_scans_per_day', type: { kind: 'integer', min: 0, max: 500 }, plans: { SAVER_LITE: 20, SAVER_PRO: null, SAVER_MAX: 500 }, product: 'SAVER', editablePlans: SAVER, superAdminOnly: null },
        { key: 'saver_auto_refresh_enabled', type: { kind: 'boolean' }, plans: { SAVER_LITE: false, SAVER_PRO: true, SAVER_MAX: true }, product: 'SAVER', editablePlans: SAVER, superAdminOnly: null },
        { key: 'warmer_numbers', type: { kind: 'integer', min: 1, max: 500 }, plans: { WARMER_LITE: 1, WARMER_PRO: 5, WARMER_MAX: 15 }, product: 'WARMER', editablePlans: WARMER, superAdminOnly: null },
        { key: 'saver', plans: {}, product: 'SAVER', editablePlans: [], superAdminOnly: true },
        { key: 'warmer', plans: {}, product: 'WARMER', editablePlans: [], superAdminOnly: true },
      ],
    });
    const field = (feature: string, plan: string) => screen.queryByRole('textbox', { name: t.number.aria(feature, plan) });
    const unlimitedSwitch = (plan: string) => screen.getByRole('checkbox', { name: t.unlimited.aria(G, plan) });

    it('uma tabela por produto, cada uma só com os planos do produto: chave de outro produto não vira coluna', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
      const saver = await screen.findByRole('table', { name: t.tableAria('Saver') });
      const headers = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((h) => h.textContent);
      expect(headers(screen.getByRole('table', { name: t.tableAria('Afiliados') }))).toEqual([t.columns.feature, 'LITE', 'PRO', 'MAX', t.columns.audience]);
      expect(headers(saver)).toEqual([t.columns.feature, 'Saver LITE', 'Saver PRO', 'Saver MAX', t.columns.audience]);
      expect(headers(screen.getByRole('table', { name: t.tableAria('Aquecedor de Chip') })))
        .toEqual([t.columns.feature, 'Aquecedor LITE', 'Aquecedor PRO', 'Aquecedor MAX', t.columns.audience]);
      // Limite do Saver não aparece (nem como "não se aplica") nas tabelas dos outros produtos
      expect(within(saver).getByText(G)).toBeInTheDocument();
      expect(screen.getAllByText(G)).toHaveLength(1);
      expect(field(G, 'LITE')).toBeNull();
      expect(field(G, 'Aquecedor LITE')).toBeNull();
      // Linha de audiência do produto fica na tabela dele, com "—" nas colunas de plano
      expect(within(saver).getByRole('checkbox', { name: t.audience.aria('Saver') })).toBeChecked();
      expect(within(saver).getAllByLabelText(t.audience.noneAria)).toHaveLength(3 + 3);
    });

    it('inteiro do Saver: valor no campo, sem preset mostra dica de 0, leituras por dia sem opção Ilimitado', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      expect(field(G, 'Saver LITE')).toHaveValue('10');
      expect(field('Leituras de grupo por dia', 'Saver MAX')).toHaveValue('500');
      expect(field('Leituras de grupo por dia', 'Saver PRO')).toHaveValue('');
      expect(screen.getAllByLabelText(t.notPresetHintNumber)).toHaveLength(1);
      expect(screen.queryByRole('checkbox', { name: t.unlimited.aria('Leituras de grupo por dia', 'Saver MAX') })).toBeNull();
      expect(screen.queryByRole('checkbox', { name: t.unlimited.aria('Números aquecendo', 'Aquecedor MAX') })).toBeNull();
      expect(field('Números aquecendo', 'Aquecedor MAX')).toHaveValue('15');
    });

    it('ilimitado gravado: opção ligada e sem campo de número; não confunde com "sem valor"', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      expect(unlimitedSwitch('Saver MAX')).toBeChecked();
      expect(field(G, 'Saver MAX')).toBeNull();
      expect(unlimitedSwitch('Saver PRO')).not.toBeChecked();
      expect(field(G, 'Saver PRO')).toHaveValue('50');
    });

    it('ligar Ilimitado pede confirmação com as contas do plano, grava null e esconde o campo', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      const set = vi.spyOn(adminPlanEntitlementsService, 'set').mockResolvedValue({ planSlug: 'SAVER_PRO', key: GROUPS, value: null, tenantsUpdated: 7 });
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      await user.click(unlimitedSwitch('Saver PRO'));
      expect(set).not.toHaveBeenCalled();
      expect(screen.getByText(t.confirm.titleUnlimited(G, 'Saver PRO'))).toBeInTheDocument();
      const description = confirmDetails(t.confirm.descriptionUnlimited(50, 'Saver PRO'), 7, false, GROUPS);
      expect(description).toContain('7 contas');
      // tirar o limite não aperta ninguém: sem a nota de redução
      expect(description).not.toContain('não apaga nada');
      expect(screen.getByText(description)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.confirm.confirmUnlimited }));
      expect(set).toHaveBeenCalledWith('SAVER_PRO', GROUPS, null);
      expect(await screen.findByText(t.savedUnlimited(G, 'Saver PRO', 7))).toBeInTheDocument();
      await waitFor(() => expect(unlimitedSwitch('Saver PRO')).toBeChecked());
      expect(field(G, 'Saver PRO')).toBeNull();
    });

    it('cancelar a confirmação do Ilimitado não grava e mantém o número', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      const set = vi.spyOn(adminPlanEntitlementsService, 'set');
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      await user.click(unlimitedSwitch('Saver LITE'));
      await user.click(screen.getByRole('button', { name: t.confirm.cancel }));
      expect(set).not.toHaveBeenCalled();
      // o diálogo fechando ainda esconde a tabela da árvore acessível
      await waitFor(() => expect(unlimitedSwitch('Saver LITE')).not.toBeChecked());
      expect(field(G, 'Saver LITE')).toHaveValue('10');
    });

    it('desligar Ilimitado só libera o campo; o número grava ao salvar ("de ilimitado para N"); religar desiste sem gravar', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      const set = vi.spyOn(adminPlanEntitlementsService, 'set').mockResolvedValue({ planSlug: 'SAVER_MAX', key: GROUPS, value: 200, tenantsUpdated: 1 });
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      await user.click(unlimitedSwitch('Saver MAX'));
      expect(set).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(field(G, 'Saver MAX')).toHaveValue('');
      // religar volta ao que está gravado, sem confirmação nem PUT
      await user.click(unlimitedSwitch('Saver MAX'));
      expect(field(G, 'Saver MAX')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      await user.click(unlimitedSwitch('Saver MAX'));
      await user.type(field(G, 'Saver MAX')!, '200');
      await user.click(screen.getByRole('button', { name: t.number.save(G, 'Saver MAX') }));
      const description = confirmDetails(t.confirm.descriptionNumber('unlimited', 200, 'Saver MAX'), 1, true, GROUPS);
      expect(description).toContain('1 conta');
      expect(description).toContain('não apaga nada');
      expect(screen.getByText(description)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.confirm.confirmNumber }));
      expect(set).toHaveBeenCalledWith('SAVER_MAX', GROUPS, 200);
      await waitFor(() => expect(field(G, 'Saver MAX')).toHaveValue('200'));
      expect(unlimitedSwitch('Saver MAX')).not.toBeChecked();
    });

    it('baixar o número avisa que nada é apagado; aumentar não leva a nota', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />, 'dark');
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      const input = field(G, 'Saver PRO')!;
      await user.clear(input);
      await user.type(input, '5{Enter}');
      expect(screen.getByText(confirmDetails(t.confirm.descriptionNumber(50, 5, 'Saver PRO'), 7, true, GROUPS))).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.confirm.cancel }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await user.clear(input);
      await user.type(input, '80{Enter}');
      const up = confirmDetails(t.confirm.descriptionNumber(50, 80, 'Saver PRO'), 7, false, GROUPS);
      expect(up).not.toContain('não apaga nada');
      expect(screen.getByText(up)).toBeInTheDocument();
    });

    it('faixa por chave: leituras por dia acima de 500 e vagas do Aquecedor em 0 não salvam', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await screen.findByRole('table', { name: t.tableAria('Saver') });
      const scans = field('Leituras de grupo por dia', 'Saver MAX')!;
      await user.clear(scans);
      await user.type(scans, '501');
      expect(screen.getByText(t.number.invalid(0, 500))).toBeInTheDocument();
      expect(screen.getByRole('button', { name: t.number.save('Leituras de grupo por dia', 'Saver MAX') })).toBeDisabled();
      const numbers = field('Números aquecendo', 'Aquecedor LITE')!;
      await user.clear(numbers);
      await user.type(numbers, '0');
      expect(screen.getByText(t.number.invalid(1, 500))).toBeInTheDocument();
      expect(screen.getByRole('button', { name: t.number.save('Números aquecendo', 'Aquecedor LITE') })).toBeDisabled();
    });

    it('booleano do Saver confirma com as contas do plano e o efeito de bloquear', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      const set = vi.spyOn(adminPlanEntitlementsService, 'set').mockResolvedValue({ planSlug: 'SAVER_PRO', key: 'saver_auto_refresh_enabled', value: false, tenantsUpdated: 7 });
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await user.click(await screen.findByRole('checkbox', { name: t.switchAria('Atualização diária dos grupos', 'Saver PRO') }));
      expect(screen.getByText(confirmDetails(t.confirm.description('Saver PRO'), 7, true, 'saver_auto_refresh_enabled'))).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.confirm.confirmOff }));
      expect(set).toHaveBeenCalledWith('SAVER_PRO', 'saver_auto_refresh_enabled', false);
    });

    it('"Só super admin" do Saver avisa que a conta com o plano ativo continua vendo', async () => {
      const data = full();
      data.entitlements = data.entitlements.map((r) => (r.key === 'saver' ? { ...r, superAdminOnly: false } : r));
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(data);
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await user.click(await screen.findByRole('checkbox', { name: t.audience.aria('Saver') }));
      expect(screen.getByText(t.audience.descriptionOnKeepsPlan('Saver'))).toBeInTheDocument();
    });

    it('desligar "Só super admin" do Saver avisa que todas as contas veem e só usa quem tem o plano', async () => {
      vi.spyOn(adminPlanEntitlementsService, 'list').mockResolvedValue(full());
      vi.spyOn(adminPlanEntitlementsService, 'setAudience').mockResolvedValue({ key: 'saver', superAdminOnly: false });
      const user = userEvent.setup();
      renderWithTheme(<AdminPlanEntitlementsPage />);
      await user.click(await screen.findByRole('checkbox', { name: t.audience.aria('Saver') }));
      expect(screen.getByText(t.audience.descriptionOffKeepsPlan('Saver'))).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.audience.confirmOff }));
      expect(await screen.findByText(t.audience.savedKeepsPlan('Saver', false))).toBeInTheDocument();
    });

    it('serviço grava null como JSON null no corpo', async () => {
      const { apiClient } = await import('@/services/apiClient');
      const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { data: { planSlug: 'SAVER_MAX', key: GROUPS, value: null, tenantsUpdated: 1 } } });
      await expect(adminPlanEntitlementsService.set('SAVER_MAX', GROUPS, null)).resolves.toMatchObject({ value: null });
      expect(put).toHaveBeenCalledWith('/admin/plan-entitlements/SAVER_MAX/saver_groups', { value: null });
    });
  });

  it('serviço da audiência chama PUT /:key/audience', async () => {
    const { apiClient } = await import('@/services/apiClient');
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { data: { key: 'offer_hunter_enabled', superAdminOnly: true } } });
    await expect(adminPlanEntitlementsService.setAudience('offer_hunter_enabled', true)).resolves.toEqual({ key: 'offer_hunter_enabled', superAdminOnly: true });
    expect(put).toHaveBeenCalledWith('/admin/plan-entitlements/offer_hunter_enabled/audience', { superAdminOnly: true });
  });
});
