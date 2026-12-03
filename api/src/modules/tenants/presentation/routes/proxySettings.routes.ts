import type { FastifyInstance } from 'fastify';
import { authHook } from '../../../../shared/http/hooks/authHook';
import { superAdminHook } from '../../../../shared/http/hooks/superAdminHook';
import { httpResponse } from '../../../../shared/http/httpResponse';
import { proxySettingsAdminContainer } from '../../infrastructure/proxySettingsContainer';
import {
  proxySettingsBody,
  proxySettingsResponse,
  proxyTestBody,
  proxyTestResponse,
} from '../schemas/proxySettings.schema';

const preHandler = [authHook, superAdminHook];
const tags = ['Proxy (admin)'];

interface ProxyBody {
  enabled: boolean;
  url: string;
  username: string | null;
  password?: string | null;
  marketplaces: string[];
  expectedUpdatedAt: string | null;
}

interface TestBody {
  url: string;
  username: string | null;
  password?: string | null;
}

/**
 * Super admin: proxy de leitura dos marketplaces (`.specs/features/marketplace-proxy`).
 * Registrado em `/api/admin/proxy-settings`. Senha cifrada, nunca devolvida. PUT não testa
 * conectividade (o teste é o `POST /test`). Config de plataforma, sem tenant.
 */
export async function proxySettingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    preHandler,
    schema: { tags, summary: 'Configuração do proxy (sem a senha, só passwordSet)', response: { 200: proxySettingsResponse } },
  }, async (_request, reply) => {
    httpResponse.ok(reply, await proxySettingsAdminContainer.getProxySettings().execute());
  });

  app.put<{ Body: ProxyBody }>('/', {
    preHandler,
    schema: {
      tags,
      summary: 'Grava a configuração do proxy (com controle de concorrência), auditado; não testa conexão',
      body: proxySettingsBody,
      response: { 200: proxySettingsResponse },
    },
  }, async (request, reply) => {
    const b = request.body;
    const data = await proxySettingsAdminContainer.updateProxySettings().execute({
      enabled: b.enabled,
      url: b.url,
      username: b.username,
      ...('password' in b ? { password: b.password } : {}),
      marketplaces: b.marketplaces,
      expectedUpdatedAt: b.expectedUpdatedAt,
      actorUserId: request.user.userId,
    });
    httpResponse.ok(reply, data);
  });

  app.post<{ Body: TestBody }>('/test', {
    preHandler,
    schema: {
      tags,
      summary: 'Testa a conectividade do proxy (config do corpo); devolve latência e IP de saída',
      body: proxyTestBody,
      response: { 200: proxyTestResponse },
    },
  }, async (request, reply) => {
    const b = request.body;
    const data = await proxySettingsAdminContainer.testProxy().execute({
      url: b.url,
      username: b.username,
      ...('password' in b ? { password: b.password } : {}),
    });
    httpResponse.ok(reply, data);
  });
}
