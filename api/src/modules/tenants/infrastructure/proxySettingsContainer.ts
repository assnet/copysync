import { env } from '../../../shared/config/env';
import { SecretCipherFactory } from '../../../shared/security/SecretCipherFactory';
import { PrismaAuditLogRepository } from '../../../shared/audit/PrismaAuditLogRepository';
import { proxySettingsProvider, proxySettingsRepository } from '../../../shared/proxy/proxyContainer';
import {
  GetProxySettingsUseCase,
  TestProxyUseCase,
  UpdateProxySettingsUseCase,
} from '../application/use-cases/ProxySettingsUseCases';

function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

const get = lazy(() => new GetProxySettingsUseCase(proxySettingsRepository()));
const update = lazy(
  () =>
    new UpdateProxySettingsUseCase(proxySettingsRepository(), new PrismaAuditLogRepository(), proxySettingsProvider()),
);
const test = lazy(
  () => new TestProxyUseCase(proxySettingsRepository(), () => SecretCipherFactory.get(), env.PROXY_TEST_URL),
);

export const proxySettingsAdminContainer = {
  getProxySettings: get,
  updateProxySettings: update,
  testProxy: test,
};
