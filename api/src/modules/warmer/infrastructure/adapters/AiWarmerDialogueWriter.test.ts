import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiProviderUnavailableError } from '../../../../shared/errors/internal/AiErrors';
import { AiWarmerDialogueWriter } from './AiWarmerDialogueWriter';

const generate = vi.fn();
const writer = new AiWarmerDialogueWriter(() => ({ generate }), () => 0, 20);
const input = { turns: 2, maxChars: 60 };

beforeEach(() => {
  generate.mockResolvedValue({ text: '["oi, tudo bem?", "tudo e você?"]' });
});

describe('AiWarmerDialogueWriter', () => {
  it('pede a conversa inteira em uma chamada, sem identificar tenant', async () => {
    await expect(writer.write(input)).resolves.toEqual(['oi, tudo bem?', 'tudo e você?']);
    expect(generate).toHaveBeenCalledTimes(1);
    const request = generate.mock.calls[0]![0];
    expect(request).not.toHaveProperty('tenantId');
    expect(request.prompt).toContain('exatamente 2 mensagens');
    expect(request.prompt).toContain('até 60 caracteres');
  });

  it.each([
    ['link', '["olha site.com", "ok"]'],
    ['telefone', '["me liga 11 98888-7777", "ok"]'],
    ['número errado de falas', '["oi"]'],
    ['texto longo', JSON.stringify(['x'.repeat(61), 'ok'])],
  ])('reprova resposta com %s', async (_case, text) => {
    generate.mockResolvedValue({ text });
    await expect(writer.write(input)).resolves.toBeNull();
  });

  it('erro do provedor vira null', async () => {
    generate.mockRejectedValue(new AiProviderUnavailableError('network'));
    await expect(writer.write(input)).resolves.toBeNull();
  });

  it('demora além do limite vira null', async () => {
    generate.mockReturnValue(new Promise(() => undefined));
    await expect(writer.write(input)).resolves.toBeNull();
  });
});
