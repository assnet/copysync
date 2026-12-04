import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { formatPrice } from '@/features/plans/strings';

const sub = vi.hoisted(() => ({ getSubscription: vi.fn() }));
const saver = vi.hoisted(() => ({ getPlans: vi.fn() }));
vi.mock('@/services/saver.service', () => ({ saverService: saver }));
const tenant = vi.hoisted(() => ({ value: { activeTenantId: 't1', tenants: [{ id: 't1', role: 'ADMIN' }] } }));
vi.mock('@/services/subscription.service', () => ({ subscriptionService: sub }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => tenant.value }));
const auth = vi.hoisted(() => ({ user: { id: 'u1', isSuperAdmin: false } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));

import { SaverPlansPage } from './SaverPlansPage';
import { planShowcaseStrings as shared, resetShowcaseLimitsCache } from '@/components/planShowcase';
import { saverPlansStrings as t } from '../plans/strings';

const withSaver = (planSlug: string | null) => ({
  tenantName: 'x', planSlug: null, status: 'ACTIVE', suspendedAt: null, expiresAt: null, limits: [],
  products: planSlug ? [{ product: 'SAVER', planSlug, tier: 'pro', expiresAt: null, source: 'ADMIN' }] : [],
});
const page = (mode: 'light' | 'dark' = 'light') =>
  renderWithTheme(<MemoryRouter><SaverPlansPage /></MemoryRouter>, mode);
const norm = (s: string) => s.replace(/ /g, ' ');

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  tenant.value = { activeTenantId: 't1', tenants: [{ id: 't1', role: 'ADMIN' }] };
  auth.user.isSuperAdmin = false;
  resetShowcaseLimitsCache();
  // Padrão dos testes: leitura dos limites indisponível, a vitrine segue com o catálogo.
  saver.getPlans.mockRejectedValue(new Error('offline'));
});

const LIVE = [
  { planSlug: 'SAVER_LITE', groups: 1, contacts: 1, groupScansPerDay: 1, autoRefreshEnabled: true, whatsappSessions: 1 },
  { planSlug: 'SAVER_PRO', groups: 70, contacts: null, groupScansPerDay: 120, autoRefreshEnabled: false, whatsappSessions: 3 },
  { planSlug: 'SAVER_MAX', groups: 900, contacts: 2_000_000, groupScansPerDay: 0, autoRefreshEnabled: true, whatsappSessions: null },
];
const card = (slug: string) => within(document.querySelector<HTMLElement>(`[data-plan="${slug}"]`)!);

describe('SaverPlansPage: limites gravados dos planos', () => {
  it.each(['light', 'dark'] as const)('mostra os limites gravados no lugar dos do catálogo, com os textos certos para cada valor (%s)', async (mode) => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    saver.getPlans.mockResolvedValue(LIVE);
    page(mode);
    // Antes da resposta, o catálogo: nada de esqueleto nem cartão vazio.
    expect(card('SAVER_PRO').getByText(t.limits.scans(100))).toBeInTheDocument();
    await waitFor(() => expect(card('SAVER_PRO').getByText(t.limits.scans(120))).toBeInTheDocument());

    const lite = card('SAVER_LITE');
    expect(lite.getByRole('group', { name: 'Até 1 grupo salvo. Até 1 contato guardado.' })).toHaveTextContent(/1.*grupo salvo.*1.*contato guardado/);
    expect(lite.getByText('1 leitura de grupo por dia')).toBeInTheDocument();
    expect(lite.getByText(t.limits.autoRefresh)).toBeInTheDocument();

    const pro = card('SAVER_PRO');
    // Só um dos dois ilimitado: cada limite no seu lado, sem "Ilimitado" valendo para os dois.
    expect(pro.getByRole('group', { name: 'Até 70 grupos salvos. Contatos guardados ilimitados.' })).toHaveTextContent(/70.*grupos salvos.*Ilimitado.*contatos guardados/);
    expect(pro.queryByText(t.headline.unlimitedLabel)).toBeNull();
    expect(pro.getByText('3 números de WhatsApp')).toBeInTheDocument();
    expect(pro.getByText(t.limits.noAutoRefresh)).toBeInTheDocument();
    expect(pro.queryByText(t.limits.scans(100))).toBeNull();

    const max = card('SAVER_MAX');
    expect(max.getByRole('group', { name: 'Até 900 grupos salvos. Até 2.000.000 contatos guardados.' })).toHaveTextContent(/900.*2 milhões/);
    expect(max.queryByText(t.headline.unlimited)).toBeNull();
    expect(max.getByText('Nenhuma leitura de grupo por dia')).toBeInTheDocument();
    // Sem número de WhatsApp gravado, vale o do catálogo; e o MAX limitado não promete "sem limite".
    expect(max.getByText(t.limits.sessions(2))).toBeInTheDocument();
    expect(max.getByText(/Ideal para quem cuida de muitos grupos/)).toBeInTheDocument();
    // Preço segue do catálogo do painel.
    expect(norm(document.body.textContent ?? '')).toContain(norm(t.card.annualOptions(32.9, 318.45)));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['light', 'dark'] as const)('leitura que falha: a vitrine fica com o catálogo e não mostra erro (%s)', async (mode) => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    saver.getPlans.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403, code: 'SAVER_UNAVAILABLE' }));
    page(mode);
    await waitFor(() => expect(saver.getPlans).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(card('SAVER_LITE').getByRole('group', { name: `${t.limits.groups(10)}. ${t.limits.contacts(10_000)}.` })).toBeInTheDocument();
    expect(card('SAVER_PRO').getByText(t.limits.scans(100))).toBeInTheDocument();
    expect(card('SAVER_MAX').getByText(t.headline.unlimitedLabel)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Forbidden|erro|tente novamente/i);
  });

  it('plano fora do contrato na resposta fica com o catálogo; os demais acompanham a API', async () => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    saver.getPlans.mockResolvedValue([{ ...LIVE[0], groups: 'muitos' }, LIVE[1]]);
    page();
    await waitFor(() => expect(card('SAVER_PRO').getByText(t.limits.scans(120))).toBeInTheDocument());
    expect(card('SAVER_LITE').getByText(t.limits.scans(20))).toBeInTheDocument();
    expect(card('SAVER_MAX').getByText(t.limits.scans(500))).toBeInTheDocument();
  });
});

