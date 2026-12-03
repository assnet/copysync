import type { PrismaClient } from '@prisma/client';
import type { ISecretCipher } from '../security/ISecretCipher';
import { ProxySettingsConflictError } from '../errors/internal/ProxySettingsErrors';
import { EMPTY_PROXY_SETTINGS, sanitizeMarketplaces, type ProxySettings } from './ProxySettings';
import type {
  IProxySettingsRepository,
  ProxySettingsInput,
  ProxySettingsRecord,
} from './IProxySettingsRepository';

/** Chave única em `platform_settings`. */
export const PROXY_SETTINGS_KEY = 'proxy';
/** AAD que amarra a senha cifrada a esta linha; blob copiado para outro lugar não decifra. */
export const PROXY_PASSWORD_AAD = 'platform:proxy';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** JSON cru da linha → `ProxySettings` (sem decifrar a senha; só transporta os base64). */
function parseStored(value: unknown): ProxySettings {
  if (!isObj(value)) return EMPTY_PROXY_SETTINGS;
  return {
    enabled: value.enabled === true,
    url: typeof value.url === 'string' ? value.url : '',
    username: str(value.username),
    passwordCiphertextB64: str(value.passwordCiphertextB64),
    passwordIvB64: str(value.passwordIvB64),
    passwordTagB64: str(value.passwordTagB64),
    passwordKeyVersion: typeof value.passwordKeyVersion === 'number' ? value.passwordKeyVersion : null,
    marketplaces: sanitizeMarketplaces(value.marketplaces),
  };
}

/**
 * Persiste a configuração do proxy numa linha de `platform_settings` (key `proxy`). Senha cifrada
 * com `ISecretCipher` e guardada em base64 dentro do JSON (Buffer não serializa em jsonb). CAS por
 * `updatedAt`, igual ao worker scaling. A cifra é resolvida só no uso (lazy); sem chave, só o PUT
 * com senha falha.
 */
export class PrismaProxySettingsRepository implements IProxySettingsRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cipher: () => ISecretCipher,
  ) {}

  async get(): Promise<ProxySettingsRecord | null> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: PROXY_SETTINGS_KEY } });
    if (!row) return null;
    return { settings: parseStored(row.value), updatedAt: row.updatedAt, updatedById: row.updatedById };
  }

  async save(input: ProxySettingsInput, actorId: string, expectedUpdatedAt: Date | null): Promise<ProxySettingsRecord> {
    const settings = await this.buildSettings(input);
    const json = JSON.stringify(settings);

    if (expectedUpdatedAt === null) {
      // ON CONFLICT DO NOTHING: linha existente ou corrida = 0 linhas = conflito.
      const rows = await this.prisma.$queryRaw<{ updatedAt: Date; updatedById: string | null }[]>`
        INSERT INTO "platform_settings" ("key", "value", "updatedById", "updatedAt")
        VALUES (${PROXY_SETTINGS_KEY}, ${json}::jsonb, ${actorId}, ${new Date().toISOString()}::timestamp(3))
        ON CONFLICT ("key") DO NOTHING
        RETURNING "updatedAt", "updatedById"`;
      const row = rows[0];
      if (!row) throw new ProxySettingsConflictError();
      return { settings, updatedAt: row.updatedAt, updatedById: row.updatedById };
    }

    const updatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const { count } = await this.prisma.platformSetting.updateMany({
      where: { key: PROXY_SETTINGS_KEY, updatedAt: expectedUpdatedAt },
      data: { value: json, updatedById: actorId, updatedAt },
    });
    if (count === 0) throw new ProxySettingsConflictError();
    return { settings, updatedAt, updatedById: actorId };
  }

  /**
   * Monta a config a gravar. Senha: `undefined` mantém a cifra atual; `null` remove; string recifra.
   */
  private async buildSettings(input: ProxySettingsInput): Promise<ProxySettings> {
    const base: ProxySettings = {
      enabled: input.enabled,
      url: input.url,
      username: input.username,
      passwordCiphertextB64: null,
      passwordIvB64: null,
      passwordTagB64: null,
      passwordKeyVersion: null,
      marketplaces: sanitizeMarketplaces(input.marketplaces),
    };

    if (input.password === undefined) {
      const current = await this.get();
      if (current) {
        base.passwordCiphertextB64 = current.settings.passwordCiphertextB64;
        base.passwordIvB64 = current.settings.passwordIvB64;
        base.passwordTagB64 = current.settings.passwordTagB64;
        base.passwordKeyVersion = current.settings.passwordKeyVersion;
      }
      return base;
    }
    if (input.password === null) return base;

    const blob = this.cipher().encrypt(input.password, PROXY_PASSWORD_AAD);
    base.passwordCiphertextB64 = blob.ciphertext.toString('base64');
    base.passwordIvB64 = blob.iv.toString('base64');
    base.passwordTagB64 = blob.tag.toString('base64');
    base.passwordKeyVersion = blob.keyVersion;
    return base;
  }
}

/** Decifra a senha de uma config; `null` se não há senha. Lança se a chave/AAD/blob não baterem. */
export function decryptProxyPassword(settings: ProxySettings, cipher: ISecretCipher): string | null {
  if (!settings.passwordCiphertextB64 || !settings.passwordIvB64 || !settings.passwordTagB64 || settings.passwordKeyVersion === null) {
    return null;
  }
  return cipher.decrypt(
    {
      ciphertext: Buffer.from(settings.passwordCiphertextB64, 'base64'),
      iv: Buffer.from(settings.passwordIvB64, 'base64'),
      tag: Buffer.from(settings.passwordTagB64, 'base64'),
      keyVersion: settings.passwordKeyVersion,
    },
    PROXY_PASSWORD_AAD,
  );
}
