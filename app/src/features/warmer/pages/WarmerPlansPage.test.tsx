import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { formatPrice } from '@/features/plans/strings';
import { SUPPORT_CHAT_PATH } from '@/features/platformLinks/links';

const sub = vi.hoisted(() => ({ getSubscription: vi.fn() }));
const warmer = vi.hoisted(() => ({ getPlans: vi.fn() }));
vi.mock('@/services/warmer.service', () => ({ warmerService: warmer }));
const tenant = vi.hoisted(() => ({ value: { activeTenantId: 't1', tenants: [{ id: 't1', role: 'ADMIN' }] } }));
vi.mock('@/services/subscription.service', () => ({ subscriptionService: sub }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => tenant.value }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', isSuperAdmin: false } }) }));

import { WarmerPlansPage } from './WarmerPlansPage';
import { planShowcaseStrings as shared, resetShowcaseLimitsCache } from '@/components/planShowcase';
import { warmerPlansStrings as t } from '../plans/strings';

const page = (mode: 'light' | 'dark' = 'light') =>
  renderWithTheme(<MemoryRouter><WarmerPlansPage /></MemoryRouter>, mode);
const bodyText = () => document.body.textContent ?? '';

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  tenant.value = { activeTenantId: 't1', tenants: [{ id: 't1', role: 'ADMIN' }] };
  sub.getSubscription.mockResolvedValue({ products: [] });
  resetShowcaseLimitsCache();
  // Padrão dos testes: leitura dos limites indisponível, a vitrine segue com o catálogo.
  warmer.getPlans.mockRejectedValue(new Error('offline'));
});

const card = (slug: string) => within(document.querySelector<HTMLElement>(`[data-plan="${slug}"]`)!);

describe('WarmerPlansPage: limite gravado dos planos', () => {
  it.each(['light', 'dark'] as const)('mostra a quantidade gravada no lugar da do catálogo, com singular, plural e zero (%s)', async (mode) => {
    warmer.getPlans.mockResolvedValue([{ planSlug: 'WARMER_LITE', numbers: 3 }, { planSlug: 'WARMER_PRO', numbers: 1 }, { planSlug: 'WARMER_MAX', numbers: 0 }]);
    page(mode);
    // Antes da resposta, o catálogo: nada de esqueleto nem cartão vazio.
    expect(card('WARMER_PRO').getByRole('group', { name: t.card.numbersAria(5) })).toBeInTheDocument();
    await waitFor(() => expect(card('WARMER_PRO').getByRole('group', { name: '1 número aquecendo' })).toBeInTheDocument());
    expect(card('WARMER_PRO').getByRole('group', { name: '1 número aquecendo' })).toHaveTextContent(/^1número aquecendo$/);
    expect(card('WARMER_LITE').getByRole('group', { name: 'Até 3 números aquecendo ao mesmo tempo' })).toHaveTextContent(/^3números aquecendo ao mesmo tempo$/);
    expect(card('WARMER_MAX').getByRole('group', { name: 'Nenhum número aquecendo' })).toHaveTextContent(/^0números/);
    expect(screen.queryByRole('group', { name: t.card.numbersAria(15) })).toBeNull();
    // Preço segue do catálogo do painel.
    expect(bodyText()).toContain(t.card.annualOptions(89.9, 870.4));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['light', 'dark'] as const)('leitura que falha: a vitrine fica com o catálogo e não mostra erro (%s)', async (mode) => {
    warmer.getPlans.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404, code: 'WARMER_UNAVAILABLE' }));
    page(mode);
    await waitFor(() => expect(warmer.getPlans).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    for (const [slug, n] of [['WARMER_LITE', 1], ['WARMER_PRO', 5], ['WARMER_MAX', 15]] as const) {
      expect(card(slug).getByRole('group', { name: t.card.numbersAria(n) })).toHaveTextContent(String(n));
    }
    expect(screen.queryByRole('alert')).toBeNull();
    expect(bodyText()).not.toMatch(/Not found|erro|tente novamente/i);
  });
});

