import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cipher, FakeProviders, FakeSettings } from '../use-cases/aiTestFakes';
import { PlatformAiTextService } from './PlatformAiTextService';

const request = { purpose: 'x.y', system: 'sys', prompt: 'p', maxOutputTokens: 100 };
let settings: FakeSettings;
let providers: FakeProviders;
const generate = vi.fn();

const service = () => new PlatformAiTextService(settings, providers, cipher, () => ({ generate }));

beforeEach(() => {
  settings = new FakeSettings();
  providers = new FakeProviders();
  generate.mockResolvedValue({ text: ' oi ', inputTokens: 1, outputTokens: 2 });
});

describe('PlatformAiTextService', () => {
  it('usa a chave do provedor da plataforma de menor prioridade', async () => {
    providers.add({ id: 'p2', priority: 5 }, 'sk-second-key');
    providers.add({ id: 'p1', priority: 1, model: 'm1' }, 'sk-first-key');
    await expect(service().generate(request)).resolves.toEqual({ text: 'oi' });
    expect(generate).toHaveBeenCalledWith({ apiKey: 'sk-first-key', model: 'm1', system: 'sys', prompt: 'p', maxOutputTokens: 100 });
  });

  it('IA da plataforma desligada ou sem provedor: não configurada, mesmo com chaves de tenant ligadas', async () => {
    await expect(service().generate(request)).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    providers.add({ id: 'p1' });
    settings.value = { platformEnabled: false, tenantKeysEnabled: true };
    await expect(service().generate(request)).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    expect(generate).not.toHaveBeenCalled();
  });

  it('resposta vazia é indisponibilidade', async () => {
    providers.add({ id: 'p1' });
    generate.mockResolvedValue({ text: '  ', inputTokens: null, outputTokens: null });
    await expect(service().generate(request)).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
  });
});
