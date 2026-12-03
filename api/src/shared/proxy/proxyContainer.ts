import { prisma } from '../database/prisma.client';
import { SecretCipherFactory } from '../security/SecretCipherFactory';
import type { AffiliateProvider } from '../../modules/integrations/domain/enums/AffiliateProvider';
import { PrismaProxySettingsRepository } from './PrismaProxySettingsRepository';
import { ProxySettingsProvider } from './ProxySettingsProvider';
import { createMarketplaceFetch } from './createMarketplaceFetch';

let repo: PrismaProxySettingsRepository | undefined;
let provider: ProxySettingsProvider | undefined;

/** Repositório do proxy (lazy; cifra resolvida só no uso). */
export function proxySettingsRepository(): PrismaProxySettingsRepository {
  return (repo ??= new PrismaProxySettingsRepository(prisma, () => SecretCipherFactory.get()));
}

/** Provider com cache do proxy (singleton do processo). */
export function proxySettingsProvider(): ProxySettingsProvider {
  return (provider ??= new ProxySettingsProvider({
    repository: proxySettingsRepository(),
    cipher: () => SecretCipherFactory.get(),
  }));
}

/** `fetch` para um marketplace, com proxy do super admin quando ligado (fallback direto). */
export function marketplaceFetch(providerKey: AffiliateProvider): typeof fetch {
  return createMarketplaceFetch(providerKey, proxySettingsProvider());
}
