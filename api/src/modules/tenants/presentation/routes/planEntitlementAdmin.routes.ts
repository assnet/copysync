import type { FastifyInstance } from 'fastify';
import { authHook } from '../../../../shared/http/hooks/authHook';
import { superAdminHook } from '../../../../shared/http/hooks/superAdminHook';
import { ListAdminPlanEntitlementsUseCase } from '../../application/use-cases/ListAdminPlanEntitlementsUseCase';
import { SetPlanEntitlementUseCase } from '../../application/use-cases/SetPlanEntitlementUseCase';
import { SetFeatureAudienceUseCase } from '../../application/use-cases/SetFeatureAudienceUseCase';
import { createPlanEntitlementPresetRepository, prismaPlanEntitlementTransaction } from '../../infrastructure/planEntitlementTransaction';
import { featureAudienceReader, prismaFeatureAudienceTransaction } from '../../infrastructure/featureAudience';
import { ALL_PLAN_SLUGS } from '../../domain/planCatalog';

const preHandler = [authHook, superAdminHook];
const tags = ['Plan entitlements (admin)'];

let listUc: ListAdminPlanEntitlementsUseCase | null = null;
const list = () => (listUc ??= new ListAdminPlanEntitlementsUseCase(createPlanEntitlementPresetRepository(), featureAudienceReader()));
let setUc: SetPlanEntitlementUseCase | null = null;
const set = () => (setUc ??= new SetPlanEntitlementUseCase(prismaPlanEntitlementTransaction));
let audienceUc: SetFeatureAudienceUseCase | null = null;
const setAudience = () => (audienceUc ??= new SetFeatureAudienceUseCase(prismaFeatureAudienceTransaction));

const presetValue = { type: ['boolean', 'number', 'null'] } as const;

/** Valor devolvido após gravar; `null` = ilimitado (só chave `allowUnlimited`). */
const editableValue = { type: ['boolean', 'integer', 'null'] } as const;

const valueType = {
  type: 'object',
  properties: { kind: { type: 'string', enum: ['boolean', 'integer'] }, min: { type: 'integer' }, max: { type: 'integer' }, allowUnlimited: { type: 'boolean' } },
} as const;

const listResponse = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: {
      type: 'object',
      properties: {
        plans: { type: 'array', items: { type: 'string' } },
        tenantCounts: { type: 'object', properties: Object.fromEntries(ALL_PLAN_SLUGS.map((p) => [p, { type: 'integer' }])) },
        entitlements: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              type: valueType,
              plans: { type: 'object', properties: Object.fromEntries(ALL_PLAN_SLUGS.map((p) => [p, presetValue])) },
              unlimitedPlans: { type: 'array', items: { type: 'string' } },
              product: { type: 'string' },
              editablePlans: { type: 'array', items: { type: 'string' } },
              superAdminOnly: { type: ['boolean', 'null'] },
            },
          },
        },
      },
    },
  },
} as const;

const setParams = {
  type: 'object',
  required: ['planSlug', 'key'],
  properties: { planSlug: { type: 'string', maxLength: 64 }, key: { type: 'string', maxLength: 128 } },
} as const;

const setBody = {
  type: 'object',
  required: ['value'],
  additionalProperties: false,
  // Sem `type`: com ele o Ajv do Fastify converteria `""` em `null` (= ilimitado) e `null` em `false`.
  // O use case valida o tipo exato e a faixa de cada chave, sem coerção.
  properties: { value: {} },
} as const;

const setResponse = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: {
      type: 'object',
      properties: {
        planSlug: { type: 'string' },
        key: { type: 'string' },
        value: editableValue,
        tenantsUpdated: { type: 'integer' },
      },
    },
  },
} as const;

const audienceParams = {
  type: 'object', required: ['key'], properties: { key: { type: 'string', maxLength: 128 } },
} as const;
const audienceBody = {
  type: 'object', required: ['superAdminOnly'], additionalProperties: false, properties: { superAdminOnly: { type: 'boolean' } },
} as const;
const audienceResponse = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: { type: 'object', properties: { key: { type: 'string' }, superAdminOnly: { type: 'boolean' } } },
  },
} as const;

/**
 * Super admin: entitlements editáveis por plano (allowlist em `adminEditableEntitlements.ts`).
 * Registrado em `/api/admin/plan-entitlements`. Alterar propaga para os tenants do plano e audita; não chama a central.
 */
export async function planEntitlementAdminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    preHandler,
    schema: { tags, summary: 'Chaves editáveis (tipo, faixa e se aceita ilimitado) × planos, com o valor atual do preset e as contas por plano', response: { 200: listResponse } },
  }, async (_request, reply) => {
    const [entitlements, tenantCounts] = await Promise.all([list().execute(), list().tenantCounts()]);
    return reply.status(200).send({ success: true, data: { plans: [...ALL_PLAN_SLUGS], tenantCounts, entitlements } });
  });

  // Antes de `/:planSlug/:key`: segmento estático vence o parâmetro ("audience" não é chave de entitlement)
  app.put<{ Params: { key: string }; Body: { superAdminOnly: boolean } }>('/:key/audience', {
    preHandler,
    schema: {
      tags,
      summary: 'Audiência do recurso ("Só super admin"): ligada = só super admin; desligada = planos com o entitlement. Auditado',
      params: audienceParams,
      body: audienceBody,
      response: { 200: audienceResponse },
    },
  }, async (request, reply) => {
    const out = await setAudience().execute({ key: request.params.key, superAdminOnly: request.body.superAdminOnly, actorUserId: request.user.userId });
    return reply.status(200).send({ success: true, data: out });
  });

  app.put<{ Params: { planSlug: string; key: string }; Body: { value: unknown } }>('/:planSlug/:key', {
    preHandler,
    schema: {
      tags,
      summary: 'Altera a chave no plano (boolean, inteiro na faixa ou null = ilimitado nas chaves que aceitam): preset + tenants do plano na mesma transação, auditado',
      params: setParams,
      body: setBody,
      response: { 200: setResponse },
    },
  }, async (request, reply) => {
    const out = await set().execute({ ...request.params, value: request.body.value, actorUserId: request.user.userId });
    return reply.status(200).send({ success: true, data: out });
  });
}
