import type { FastifyInstance, FastifyRequest } from 'fastify';
import { authHook } from '../../../../shared/http/hooks/authHook';
import { saverAdminUseCases, saverPlatformUseCases } from '../../infrastructure/saverContainer';
import type { PlatformSaverActor, PlatformSaverContactQuery } from '../../application/use-cases/PlatformSaverContactsUseCases';
import { SaverPresenter } from '../presenters/SaverPresenter';
import { saverSuperAdminHook } from '../hooks/saverSuperAdminHook';
import { sendSaverFile } from './saverHttp';
import {
  adminAccountsQuerySchema,
  adminSettingsBodySchema,
  adminTenantParamSchema,
  adminTenantSearchQuerySchema,
  idParamSchema,
  platformContactResponse,
  platformContactsResponse,
  platformExportBodySchema,
  platformListQuerySchema,
  platformSummaryQuerySchema,
  platformSummaryResponse,
  platformTenantsQuerySchema,
  platformTenantsResponse,
} from '../schemas/saver.schema';

/*
 * Painel do super admin do Saver, `/api/admin/saver`. Fora do gate de produto e da audiência; só super admin (hook +
 * use case). Base de contatos da PLATAFORMA (SAVER-45): lista por cursor assinado (sem `limit`/offset); consulta,
 * indicadores (`/contacts/summary`) e exportação auditados. Visão geral, contas, busca para liberar e configuração do
 * motor: só contas, contagens e configuração, nunca contato. A concessão em si é a rota genérica
 * `PUT /admin/tenants/:tenantId/products/SAVER`.
 */
const preHandler = [authHook, saverSuperAdminHook];
const tags = ['Saver (admin)'];

type AccountsQuery = { plan?: string; status?: 'ACTIVE' | 'INACTIVE'; search?: string; cursor?: string };
const ok = <T>(data: T) => ({ success: true as const, data });

type Filters = { search?: string; tenantId?: string; from?: string; to?: string; ddi?: string; ddd?: string };

const actorOf = (request: FastifyRequest): PlatformSaverActor => ({
  userId: request.user.userId,
  isSuperAdmin: request.user.isSuperAdmin === true,
});

const toQuery = (f: Filters): PlatformSaverContactQuery => ({
  search: f.search ?? null,
  tenantId: f.tenantId ?? null,
  from: f.from ? new Date(f.from) : null,
  to: f.to ? new Date(f.to) : null,
  ddi: f.ddi ?? null,
  ddd: f.ddd ?? null,
});

