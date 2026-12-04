import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { PrivacyProvider } from '@/features/privacy';

const svc = vi.hoisted(() => ({ listExchanges: vi.fn(), getExchange: vi.fn() }));
vi.mock('@/services/adminWarmer.service', () => ({ adminWarmerService: svc }));

import ExchangesTab from './ExchangesTab';
import { exchangeSeconds, toExchangeQuery } from '../exchangeRules';
import { warmerExchangesPath } from '../paths';
import { exchangeErrorText, warmerExchangesStrings as s } from '../strings/exchanges';
import { formatTime } from '../tabFormat';
import { exchange } from '../testFixtures';
import type { WarmerExchangeMessage } from '../types';

const tab = (path = '/admin/warmer/exchanges') =>
  renderWithTheme(<PrivacyProvider><MemoryRouter initialEntries={[path]}><ExchangesTab /></MemoryRouter></PrivacyProvider>);

const message = (over: Partial<WarmerExchangeMessage>): WarmerExchangeMessage => ({
  id: 'm0', turn: 0, senderId: 'n1', recipientId: 'n2', kind: 'TEXT', body: 'Oi, tudo bem?', status: 'SENT',
  dueAt: '2026-12-03T15:00:05.000Z', sentAt: '2026-12-03T15:00:09.000Z', deliveredAt: '2026-12-03T15:00:10.000Z',
  receivedAt: '2026-12-03T15:00:11.000Z', readAt: null, errorCode: null, ...over,
});

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  svc.listExchanges.mockResolvedValue({ items: [exchange()], nextCursor: null });
  svc.getExchange.mockResolvedValue({
    ...exchange({ status: 'ABORTED', abortReason: 'SEND_FAILED' }),
    messages: [
      message({}),
      message({ id: 'm1', turn: 1, senderId: 'n2', recipientId: 'n1', kind: 'IMAGE', body: null, status: 'FAILED', sentAt: null, deliveredAt: null, receivedAt: null, errorCode: 'ENGINE_RATE_LIMITED' }),
    ],
  });
});

describe('ExchangesTab', () => {
  it('mostra a conversa em linha do tempo, com horários e erro explicado', async () => {
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('button', { name: s.list.open }));
    const timeline = within(await screen.findByRole('list', { name: s.detail.timeline }));
    const [first, second] = timeline.getAllByRole('listitem');
    expect(within(first!).getByText('Oi, tudo bem?')).toBeInTheDocument();
    expect(within(first!).getByText(formatTime('2026-12-03T15:00:11.000Z')!)).toBeInTheDocument();
    expect(within(first!).queryByText(s.detail.times.read)).not.toBeInTheDocument();
    expect(within(second!).getByText(s.kinds.IMAGE)).toBeInTheDocument();
    expect(within(second!).getByText(s.errors.ENGINE_RATE_LIMITED!)).toBeInTheDocument();
    expect(screen.getByText(s.abortReasons.SEND_FAILED)).toBeInTheDocument();
  });

  it('borra o texto das mensagens pela flag própria', async () => {
    window.localStorage.setItem('privacy.blur', JSON.stringify(['warmerAdmin.messageText']));
    tab('/admin/warmer/exchanges?exchangeId=e1');
    expect((await screen.findByText('Oi, tudo bem?')).closest('[data-blurred]')).not.toBeNull();
  });

  it('link do mapa vira filtro e sai pelo chip', async () => {
    const user = userEvent.setup();
    tab(warmerExchangesPath('n1'));
    await waitFor(() => expect(svc.listExchanges).toHaveBeenCalledWith({ status: '', numberId: 'n1', from: '', to: '' }, null));
    (await screen.findByText(new RegExp(s.filters.number))).closest<HTMLElement>('.MuiChip-root')!.focus();
    await user.keyboard('{Backspace}');
    await waitFor(() => expect(svc.listExchanges).toHaveBeenLastCalledWith({ status: '', numberId: '', from: '', to: '' }, null));
  });

  it('conversa apagada pelo prazo de guarda explica em vez de dar erro', async () => {
    svc.getExchange.mockRejectedValue({ status: 404, code: 'NOT_FOUND' });
    tab('/admin/warmer/exchanges?exchangeId=e1');
    expect(await screen.findByText(s.detail.gone)).toBeInTheDocument();
  });
});

describe('regras das trocas', () => {
  it('período vai em ISO e some quando está invertido', () => {
    const from = '2026-12-03T10:00';
    expect(toExchangeQuery({ status: '', from, to: '' }, null).from).toBe(new Date(from).toISOString());
    expect(toExchangeQuery({ status: 'DONE', from, to: '2026-12-01T10:00' }, 'n1')).toEqual({ status: 'DONE', numberId: 'n1', from: '', to: '' });
  });

  it('em andamento a duração conta até agora', () => {
    expect(exchangeSeconds({ startedAt: '2026-12-03T15:00:00.000Z', finishedAt: null }, Date.parse('2026-12-03T15:01:30.000Z'))).toBe(90);
  });

  it('recusa com código mostra o código; desconhecido aparece junto da frase', () => {
    expect(exchangeErrorText('SEND_REJECTED_479')).toBe(s.errorRejected('479'));
    expect(exchangeErrorText('SEND_REJECTED')).toBe(s.errors.SEND_REJECTED);
    expect(exchangeErrorText('X_1')).toContain('X_1');
  });
});
