import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrivacyProvider } from '@/features/privacy';
import { renderWithTheme } from '@/test/renderWithTheme';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { exchangeMap, mapLink, mapNode } from '../../map/mapFixtures';
import type { WarmerAdminNumber, WarmerExchangeMap } from '../../types';
import MapTab from './MapTab';

const nodes = [
  mapNode('a', { sessionName: 'Vendas' }),
  mapNode('b', { sessionName: 'Suporte', tenantId: 't2', tenantName: 'Ateliê' }),
  mapNode('c', { sessionName: 'Reserva', state: 'RESTRICTED', restriction: { signal: 'SEND_REJECTED', detectedAt: '2026-12-03T12:00:00.000Z' } }),
];
const map = exchangeMap(nodes, [mapLink('a', 'b', 20, 4), mapLink('a', 'c', 5, 6)]);

function open(data: WarmerExchangeMap = map, mode: 'light' | 'dark' = 'light') {
  const read = vi.spyOn(adminWarmerService, 'getMap').mockResolvedValue(data);
  const view = renderWithTheme(<PrivacyProvider><MemoryRouter><MapTab /></MemoryRouter></PrivacyProvider>, mode);
  return { read, ...view };
}

const wheel = () => screen.findByRole('group', { name: /^Roda de trocas/ });

describe('MapTab', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it.each(['light', 'dark'] as const)('resume em uma frase e mostra um ponto por número (%s)', async (mode) => {
    open(map, mode);
    expect(await screen.findByRole('heading', { level: 2 })).toHaveTextContent('3 números, 2 de 3 pares já conversaram (66,7 %). Falta 1.');
    expect(within(await wheel()).getAllByRole('button')).toHaveLength(3);
    expect(within(await wheel()).getByRole('button', { name: /^Reserva, conta Loja Um\. Possível restrição\. Enviou 6, recebeu 5\. Conversou com 1 de 2\./ })).toBeInTheDocument();
  });

  it('teclado: setas passam por todos os pontos, Enter fixa e Esc solta', async () => {
    const user = userEvent.setup();
    open();
    const points = within(await wheel()).getAllByRole('button');
    expect(points.filter((p) => p.getAttribute('tabindex') === '0')).toHaveLength(1);
    act(() => points[0].focus());
    await user.keyboard('{ArrowRight}');
    expect(points[1]).toHaveFocus();
    expect(screen.getByRole('region', { name: 'Número destacado' })).toHaveTextContent('Reserva');
    await user.keyboard('{Enter}');
    expect(points[1]).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(points[1]).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(points[2]).toHaveFocus();
  });

  it('clique fixa o cartão com o estado, a restrição e o caminho para o número', async () => {
    const user = userEvent.setup();
    open();
    await user.click(within(await wheel()).getByRole('button', { name: /^Reserva/ }));
    const card = screen.getByRole('region', { name: 'Número destacado' });
    expect(within(card).getByText(/^Envios recusados, desde/)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Abrir número' })).toHaveAttribute('href', '/admin/warmer/numbers?numberId=c');
    await user.click(within(card).getByRole('button', { name: 'Tirar destaque' }));
    expect(await screen.findByRole('region', { name: 'O que olhar primeiro' })).toBeInTheDocument();
  });

  it('a lista diz qual par falta e por quê, e qual está desequilibrado', async () => {
    open();
    const panel = await screen.findByRole('region', { name: 'O que olhar primeiro' });
    expect(within(panel).getByText('Falta conversar (1 par)')).toBeInTheDocument();
    expect(within(panel).getByText('Reserva: possível restrição')).toBeInTheDocument();
    expect(within(panel).getByText('Vendas enviou 20 e recebeu 4')).toBeInTheDocument();
  });

  it('a matriz tem cabeçalhos, valor em texto e os mesmos totais do resumo', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Matriz' }));
    const table = screen.getByRole('table', { name: /^Mensagens enviadas de cada número/ });
    const row = within(table).getByRole('row', { name: /Vendas Loja Um/ });
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['20', '5', 'o próprio número', '25']);
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(expect.arrayContaining(['Ateliê', 'Loja Um']));
    expect(within(table).getByRole('row', { name: /Total para ele/ })).toHaveTextContent(/35$/);
    expect(map.totals.sent).toBe(35);
  });

  it('guarda a forma de ver e o período, e relê ao trocar de período', async () => {
    const user = userEvent.setup();
    const { read, unmount } = open();
    await user.click(await screen.findByRole('button', { name: 'Matriz' }));
    await user.click(screen.getByRole('button', { name: 'Últimos 30 dias' }));
    expect(read).toHaveBeenLastCalledWith('30d', null);
    unmount();
    open();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(read).toHaveBeenLastCalledWith('30d', null);
  });

  it('atualizar mantém os pontos na tela e o foco', async () => {
    const user = userEvent.setup();
    const { read } = open();
    const point = within(await wheel()).getAllByRole('button')[0];
    await user.click(point);
    point.focus();
    read.mockResolvedValue(exchangeMap([...nodes].reverse(), [mapLink('a', 'b', 30, 9)]));
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByText(/1 de 3 pares/)).toBeInTheDocument();
    expect(point).toBeInTheDocument();
    expect(point).toHaveFocus();
  });

  it('número fora do desenho é achado no servidor e vira recorte', async () => {
    const user = userEvent.setup();
    const { read } = open({ ...map, hiddenNodes: 4 });
    vi.spyOn(adminWarmerService, 'listNumbers').mockResolvedValue({
      items: [{ id: 'z', sessionName: 'Escondido', tenantName: 'Loja Nove', phone: '5511900000000' } as WarmerAdminNumber], nextCursor: null,
    });
    expect(await screen.findByText(/4 ficaram de fora/)).toBeInTheDocument();
    await user.type(screen.getByRole('combobox', { name: 'Destacar um número' }), 'escond');
    read.mockResolvedValue({ ...map, focus: 'z' });
    await user.click(await screen.findByRole('option', { name: /Escondido/ }));
    expect(read).toHaveBeenLastCalledWith('7d', 'z');
    await user.click(await screen.findByRole('button', { name: 'Ver todos' }));
    expect(read).toHaveBeenLastCalledWith('7d', null);
  });

  it('sem número explica o próximo passo; sem mensagem aponta o motor', async () => {
    const { unmount } = open(exchangeMap([], []));
    expect(await screen.findByText('Nenhum número no aquecimento ainda')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Liberar conta' })).toHaveAttribute('href', '/admin/warmer/numbers?release=1');
    unmount();
    open(exchangeMap(nodes, []));
    expect(await screen.findByRole('link', { name: 'Ver estado do motor' })).toHaveAttribute('href', '/admin/warmer/overview');
  });

  it('com a privacidade ligada, conta, sessão e telefone saem borrados', async () => {
    localStorage.setItem('privacy.blur', JSON.stringify(['warmerAdmin.tenantName', 'warmerAdmin.phone']));
    const user = userEvent.setup();
    open();
    await user.click(within(await wheel()).getByRole('button', { name: /^Vendas/ }));
    const card = screen.getByRole('region', { name: 'Número destacado' });
    for (const text of ['Vendas', 'Loja Um', '+55 (11) 99999-0000']) {
      expect(within(card).getAllByText(text)[0].closest('[data-blurred]')).not.toBeNull();
    }
  });
});
