import { describe, expect, it, vi } from 'vitest';
import { SuppressedIncomingMediaPolicy } from './SuppressedIncomingMediaPolicy';
import { CURRENT_RULE_MEDIA_POLICY } from '../../domain/contracts/IIncomingMediaPolicy';

const ctx = { tenantId: 't1', sessionId: 's1', isGroup: false, msgType: 'IMAGE', peerPhone: '5511988887777' };

describe('SuppressedIncomingMediaPolicy', () => {
  it('conversa suprimida não baixa nem consulta a regra da engine', async () => {
    const shouldSkip = vi.fn(async () => true);
    const currentRule = vi.fn(async () => true);
    const policy = new SuppressedIncomingMediaPolicy({ shouldSkip }, CURRENT_RULE_MEDIA_POLICY);
    expect(await policy.shouldDownload(ctx, currentRule)).toBe(false);
    expect(shouldSkip).toHaveBeenCalledWith({ sessionId: 's1', peerPhone: '5511988887777' });
    expect(currentRule).not.toHaveBeenCalled();
  });

  it('sem supressão, a política interna decide', async () => {
    const inner = { shouldDownload: vi.fn(async () => false) };
    const currentRule = async () => true;
    const policy = new SuppressedIncomingMediaPolicy({ shouldSkip: async () => false }, inner);
    expect(await policy.shouldDownload(ctx, currentRule)).toBe(false);
    expect(inner.shouldDownload).toHaveBeenCalledWith(ctx, currentRule);
  });
});