describe('SaverPlansPage', () => {
  it.each(['light', 'dark'] as const)('anual é o padrão: parcela, à vista, "cobrado anualmente" e economia por mês (%s)', (mode) => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    page(mode);
    expect(screen.getAllByRole('heading', { level: 2 }).slice(0, 3).map((h) => h.textContent)).toEqual(['LITE', 'PRO', 'MAX']);
    const text = norm(document.body.textContent ?? '');
    for (const [x12, cash] of [[23.9, 231.38], [32.9, 318.45], [39.9, 386.3]] as const) {
      expect(text).toContain(norm(formatPrice(x12)));
      expect(text).toContain(norm(t.card.annualOptions(x12, cash)));
    }
    expect(screen.getAllByText(shared.card.billedAnnually)).toHaveLength(3);
    for (const v of [6, 7, 10]) expect(text).toContain(norm(shared.card.savingsPerMonth(formatPrice(v))));
    expect(screen.getByRole('button', { name: new RegExp(shared.period.annual) })).toHaveTextContent('até −20%');
    // Sem preço "de" riscado: o Saver não tem preço anterior
    expect(screen.queryByText(/^de\s/)).toBeNull();
  });

  it.each(['light', 'dark'] as const)('herói diz o que o Saver entrega, mostra as 3 etapas, a nuvem e o selo de 7 dias (%s)', (mode) => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    page(mode);
    expect(screen.getByRole('heading', { name: t.hero.title })).toBeInTheDocument();
    expect(screen.getByText(t.hero.lead)).toBeInTheDocument();
    const flow = within(screen.getByRole('list', { name: t.hero.flowLabel }));
    expect(flow.getAllByRole('listitem').map((li) => li.textContent)).toEqual([...t.hero.flow]);
    const cloud = within(screen.getByTestId('saver-cloud'));
    expect(cloud.getByText(t.hero.cloud)).toBeVisible();
    expect(cloud.getByText(t.hero.cloudDetail)).toBeVisible();
    expect(screen.getAllByRole('img', { name: shared.guarantee.aria, hidden: true }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('heading', { name: shared.guarantee.title })).toBeInTheDocument();
    expect(screen.getByText(shared.guarantee.body)).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('cartões destacam grupos e contatos, com "Ilimitado" no MAX e os demais limites do catálogo (%s)', (mode) => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    page(mode);
    const card = (slug: string) => document.querySelector<HTMLElement>(`[data-plan="${slug}"]`)!;
    const lite = within(card('SAVER_LITE'));
    expect(lite.getByRole('group', { name: `${t.limits.groups(10)}. ${t.limits.contacts(10_000)}.` })).toHaveTextContent(/10.*grupos salvos.*10 mil.*contatos guardados/);
    expect(lite.getByText(t.limits.scans(20))).toBeInTheDocument();
    expect(lite.getByText(t.limits.sessions(1))).toBeInTheDocument();
    expect(lite.getByText(t.limits.noAutoRefresh)).toBeInTheDocument();
    const pro = within(card('SAVER_PRO'));
    expect(pro.getByRole('group', { name: /50 grupos salvos.*50\.000 contatos/ })).toHaveTextContent(/50.*50 mil/);
    expect(pro.getByText(t.limits.autoRefresh)).toBeInTheDocument();
    expect(pro.getByText(shared.card.recommended)).toBeInTheDocument();
    const max = within(card('SAVER_MAX'));
    expect(max.getByRole('group', { name: `${t.limits.groups(null)}. ${t.limits.contacts(null)}.` })).toHaveTextContent(t.headline.unlimited);
    expect(max.getByText(t.limits.scans(500))).toBeInTheDocument();
    expect(max.getByText(t.limits.sessions(2))).toBeInTheDocument();
    expect(screen.getAllByText(t.limits.cloud)).toHaveLength(3);
  });

  it.each(['light', 'dark'] as const)('ressalvas ficam visíveis sem abrir nada; diferenciais, passos e confiança aparecem (%s)', (mode) => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    page(mode);
    expect(screen.getByRole('heading', { name: shared.notice.title })).toBeInTheDocument();
    for (const text of [t.hiddenNumber.body, t.notice.delivery, t.notice.responsibility]) expect(screen.getByText(text)).toBeVisible();
    expect(screen.getByRole('heading', { name: t.highlights.title })).toBeInTheDocument();
    for (const item of Object.values(t.highlights.items)) expect(screen.getByRole('heading', { name: item.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: t.steps.title })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Passo \d$/ })).toHaveLength(3);
    for (const label of [shared.trust.securePayment, shared.trust.cancelAnytime, shared.trust.humanSupport, shared.trust.guarantee]) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(t.footnote)).toBeInTheDocument();
  });

  it('mensal troca os preços, tira a economia, mostra quanto sai no anual e o período persiste', async () => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    const user = userEvent.setup();
    const first = page();
    await user.click(screen.getByRole('button', { name: shared.period.monthly }));
    const text = norm(document.body.textContent ?? '');
    for (const v of [29.9, 39.9, 49.9]) expect(text).toContain(norm(formatPrice(v)));
    expect(screen.getAllByText(shared.card.billedMonthly)).toHaveLength(3);
    expect(text).toContain(norm(t.card.annualTeaser(23.9)));
    expect(screen.queryByText(/^economize/)).toBeNull();
    first.unmount();
    page();
    expect(screen.getByRole('button', { name: shared.period.monthly })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pergunta aberta mostra a resposta, fecha a anterior e sobrevive a recarregar', async () => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    const user = userEvent.setup();
    const first = page();
    const [q1, q2] = t.faq.items;
    const b1 = screen.getByRole('button', { name: q1.question });
    expect(b1).toHaveAttribute('aria-expanded', 'false');
    await user.click(b1);
    expect(b1).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(q1.answer)).toBeVisible();
    b1.focus();
    await user.keyboard('{Tab}{Enter}');
    expect(screen.getByRole('button', { name: q2.question })).toHaveAttribute('aria-expanded', 'true');
    expect(b1).toHaveAttribute('aria-expanded', 'false');
    first.unmount();
    page();
    expect(screen.getByRole('button', { name: q2.question })).toHaveAttribute('aria-expanded', 'true');
  });

  it('explicação de um limite: Tooltip no ícone, alcançável por teclado', async () => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    const user = userEvent.setup();
    page();
    const hint = within(document.querySelector<HTMLElement>('[data-plan="SAVER_LITE"]')!).getByRole('img', { name: t.limits.scansHint });
    expect(hint).toHaveAttribute('tabindex', '0');
    await user.hover(hint);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(t.limits.scansHint);
  });

  it('plano atual marcado, sem botão de assinar nele e sem "Mais escolhido" duplicado', async () => {
    sub.getSubscription.mockResolvedValue(withSaver('SAVER_PRO'));
    page();
    await waitFor(() => expect(document.querySelector('[data-current="true"]')?.getAttribute('data-plan')).toBe('SAVER_PRO'));
    expect(screen.getByText(t.card.current)).toBeInTheDocument();
    expect(screen.getByText(t.card.currentCta)).toBeInTheDocument();
    expect(screen.queryByText(shared.card.recommended)).toBeNull();
    expect(screen.getAllByRole('link', { name: /^Assinar / })).toHaveLength(2);
  });

  it('botão de assinar usa o link de redirecionamento do plano e do período', async () => {
    sub.getSubscription.mockResolvedValue(withSaver(null));
    const user = userEvent.setup();
    page();
    const lite = await screen.findByRole('link', { name: new RegExp(`^${shared.card.cta('LITE')}`) });
    expect(lite.getAttribute('href')).toBe('/redirect/saver-lite-anual');
    expect(lite.getAttribute('target')).toBe('_blank');
    expect(lite.getAttribute('rel')).toBe('noopener noreferrer');
    await user.click(screen.getByRole('button', { name: shared.period.monthly }));
    expect(screen.getByRole('link', { name: new RegExp(`^${shared.card.cta('MAX')}`) }).getAttribute('href')).toBe('/redirect/saver-max-mensal');
  });

  it('operador vê a orientação no lugar do botão; falha da assinatura não quebra', async () => {
    tenant.value = { activeTenantId: 't1', tenants: [{ id: 't1', role: 'OPERATOR' }] };
    sub.getSubscription.mockRejectedValue(new Error('x'));
    page();
    expect(screen.getAllByText(t.card.operatorHint)).toHaveLength(3);
    expect(screen.queryByRole('link', { name: /^Assinar / })).toBeNull();
  });

  it('super admin sem papel na conta vê os botões, não a orientação do operador', async () => {
    auth.user.isSuperAdmin = true;
    tenant.value = { activeTenantId: 't1', tenants: [] };
    sub.getSubscription.mockResolvedValue(withSaver(null));
    page();
    expect(screen.queryByText(t.card.operatorHint)).toBeNull();
    expect(screen.getAllByRole('link', { name: /^Assinar / })).toHaveLength(3);
  });
});
