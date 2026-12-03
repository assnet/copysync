import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AesGcmSecretCipher } from '../../../../shared/security/AesGcmSecretCipher';
import { InvalidProxySettingsError } from '../../../../shared/errors/internal/ProxySettingsErrors';
import { PROXY_PASSWORD_AAD } from '../../../../shared/proxy/PrismaProxySettingsRepository';
import type { IProxySettingsRepository, ProxySettingsRecord } from '../../../../shared/proxy/IProxySettingsRepository';
import { EMPTY_PROXY_SETTINGS } from '../../../../shared/proxy/ProxySettings';
import {
  GetProxySettingsUseCase,
  TestProxyUseCase,
  UpdateProxySettingsUseCase,
} from './ProxySettingsUseCases';

const cipher = new AesGcmSecretCipher(new Map([[1, Buffer.alloc(32, 7)]]), 1);
const blob = cipher.encrypt('s3cr3t', PROXY_PASSWORD_AAD);

const record = (over: Partial<ProxySettingsRecord['settings']> = {}): ProxySettingsRecord => ({
  settings: {
    ...EMPTY_PROXY_SETTINGS,
    enabled: true,
    url: 'http://proxy:8080',
    username: 'u',
    passwordCiphertextB64: blob.ciphertext.toString('base64'),
    passwordIvB64: blob.iv.toString('base64'),
    passwordTagB64: blob.tag.toString('base64'),
    passwordKeyVersion: 1,
    marketplaces: ['MAGALU'],
    ...over,
  },
  updatedAt: new Date('2026-12-03T00:00:00.000Z'),
  updatedById: 'admin',
});

function repoStub(impl: Partial<IProxySettingsRepository> = {}): IProxySettingsRepository {
  return { get: vi.fn(async () => null), save: vi.fn(), ...impl } as IProxySettingsRepository;
}

const audit = () => ({ create: vi.fn(async () => undefined) });
const provider = () => ({ invalidate: vi.fn() });

describe('GetProxySettingsUseCase', () => {
  it('sem linha → defaults vazios', async () => {
    const out = await new GetProxySettingsUseCase(repoStub()).execute();
    expect(out).toEqual({ enabled: false, url: '', username: null, passwordSet: false, marketplaces: [], updatedAt: null });
  });

  it('com senha → passwordSet true e nunca vaza o valor', async () => {
    const out = await new GetProxySettingsUseCase(repoStub({ get: vi.fn(async () => record()) })).execute();
    expect(out.passwordSet).toBe(true);
    expect(JSON.stringify(out)).not.toContain('s3cr3t');
    expect(out).not.toHaveProperty('password');
  });
});

describe('UpdateProxySettingsUseCase', () => {
  it('habilitado com URL inválida → 400', async () => {
    const uc = new UpdateProxySettingsUseCase(repoStub(), audit() as never, provider() as never);
    await expect(
      uc.execute({ enabled: true, url: 'nao-url', username: null, marketplaces: [], expectedUpdatedAt: null, actorUserId: 'a' }),
    ).rejects.toBeInstanceOf(InvalidProxySettingsError);
  });

  it('salva, audita sem a senha e invalida o cache', async () => {
    const save = vi.fn(async () => record());
    const a = audit();
    const p = provider();
    const uc = new UpdateProxySettingsUseCase(repoStub({ save }), a as never, p as never);

    await uc.execute({
      enabled: true, url: 'http://proxy:8080', username: 'u', password: 's3cr3t',
      marketplaces: ['MAGALU', 'FOO'], expectedUpdatedAt: null, actorUserId: 'admin',
    });

    expect((save.mock.calls[0] as unknown[])[0]).toMatchObject({ password: 's3cr3t', marketplaces: ['MAGALU'] });
    expect(p.invalidate).toHaveBeenCalledOnce();
    const meta = (a.create.mock.calls[0] as unknown[])[0] as { meta: Record<string, unknown> };
    expect(JSON.stringify(meta.meta)).not.toContain('s3cr3t');
    expect(meta.meta).toMatchObject({ passwordSet: true });
  });

  it('password ausente → vai undefined ao repo (mantém a cifra atual)', async () => {
    const save = vi.fn(async () => record());
    const uc = new UpdateProxySettingsUseCase(repoStub({ save }), audit() as never, provider() as never);
    await uc.execute({ enabled: true, url: 'http://p:8080', username: 'u', marketplaces: [], expectedUpdatedAt: null, actorUserId: 'a' });
    expect(((save.mock.calls[0] as unknown[])[0] as { password?: unknown }).password).toBeUndefined();
  });
});

describe('TestProxyUseCase', () => {
  const url = 'https://api.ipify.org?format=json';

  it('URL inválida → ok false sem rede', async () => {
    const fetchFn = vi.fn();
    const out = await new TestProxyUseCase(repoStub(), () => cipher, url, 8000, fetchFn as never).execute({ url: 'x', username: null });
    expect(out).toEqual({ ok: false, latencyMs: null, ip: null, error: 'invalid_url' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('sucesso → extrai o IP do JSON', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ ip: '200.1.2.3' }), { status: 200 }));
    const out = await new TestProxyUseCase(repoStub(), () => cipher, url, 8000, fetchFn as never).execute({
      url: 'http://proxy:8080', username: null,
    });
    expect(out.ok).toBe(true);
    expect(out.ip).toBe('200.1.2.3');
    expect(typeof out.latencyMs).toBe('number');
  });

  it('falha de rede → ok false com o nome do erro', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('boom'); });
    const out = await new TestProxyUseCase(repoStub(), () => cipher, url, 8000, fetchFn as never).execute({
      url: 'http://proxy:8080', username: null,
    });
    expect(out.ok).toBe(false);
    expect(out.ip).toBeNull();
  });
});

beforeEach(() => vi.clearAllMocks());