describe('WarmerPlansPage', () => {
  it.each(['light', 'dark'] as const)('anual é o padrão: parcela, à vista, "cobrado anualmente" e economia por mês (%s)', (mode) => {
    page(mode);
    for (const [x12, cash] of [[19.9, 192.67], [89.9, 870.4], [223.5, 2163.9]] as const) {
      expect(bodyText()).toContain(formatPrice(x12));
      expect(bodyText()).toContain(t.card.annualOptions(x12, cash));
    }
    expect(screen.getAllByText(shared.card.billedAnnually)).toHaveLength(3);
    // `formatPrice` usa espaço não separável: compara pelo texto da página, não por `getByText`
    for (const v of [10, 29.1, 75.5]) expect(bodyText()).toContain(shared.card.savingsPerMonth(formatPrice(v)));
    expect(screen.getByRole('button', { name: new RegExp(shared.period.annual) })).toHaveTextContent('até −33%');
    // Sem preço "de" riscado: o Aquecedor não tem preço anterior
    expect(screen.queryByText(/^de\s/)).toBeNull();
  });

  it.each(['light', 'dark'] as const)('herói diz que funciona com o computador desligado e mostra o selo de 7 dias (%s)', (mode) => {
    page(mode);
    expect(screen.getByRole('heading', { name: t.hero.title })).toBeInTheDocument();
    const cloud = within(screen.getByRole('list', { name: t.hero.cloudLabel }));
    expect(cloud.getAllByRole('listitem').map((li) => li.textContent)).toEqual([...t.hero.cloud]);
    // Selo no herói e no cartão da garantia, com a mesma promessa da vitrine de Afiliados
    expect(screen.getAllByRole('img', { name: shared.guarantee.aria, hidden: true }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('heading', { name: shared.guarantee.title })).toBeInTheDocument();
    expect(screen.getByText(shared.guarantee.body)).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('avisos honestos ficam visíveis sem abrir nada (%s)', (mode) => {
    page(mode);
    expect(screen.getByRole('heading', { name: t.notice.title })).toBeInTheDocument();
    expect(screen.getByText(t.notice.body)).toBeVisible();
    expect(screen.getByText(t.notice.visibility)).toBeVisible();
    expect(bodyText().toLowerCase()).not.toMatch(/banid|celular desligado/);
  });

  it('PRO leva "Mais escolhido"; diferenciais e os três passos aparecem', () => {
    page();
    const pro = within(document.querySelector('[data-plan="WARMER_PRO"]') as HTMLElement);
    expect(pro.getByText(shared.card.recommended)).toBeInTheDocument();
    expect(screen.getAllByText(shared.card.recommended)).toHaveLength(1);
    for (const item of Object.values(t.highlights.items)) expect(screen.getByRole('heading', { name: item.title })).toBeInTheDocument();
    const steps = within(screen.getByRole('region', { name: t.steps.title })).getAllByRole('listitem');
    expect(steps.map((li) => within(li).getByRole('heading').textContent)).toEqual(t.steps.items.map((s) => s.title));
  });

  it('mensal troca os preços, tira a economia e o período persiste', async () => {
    const first = page();
    await userEvent.click(screen.getByRole('button', { name: shared.period.monthly }));
    for (const v of [29.9, 119, 299]) expect(bodyText()).toContain(formatPrice(v));
    expect(bodyText()).not.toContain(t.card.annualOptions(19.9, 192.67));
    expect(screen.getAllByText(shared.card.billedMonthly)).toHaveLength(3);
    expect(screen.queryByText(/^economize /)).toBeNull();
    expect(bodyText()).toContain(t.card.annualTeaser(19.9));
    first.unmount();
    page();
    expect(screen.getByRole('button', { name: shared.period.monthly })).toHaveAttribute('aria-pressed', 'true');
  });

  it('FAQ abre uma resposta por vez, pelo teclado, e a aberta sobrevive a reload', async () => {
    const first = page();
    const [q1, q2] = t.faq.items;
    const b1 = screen.getByRole('button', { name: q1.question });
    expect(b1).toHaveAttribute('aria-expanded', 'false');
    b1.focus();
    await userEvent.keyboard('{Enter}');
    expect(b1).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(q1.answer)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: q2.question }));
    expect(b1).toHaveAttribute('aria-expanded', 'false');
    first.unmount();
    page();
    expect(screen.getByRole('button', { name: q2.question })).toHaveAttribute('aria-expanded', 'true');
    expect(t.faq.items).toHaveLength(5);
  });

  it('número extra mostra o preço e leva ao suporte', () => {
    page();
    expect(bodyText()).toContain(t.extra.body(24.9));
    expect(screen.getByRole('link', { name: t.extra.cta })).toHaveAttribute('href', SUPPORT_CHAT_PATH);
  });

  it('botão de assinar usa o link de redirecionamento do plano e do período, em nova aba', async () => {
    page();
    const link = screen.getByRole('link', { name: shared.card.cta('PRO') });
    expect(link).toHaveAttribute('href', '/redirect/warmer-pro-anual');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await userEvent.click(screen.getByRole('button', { name: shared.period.monthly }));
    expect(screen.getByRole('link', { name: shared.card.cta('LITE') })).toHaveAttribute('href', '/redirect/warmer-lite-mensal');
  });

  it('plano atual em destaque, sem o selo de mais escolhido nele', async () => {
    sub.getSubscription.mockResolvedValue({ products: [{ product: 'WARMER', planSlug: 'WARMER_PRO' }] });
    page();
    await waitFor(() => expect(document.querySelector('[data-current="true"]')).toHaveAttribute('data-plan', 'WARMER_PRO'));
    expect(screen.getByRole('button', { name: t.card.currentCta })).toBeDisabled();
    expect(screen.getByText(t.card.current)).toBeInTheDocument();
    expect(screen.queryByText(shared.card.recommended)).toBeNull();
    expect(screen.queryByRole('link', { name: shared.card.cta('PRO') })).toBeNull();
  });

  it('operador vê a orientação; falha da assinatura não quebra', () => {
    tenant.value = { activeTenantId: 't1', tenants: [{ id: 't1', role: 'OPERATOR' }] };
    sub.getSubscription.mockRejectedValue(new Error('x'));
    page();
    expect(screen.getAllByText(t.card.operatorHint)).toHaveLength(3);
    expect(screen.queryByRole('link', { name: /^Assinar / })).toBeNull();
    expect(screen.queryByRole('link', { name: t.extra.cta })).toBeNull();
  });
});
