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
  it.each(['light', 'dark'] as const)('anual é o padrão, com parcela em 12x e valor à vista visíveis (%s)', (mode) => {
    page(mode);
    for (const v of [19.9, 89.9, 223.5]) expect(bodyText()).toContain(formatPrice(v));
    for (const [x12, cash] of [[19.9, 192.67], [89.9, 870.4], [223.5, 2163.9]]) expect(bodyText()).toContain(t.card.annualBilled(x12, cash));
    expect(t.card.annualBilled(19.9, 192.67)).toMatch(/^Cobrado anualmente: 12x de/);
    expect(screen.getByText(t.notice.title)).toBeInTheDocument();
  });

  it('mensal troca os preços e o período persiste', async () => {
    const first = page();
    await userEvent.click(screen.getByRole('button', { name: t.period.monthly }));
    for (const v of [29.9, 119, 299]) expect(bodyText()).toContain(formatPrice(v));
    expect(bodyText()).not.toContain(t.card.annualBilled(19.9, 192.67));
    first.unmount();
    page();
    expect(screen.getByRole('button', { name: t.period.monthly })).toHaveAttribute('aria-pressed', 'true');
  });

  it('número extra mostra o preço e leva ao suporte', () => {
    page();
    expect(bodyText()).toContain(t.extra.body(24.9));
    expect(screen.getByRole('link', { name: t.extra.cta })).toHaveAttribute('href', SUPPORT_CHAT_PATH);
  });

  it('botão de assinar usa o link de redirecionamento do plano e do período, em nova aba', async () => {
    page();
    const link = screen.getByRole('link', { name: t.card.cta('PRO') });
    expect(link).toHaveAttribute('href', '/redirect/warmer-pro-anual');
    expect(link).toHaveAttribute('target', '_blank');
    await userEvent.click(screen.getByRole('button', { name: t.period.monthly }));
    expect(screen.getByRole('link', { name: t.card.cta('LITE') })).toHaveAttribute('href', '/redirect/warmer-lite-mensal');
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
    expect(screen.queryByRole('link', { name: /^Assinar / })).toBeNull();
    expect(screen.queryByRole('link', { name: t.extra.cta })).toBeNull();
  });
});
