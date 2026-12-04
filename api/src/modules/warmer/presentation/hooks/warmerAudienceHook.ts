import type { FastifyRequest } from 'fastify';
import { WarmerUnavailableError } from '../../../../shared/errors/internal/WarmerErrors';
import { resolveMembership } from '../../../../shared/http/hooks/resolveMembership';
import { WARMER_AUDIENCE_KEY } from '../../../tenants/domain/featureAudience';
import { featureAudienceReader } from '../../../tenants/infrastructure/featureAudience';
import { productAccessReader } from '../../../tenants/infrastructure/productAccessContainer';

/*
 * Audiência do produto (WARM-04): chave `warmer` de `platform_settings.feature_audience`, lida a cada pedido. Ligada =
 * super admin e contas com o produto ativo (plano liberado à mão ou comprado); para as demais o módulo não existe.
 */
const superAdminOnly = (): Promise<boolean> => featureAudienceReader().superAdminOnly(WARMER_AUDIENCE_KEY);

const tenantIdOf = (request: FastifyRequest): string | null => {
  const tenantId = request.headers['x-tenant-id'];
  return typeof tenantId === 'string' && tenantId ? tenantId : null;
};

/** Roda antes do `tenantHook`: confere o vínculo aqui, senão o id de uma conta liberada abriria o módulo a quem não é dela. */
async function isMember(userId: string, tenantId: string): Promise<boolean> {
  try {
    await resolveMembership(userId, tenantId, false);
    return true;
  } catch {
    return false;
  }
}

/**
 * preHandler das rotas da conta. ANTES do `tenantHook`, e portanto do gate de produto: com a audiência fechada, conta
 * sem o produto recebe 404, sem o 403 que revelaria que o módulo existe.
 */
export async function warmerAudienceHook(request: FastifyRequest): Promise<void> {
  if (request.user?.isSuperAdmin === true) return;
  if (!(await superAdminOnly())) return;
  const tenantId = tenantIdOf(request);
  const licensed = tenantId !== null
    && (await isMember(request.user.userId, tenantId))
    && (await productAccessReader().has(tenantId, 'WARMER'));
  if (!licensed) throw new WarmerUnavailableError();
}

/** `GET /warmer/access` (só `authHook`): se o item aparece no menu. Aberta = membro da conta do `X-Tenant-Id`; fechada = além disso, produto ativo. */
export async function isWarmerVisible(request: FastifyRequest): Promise<boolean> {
  const { userId, isSuperAdmin } = request.user;
  if (isSuperAdmin === true) return true;
  const tenantId = tenantIdOf(request);
  if (!tenantId || !(await isMember(userId, tenantId))) return false;
  return !(await superAdminOnly()) || productAccessReader().has(tenantId, 'WARMER');
}
