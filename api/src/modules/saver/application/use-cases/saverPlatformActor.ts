import { ForbiddenError } from '../../../../shared/errors/internal/AuthErrors';

/** Super admin no painel da plataforma, sem conta. */
export interface SaverPlatformActor {
  userId: string;
  isSuperAdmin: boolean;
}

/** A rota já barra (`saverSuperAdminHook`); o use case confere de novo. */
export function assertSaverPlatform(actor: SaverPlatformActor): void {
  if (!actor.isSuperAdmin) throw new ForbiddenError('Super admin access required');
}
