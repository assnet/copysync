import { ForbiddenError } from '../../../../shared/errors/internal/AuthErrors';
import { canWarmer, type WarmerAction, type WarmerRole } from '../../domain/services/warmerPermissions';

/** Quem chama, montado pela rota a partir do contexto da conta. */
export interface WarmerActor {
  tenantId: string;
  userId: string;
  role: WarmerRole;
}

/** Super admin no painel da plataforma, sem conta. */
export interface WarmerPlatformActor {
  userId: string;
  isSuperAdmin: boolean;
}

/** Papel desconhecido = `OPERATOR` (menor acesso). */
export function toWarmerRole(role: string, isSuperAdmin: boolean): WarmerRole {
  if (isSuperAdmin || role === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  return role === 'ADMIN' ? 'ADMIN' : 'OPERATOR';
}

export function assertCanWarmer(actor: WarmerActor, action: WarmerAction): void {
  if (!canWarmer(actor.role, action)) throw new ForbiddenError(`Warm-up action not allowed: ${action}`);
}

export function assertWarmerPlatform(actor: WarmerPlatformActor): void {
  if (!actor.isSuperAdmin) throw new ForbiddenError('Super admin access required');
}
