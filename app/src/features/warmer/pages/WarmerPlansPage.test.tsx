import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { formatPrice } from '@/features/plans/strings';
import { SUPPORT_CHAT_PATH } from '@/features/platformLinks/links';

const sub = vi.hoisted(() => ({ getSubscription: vi.fn() }));
const tenant = vi.hoisted(() => ({ value: { activeTenantId: 't1', tenants: [{ id: 't1', role: 'ADMIN' }] } }));
vi.mock('@/services/subscription.service', () => ({ subscriptionService: sub }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => tenant.value }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', isSuperAdmin: false } }) }));

import { WarmerPlansPage } from './WarmerPlansPage';
import { WARMER_PLAN_CATALOG } from '../plans/catalog';
import { WarmerPlanCard } from '../plans/WarmerPlanCard';
import { warmerPlansStrings as t } from '../plans/strings';

const page = (mode: 'light' | 'dark' = 'light') =>
  renderWithTheme(<MemoryRouter><WarmerPlansPage /></MemoryRouter>, mode);
const bodyText = () => document.body.textContent ?? '';

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  tenant.value = { activeTenantId: 't1', tenants: [{ id: 't1', role: 'ADMIN' }] };
  sub.getSubscription.mockResolvedValue({ products: [] });
});

describe('WarmerPlansPage', () => {
  it.each(['light', 'dark'] as const)('anual é o padrão, com equivalente por mês e total do ano visíveis (%s)', (mode) => {
    page(mode);
    for (const v of [19.91, 89.5, 223.5]) expect(bodyText()).toContain(formatPrice(v));
    for (const v of [238.9, 1074, 2682]) expect(bodyText()).toContain(t.card.annualBilled(v));
    expect(screen.getByText(t.notice.title)).toBeInTheDocument();
  });

  it('mensal troca os preços e o período persiste', async () => {
    const first = page();
    await userEvent.click(screen.getByRole('button', { name: t.period.monthly }));
    for (const v of [29.9, 119, 299]) expect(bodyText()).toContain(formatPrice(v));
    expect(bodyText()).not.toContain(t.card.annualBilled(238.9));
    first.unmount();
    page();
    expect(screen.getByRole('button', { name: t.period.monthly })).toHaveAttribute('aria-pressed', 'true');
  });

  it('número extra mostra o preço e leva ao suporte', () => {
    page();
    expect(bodyText()).toContain(t.extra.body(24.9));
    expect(screen.getByRole('link', { name: t.extra.cta })).toHaveAttribute('href', SUPPORT_CHAT_PATH);
  });

  it('venda fechada: botão "Em breve" desabilitado e nenhum link de compra', () => {
    page();
    const soon = screen.getAllByRole('button', { name: t.card.soon });
    expect(soon).toHaveLength(3);
    for (const b of soon) expect(b).toBeDisabled();
    expect(screen.queryByRole('link', { name: /^Assinar / })).toBeNull();
  });

  it('plano atual em destaque', async () => {
    sub.getSubscription.mockResolvedValue({ products: [{ product: 'WARMER', planSlug: 'WARMER_PRO' }] });
    page();
    await waitFor(() => expect(document.querySelector('[data-current="true"]')).toHaveAttribute('data-plan', 'WARMER_PRO'));
    expect(screen.getByRole('button', { name: t.card.currentCta })).toBeDisabled();
  });

  it('operador vê a orientação; falha da assinatura não quebra', () => {
    tenant.value = { activeTenantId: 't1', tenants: [{ id: 't1', role: 'OPERATOR' }] };
    sub.getSubscription.mockRejectedValue(new Error('x'));
    page();
    expect(screen.getAllByText(t.card.operatorHint)).toHaveLength(3);
    expect(screen.queryByRole('link', { name: t.extra.cta })).toBeNull();
  });
});

describe('WarmerPlanCard', () => {
  it('venda aberta: botão usa o link de redirecionamento do plano e do período, em nova aba', () => {
    renderWithTheme(<WarmerPlanCard plan={WARMER_PLAN_CATALOG[1]} period="annual" current={false} canSubscribe checkoutEnabled />);
    const link = screen.getByRole('link', { name: t.card.cta('PRO') });
    expect(link).toHaveAttribute('href', '/redirect/warmer-pro-anual');
    expect(link).toHaveAttribute('target', '_blank');
  });
});
