import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LINK_VARS, toHubEmailBody } from '../../../integrations/infrastructure/email/hubEmailMapping';
import type { WarmerNotice } from '../../domain/contracts/IWarmerNotifier';
import { HubWarmerNotifier } from './HubWarmerNotifier';

const at = new Date('2026-12-04T15:00:00Z');
const iso = '2026-12-04T15:00:00.000Z';
const ana = { name: 'Ana', email: 'ana@x.com' };
const send = vi.fn();
const notifier = new HubWarmerNotifier({ send }, 'https://app.example.com/');

beforeEach(() => {
  send.mockResolvedValue({ sent: true });
});

describe('HubWarmerNotifier', () => {
  it.each<[WarmerNotice, string, Record<string, string>]>([
    [{ kind: 'NUMBER_PAUSED', sessionName: 'Loja', pausedAt: at }, 'WARMER_NUMBER_PAUSED',
      { pausedAt: iso, manageUrl: 'https://app.example.com/warmer' }],
    [{ kind: 'NUMBER_DISCONNECTED', sessionName: 'Loja', disconnectedAt: at }, 'WARMER_NUMBER_DISCONNECTED',
      { disconnectedAt: iso, reconnectUrl: 'https://app.example.com/settings/sessions' }],
    [{ kind: 'RESTRICTION_DETECTED', sessionName: 'Loja', detectedAt: at }, 'WARMER_RESTRICTION_DETECTED',
      { detectedAt: iso, manageUrl: 'https://app.example.com/warmer' }],
    [{ kind: 'RESTRICTION_ALERT', sessionName: 'Loja', workspaceName: 'Conta', signal: 'Sinal', detectedAt: at }, 'WARMER_RESTRICTION_ALERT',
      { detectedAt: iso, workspaceName: 'Conta', signal: 'Sinal', adminUrl: 'https://app.example.com/admin/warmer/numbers' }],
  ])('%o chega à central com as variáveis exatas do template', async (notice, template, vars) => {
    await notifier.send(ana, notice);
    const body = toHubEmailBody(send.mock.calls[0]![0]);
    expect(body).toEqual({ template, to: 'ana@x.com', locale: 'pt-BR', vars: { name: 'Ana', sessionName: 'Loja', ...vars } });
    expect(Object.keys(vars).some((key) => HUB_LINK_VARS.includes(key))).toBe(true);
  });

  it('envio recusado ou painel sem endereço lança sem citar o destinatário', async () => {
    const notice: WarmerNotice = { kind: 'NUMBER_PAUSED', sessionName: 'Loja', pausedAt: at };
    send.mockResolvedValue({ sent: false });
    await expect(notifier.send(ana, notice)).rejects.toThrow(/^Warm-up email not sent: WARMER_NUMBER_PAUSED$/);
    send.mockClear();
    await expect(new HubWarmerNotifier({ send }, undefined).send(ana, notice)).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});
