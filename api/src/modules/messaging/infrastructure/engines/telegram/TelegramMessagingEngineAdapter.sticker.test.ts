import { afterEach, describe, it, expect, vi } from 'vitest';
import { TelegramMessagingEngineAdapter } from './TelegramMessagingEngineAdapter';
import { internalEventBus } from '../../../../../shared/events/InternalEventBus';
import { EngineOperationUnsupportedError } from '../../../../../shared/errors/internal/MessagingErrors';

describe('TelegramMessagingEngineAdapter — figurinha', () => {
  afterEach(() => internalEventBus.removeAllListeners('MESSAGE_FAILED'));

  it('recusa sem enviar nem publicar falha de envio', async () => {
    const adapter = new TelegramMessagingEngineAdapter(
      { apiId: 1, apiHash: 'h' }, {} as never, {} as never, {} as never,
    );
    const sendFile = vi.fn();
    vi.spyOn(adapter as unknown as { requireConnected: () => unknown }, 'requireConnected')
      .mockReturnValue({ client: { sendFile } });
    const failed = vi.fn();
    internalEventBus.on('MESSAGE_FAILED', failed);

    await expect(adapter.sendMediaMessage({
      sessionId: 's1', tenantId: 't1', to: '1', messageId: 'tg-1',
      media: { kind: 'sticker', filePath: '/x.webp', mimeType: 'image/webp', sizeBytes: 1 },
    })).rejects.toBeInstanceOf(EngineOperationUnsupportedError);
    expect(sendFile).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });
});
