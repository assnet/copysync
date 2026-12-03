import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WarmerNotificationKind, WarmerRestrictionSignal } from '../../domain/enums/WarmerEnums';
import { DEFAULT_ENGINE_SETTINGS } from '../../domain/services/engineSettings';
import { NotifyWarmerUseCase, RESTRICTION_SIGNAL_LABELS } from './NotifyWarmerUseCase';

const NOW = new Date('2026-12-04T15:00:00Z');
const at = new Date('2026-12-04T14:59:00Z');
const target = { numberId: 'n1', tenantId: 't1', sessionId: 's1', at };
const paused = { ...target, kind: WarmerNotificationKind.PAUSED } as const;
const restriction = { ...target, kind: WarmerNotificationKind.RESTRICTION, signal: WarmerRestrictionSignal.SEND_REJECTED } as const;
const admin = { name: 'Ana', email: 'ana@x.com' };
const root = { name: 'Root', email: 'root@x.com' };

let notifications: { enabled: boolean; disconnectedMinutes: number; platformEmails: string[] };
const tryReserve = vi.fn();
const findById = vi.fn();
const tenantAdmins = vi.fn();
const superAdmins = vi.fn();
const send = vi.fn();
const useCase = new NotifyWarmerUseCase({
  settings: { current: () => ({ ...DEFAULT_ENGINE_SETTINGS, notifications }) },
  notifications: { tryReserve },
  sessions: { findById },
  team: { tenantAdmins, superAdmins },
  notifier: { send },
  now: () => NOW,
});

beforeEach(() => {
  notifications = { enabled: true, disconnectedMinutes: 30, platformEmails: [] };
  tryReserve.mockResolvedValue(true);
  findById.mockResolvedValue({ id: 's1', name: 'Loja 1' });
  tenantAdmins.mockResolvedValue({ workspaceName: 'Conta', admins: [admin] });
  superAdmins.mockResolvedValue([root]);
  send.mockResolvedValue(undefined);
});

describe('NotifyWarmerUseCase', () => {
  it('pausa avisa só os administradores da conta, com teto de 24 h', async () => {
    await useCase.execute(paused);
    expect(findById).toHaveBeenCalledWith('t1', 's1');
    expect(send.mock.calls).toEqual([[admin, { kind: 'NUMBER_PAUSED', sessionName: 'Loja 1', pausedAt: at }]]);
    expect(tryReserve).toHaveBeenCalledWith({
      numberId: 'n1', kind: 'PAUSED', audience: 'TENANT', now: NOW, notSince: new Date('2026-12-03T15:00:00Z'),
    });
  });

  it('restrição avisa a conta e a plataforma, com rótulo legível', async () => {
    await useCase.execute(restriction);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(admin, { kind: 'RESTRICTION_DETECTED', sessionName: 'Loja 1', detectedAt: at });
    expect(send).toHaveBeenCalledWith(root, {
      kind: 'RESTRICTION_ALERT', sessionName: 'Loja 1', workspaceName: 'Conta',
      signal: 'Envios recusados seguidamente pelo WhatsApp', detectedAt: at,
    });
  });

  it('platformEmails substitui os super admins, sem repetir', async () => {
    notifications.platformEmails = ['Ops@x.com', 'ops@x.com'];
    await useCase.execute(restriction);
    expect(superAdmins).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({ name: '', email: 'ops@x.com' }, expect.objectContaining({ kind: 'RESTRICTION_ALERT' }));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('teto de um público não segura o outro; teto atingido não envia', async () => {
    tryReserve.mockImplementation(async ({ audience }) => audience === 'PLATFORM');
    await useCase.execute(restriction);
    expect(send.mock.calls.map(([to]) => to)).toEqual([root]);
  });

  it('avisos desligados ou sessão excluída: nada é reservado nem enviado', async () => {
    notifications.enabled = false;
    await useCase.execute(paused);
    notifications.enabled = true;
    findById.mockResolvedValue(null);
    await useCase.execute(paused);
    expect(tryReserve).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('sem destinatário não gasta o teto', async () => {
    tenantAdmins.mockResolvedValue({ workspaceName: 'Conta', admins: [] });
    await useCase.execute(paused);
    expect(tryReserve).not.toHaveBeenCalled();
  });

  it('nome da sessão que é telefone sai só com o final', async () => {
    findById.mockResolvedValue({ id: 's1', name: 'Loja +55 (11) 98888-7766' });
    await useCase.execute(paused);
    expect(send.mock.calls[0]![1].sessionName).toBe('Loja final 7766');
  });

  it('falha em qualquer ponto não lança, e um destinatário não derruba o outro', async () => {
    tenantAdmins.mockResolvedValue({ workspaceName: 'Conta', admins: [admin, root] });
    send.mockRejectedValueOnce(new Error('x'));
    await expect(useCase.execute(paused)).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledTimes(2);
    tryReserve.mockRejectedValue(new Error('db'));
    await expect(useCase.execute(paused)).resolves.toBeUndefined();
    findById.mockRejectedValue(new Error('db'));
    await expect(useCase.execute(paused)).resolves.toBeUndefined();
  });

  it('notify volta antes de o envio terminar', () => {
    findById.mockReturnValue(new Promise(() => undefined));
    expect(useCase.notify(paused)).toBeUndefined();
  });

  it('todo sinal tem rótulo de até 80 caracteres em uma linha', () => {
    for (const signal of Object.values(WarmerRestrictionSignal)) expect(RESTRICTION_SIGNAL_LABELS[signal]).toMatch(/^[^\r\n<>]{1,80}$/);
  });
});