export async function saverAdminRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: Filters & { cursor?: string } }>('/contacts', {
    preHandler,
    schema: { tags, summary: 'Contatos da base (cursor assinado, busca, tenant, período, DDI e DDD)', querystring: platformListQuerySchema, response: { 200: platformContactsResponse } },
  }, async (request, reply) => {
    const out = await saverPlatformUseCases.listContacts.execute({
      actor: actorOf(request),
      ...toQuery(request.query),
      cursor: request.query.cursor ?? null,
    });
    return reply.status(200).send({ success: true, data: SaverPresenter.platformContacts(out) });
  });

  // Registrada antes de `/contacts/:id`; rota estática tem prioridade no roteador de qualquer forma.
  app.get<{ Querystring: Filters }>('/contacts/summary', {
    preHandler,
    schema: { tags, summary: 'Indicadores da base: total, filtrados, com telefone, só LID, DDIs e DDDs mais comuns', querystring: platformSummaryQuerySchema, response: { 200: platformSummaryResponse } },
  }, async (request, reply) => {
    const out = await saverPlatformUseCases.contactsSummary.execute({ actor: actorOf(request), ...toQuery(request.query) });
    return reply.status(200).send({ success: true, data: SaverPresenter.platformSummary(out) });
  });

  app.get<{ Params: { id: string } }>('/contacts/:id', {
    preHandler,
    schema: { tags, summary: 'Extrações do contato: conta (id e nome), grupo, data e hora', params: idParamSchema, response: { 200: platformContactResponse } },
  }, async (request, reply) => {
    const out = await saverPlatformUseCases.getContact.execute({ actor: actorOf(request), contactId: request.params.id });
    return reply.status(200).send({ success: true, data: { contactId: out.contactId, links: out.links.map(SaverPresenter.platformContactLink) } });
  });

  app.get<{ Querystring: { cursor?: string } }>('/tenants', {
    preHandler,
    schema: { tags, summary: 'Contas com vínculo no Saver, para o filtro (cursor assinado)', querystring: platformTenantsQuerySchema, response: { 200: platformTenantsResponse } },
  }, async (request, reply) => {
    const out = await saverPlatformUseCases.listTenants.execute({ actor: actorOf(request), cursor: request.query.cursor ?? null });
    return reply.status(200).send({ success: true, data: SaverPresenter.platformTenants(out) });
  });

  app.post<{ Body: Filters }>('/exports', {
    preHandler,
    schema: { tags, summary: 'Exporta a base em CSV por stream (auditado)', body: platformExportBodySchema },
  }, async (request, reply) => {
    const file = await saverPlatformUseCases.exportContacts.execute({ actor: actorOf(request), ...toQuery(request.body ?? {}) });
    return sendSaverFile(reply, file);
  });

  // ── Visão geral, contas e liberação ─────────────────────────────────────────
  app.get('/overview', {
    preHandler, schema: { tags, summary: 'Motor, contas por plano e origem, grupos, contatos, fila, pausas, extrações e exportações de 14 dias' },
  }, async (request, reply) => reply.status(200).send(ok(await saverAdminUseCases.getOverview.execute(actorOf(request)))));

  app.get<{ Querystring: AccountsQuery }>('/accounts', {
    preHandler, schema: { tags, summary: 'Contas com o produto: plano, situação, origem e uso × limite (cursor assinado)', querystring: adminAccountsQuerySchema },
  }, async (request, reply) => {
    const { plan, status, search, cursor } = request.query;
    const out = await saverAdminUseCases.listAccounts.execute({ actor: actorOf(request), plan, status, search, cursor });
    return reply.status(200).send(ok(out));
  });

  app.get<{ Params: { tenantId: string } }>('/accounts/:tenantId', {
    preHandler, schema: { tags, summary: 'Conta (com ou sem o produto): situação, plano, limites, uso, fila e últimas extrações', params: adminTenantParamSchema },
  }, async (request, reply) =>
    reply.status(200).send(ok(await saverAdminUseCases.getAccount.execute(actorOf(request), request.params.tenantId))));

  // Estática: não colide com `GET /tenants` (seletor do filtro da base, por cursor).
  app.get<{ Querystring: { search: string } }>('/tenants/search', {
    preHandler, schema: { tags, summary: 'Busca contas por nome ou slug para liberar o produto (até 20)', querystring: adminTenantSearchQuerySchema },
  }, async (request, reply) =>
    reply.status(200).send(ok({ items: await saverAdminUseCases.searchTenants.execute(actorOf(request), request.query.search) })));

  // ── Configuração do motor ───────────────────────────────────────────────────
  app.get('/settings', {
    preHandler, schema: { tags, summary: 'Configuração do motor de extração, padrões e faixas' },
  }, async (request, reply) => reply.status(200).send(ok(await saverAdminUseCases.getSettings.execute(actorOf(request)))));

  app.put<{ Body: { settings: unknown; expectedUpdatedAt: string | null } }>('/settings', {
    preHandler, schema: { tags, summary: 'Grava a configuração completa (409 se outro gravou antes; auditado)', body: adminSettingsBodySchema },
  }, async (request, reply) => {
    const { settings, expectedUpdatedAt } = request.body;
    const out = await saverAdminUseCases.updateSettings.execute({
      actor: actorOf(request), settings, expectedUpdatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : null,
    });
    return reply.status(200).send(ok(out));
  });
}
