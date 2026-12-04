import type { FastifyRequest } from 'fastify';
import { WarmerUnavailableError } from '../../../../shared/errors/internal/WarmerErrors';
import { resolveMembership } from '../../../../shared/http/hooks/resolveMembership';
import { WARMER_AUDIENCE_KEY } from '../../../tenants/domain/featureAudience';
import { featureAudienceReader } from '../../../tenants/infrastructure/featureAudience';

/*
 * Audiência do produto (WARM-04): chave `warmer` de `platform_settings.feature_audience`, lida a cada pedido. Ligada =
 * só super admin.
 */
const superAdminOnly = (): Promise<boolean> => featureAudienceReader().superAdminOnly(WARMER_AUDIENCE_KEY);

/**
 * preHandler das rotas da conta. ANTES do `tenantHook`, e portanto do gate de produto: com a audiência fechada tudo é
 * 404, sem o 403 de produto que revelaria que o módulo existe.
 */
export async function warmerAudienceHook(request: FastifyRequest): Promise<void> {
  if (request.user?.isSuperAdmin === true) return;
  if (await superAdminOnly()) throw new WarmerUnavailableError();
}

/** `GET /warmer/access` (só `authHook`): se o item aparece no menu, sem erro. Aberta = membro da conta do `X-Tenant-Id`. */
export async function isWarmerVisible(request: FastifyRequest): Promise<boolean> {
  const { userId, isSuperAdmin } = request.user;
  if (isSuperAdmin === true) return true;
  if (await superAdminOnly()) return false;
  const tenantId = request.headers['x-tenant-id'];
  if (typeof tenantId !== 'string' || !tenantId) return false;
  try {
    await resolveMembership(userId, tenantId, false);
    return true;
  } catch {
    return false;
  }
}
