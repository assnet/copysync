import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '@/test/renderWithTheme';
import { useSessionConnection } from '../hooks/useSessionConnection';
import { sessionStrings } from '../strings';
import { SessionConnectPanel } from './SessionConnectPanel';

const api = vi.hoisted(() => ({ getStatus: vi.fn(), getQr: vi.fn() }));
vi.mock('@/services/session.service', () => ({ sessionService: api }));

const t = sessionStrings.connect;
const POLL_MS = 2000;

function Harness() {
  const conn = useSessionConnection({ sessionId: 's1', enabled: true });
  return <SessionConnectPanel conn={conn} />;
}

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  api.getStatus.mockResolvedValue({ status: 'AWAITING_QR' });
  api.getQr.mockResolvedValue({ qrCode: 'qr-1' });
});
afterEach(() => { vi.useRealTimers(); });

describe.each(['light', 'dark'] as const)('SessionConnectPanel (%s)', (mode) => {
  it('sessão sem servidor: troca o erro por "Reconectando…", esconde o QR velho e volta sozinha com o novo', async () => {
    renderWithTheme(<Harness />, mode);
    await tick();
    expect(screen.getByRole('img', { name: t.qrAlt })).toBeInTheDocument();
    expect(screen.getByText(/expira em/)).toBeInTheDocument();

    api.getQr.mockRejectedValue({ code: 'ENGINE_NOT_READY' });
    await tick(POLL_MS);
    expect(screen.getByRole('status')).toHaveTextContent(t.reconnecting);
    expect(screen.getByText(t.reconnectingQr)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: t.qrAlt })).not.toBeInTheDocument();
    expect(screen.queryByText(/expira em/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    api.getQr.mockResolvedValue({ qrCode: 'qr-2' });
    await tick(POLL_MS);
    expect(screen.getByRole('img', { name: t.qrAlt })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(t.waiting);
  });

  it('falha de rede mantém o aviso e o QR, que some sozinho na próxima consulta boa', async () => {
    renderWithTheme(<Harness />, mode);
    await tick();
    api.getStatus.mockRejectedValueOnce(new Error('Network Error'));
    await tick(POLL_MS);
    expect(screen.getByRole('alert')).toHaveTextContent(t.fetchError);
    expect(screen.getByRole('img', { name: t.qrAlt })).toBeInTheDocument();
    await tick(POLL_MS);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
