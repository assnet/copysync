import type { FastifyRequest } from 'fastify';
import { toWarmerRole, type WarmerActor, type WarmerPlatformActor } from '../../application/use-cases/warmerActor';

export function warmerActorOf(request: FastifyRequest): WarmerActor {
  const ctx = request.tenantContext;
  return { tenantId: ctx.tenantId, userId: ctx.userId, role: toWarmerRole(ctx.role, ctx.isSuperAdmin === true) };
}

export const platformActorOf = (request: FastifyRequest): WarmerPlatformActor => ({
  userId: request.user.userId,
  isSuperAdmin: request.user.isSuperAdmin === true,
});

export const ok = <T>(data: T) => ({ success: true as const, data });
