import type { FastifyRequest } from 'fastify';
import { ForbiddenError } from '../../../../shared/errors/internal/AuthErrors';

/** `/admin/warmer/*`. 403, e não o 401 do `superAdminHook`, que o painel trata como sessão vencida. */
export async function warmerSuperAdminHook(request: FastifyRequest): Promise<void> {
  if (request.user?.isSuperAdmin !== true) throw new ForbiddenError('Super admin access required');
}
