import type { FastifyInstance } from 'fastify';
import { authHook } from '../../../../shared/http/hooks/authHook';
import { tenantHook } from '../../../../shared/http/hooks/tenantHook';
import type { WarmerAdminAction } from '../../application/use-cases/AdminWarmerNumberActionUseCase';
import type { WarmerScriptInput } from '../../application/use-cases/WarmerScriptUseCases';
import type { WarmerAdminNumberFilter } from '../../domain/contracts/IWarmerAdminReader';
import type { WarmerMediaKind } from '../../domain/entities/WarmerEntities';
import type { WarmerDialogueStatus } from '../../domain/enums/WarmerEnums';
import { warmerPlatformUseCases as useCases } from '../../infrastructure/warmerPanelContainer';
import { warmerSuperAdminHook } from '../hooks/warmerSuperAdminHook';
import { WarmerAdminPresenter as present } from '../presenters/WarmerAdminPresenter';
import {
  actionBody,
  createScriptBody,
  exchangesQuery,
  extraNumbersBody,
  idParams,
  mapQuery,
  numbersQuery,
  registerMediaBody,
  restrictionsQuery,
  setMediaEnabledBody,
  settingsBody,
  tenantParams,
  tenantsQuery,
  updateScriptBody,
} from '../schemas/warmer.schema';
import { ok, platformActorOf } from './warmerHttp';

/*
 * Painel do super admin, de todas as contas: fora do gate de produto e da audiência. Listas por cursor assinado, sem
 * `limit`. Roteiros e acervo são da plataforma e só têm esta porta.
 */
const preHandler = [authHook, warmerSuperAdminHook];
const tags = ['Warmer (admin)'];

type IdParams = { Params: { id: string } };
type TenantParams = { Params: { tenantId: string } };
type ExchangesQuery = { status?: WarmerDialogueStatus; numberId?: string; from?: string; to?: string; cursor?: string };

export async function warmerAdminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/overview', {
    preHandler, schema: { tags, summary: 'Motor, números, conversas e mensagens do dia, cobertura e tendência' },
  }, async (request, reply) => reply.status(200).send(ok(await useCases.getOverview.execute(platformActorOf(request)))));

  app.get<{ Querystring: { window: string; focus?: string } }>('/map', {
    preHandler, schema: { tags, summary: 'Mapa de trocas na janela 24h, 7d ou 30d', querystring: mapQuery },
  }, async (request, reply) => reply.status(200).send(ok(present.map(await useCases.getMap.execute(platformActorOf(request), request.query)))));

  // ── Números ────────────────────────────────────────────────────────────────
  app.get<{ Querystring: WarmerAdminNumberFilter & { cursor?: string } }>('/numbers', {
    preHandler, schema: { tags, summary: 'Números de todas as contas (cursor assinado e filtros)', querystring: numbersQuery },
  }, async (request, reply) => {
    const { cursor, ...filter } = request.query;
    const page = await useCases.listNumbers.execute(platformActorOf(request), filter, cursor);
    return reply.status(200).send(ok({ items: page.items.map(present.number), nextCursor: page.nextCursor }));
  });

  app.get<IdParams>('/numbers/:id', {
    preHandler, schema: { tags, summary: 'Número com os totais dos últimos 7 dias', params: idParams },
  }, async (request, reply) => {
    const out = await useCases.getNumber.execute(platformActorOf(request), request.params.id);
    return reply.status(200).send(ok({ number: present.number(out.number), last7Days: out.last7Days }));
  });

  app.post<IdParams & { Body: { action: WarmerAdminAction } }>('/numbers/:id/actions', {
    preHandler, schema: { tags, summary: 'Pausa, retoma, remove ou rearma o disjuntor (auditado)', params: idParams, body: actionBody },
  }, async (request, reply) => {
    const actor = platformActorOf(request);
    await useCases.numberAction.execute(actor, request.params.id, request.body.action);
    const { number } = await useCases.getNumber.execute(actor, request.params.id);
    return reply.status(200).send(ok(present.number(number)));
  });

  app.get<{ Querystring: { open?: boolean; numberId?: string; cursor?: string } }>('/restrictions', {
    preHandler, schema: { tags, summary: 'Possíveis restrições detectadas, com a evidência (cursor assinado)', querystring: restrictionsQuery },
  }, async (request, reply) => {
    const { cursor, ...filter } = request.query;
    const page = await useCases.listRestrictions.execute(platformActorOf(request), filter, cursor);
    return reply.status(200).send(ok({ items: page.items.map(present.restriction), nextCursor: page.nextCursor }));
  });

  // ── Trocas ─────────────────────────────────────────────────────────────────
  app.get<{ Querystring: ExchangesQuery }>('/exchanges', {
    preHandler, schema: { tags, summary: 'Conversas entre números (cursor assinado e filtros)', querystring: exchangesQuery },
  }, async (request, reply) => {
    const { cursor, from, to, ...rest } = request.query;
    const filter = { ...rest, from: from ? new Date(from) : undefined, to: to ? new Date(to) : undefined };
    const page = await useCases.listExchanges.execute(platformActorOf(request), filter, cursor);
    return reply.status(200).send(ok({ items: page.items.map(present.exchange), nextCursor: page.nextCursor }));
  });

  app.get<IdParams>('/exchanges/:id', {
    preHandler, schema: { tags, summary: 'Conversa com os turnos', params: idParams },
  }, async (request, reply) => {
    const out = await useCases.getExchange.execute(platformActorOf(request), request.params.id);
    return reply.status(200).send(ok(present.exchangeDetail(out)));
  });

  // ── Configuração e vagas ───────────────────────────────────────────────────
  app.get('/settings', {
    preHandler, schema: { tags, summary: 'Configuração do motor e padrões' },
  }, async (request, reply) => reply.status(200).send(ok(present.settings(await useCases.getSettings.execute(platformActorOf(request))))));

  app.put<{ Body: { settings: unknown; expectedUpdatedAt: string | null } }>('/settings', {
    preHandler, schema: { tags, summary: 'Grava a configuração completa (409 se outro gravou antes; auditado)', body: settingsBody },
  }, async (request, reply) => {
    const { settings, expectedUpdatedAt } = request.body;
    const out = await useCases.updateSettings.execute({
      actor: platformActorOf(request), settings, expectedUpdatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : null,
    });
    return reply.status(200).send(ok(present.settings(out)));
  });

  app.get<{ Querystring: { search: string } }>('/tenants', {
    preHandler, schema: { tags, summary: 'Busca contas por nome ou slug para liberar o produto (até 20)', querystring: tenantsQuery },
  }, async (request, reply) =>
    reply.status(200).send(ok({ items: await useCases.searchTenants.execute(platformActorOf(request), request.query.search) })));

  app.get<TenantParams>('/tenants/:tenantId/extra-numbers', {
    preHandler, schema: { tags, summary: 'Vagas da conta: plano, extras e uso', params: tenantParams },
  }, async (request, reply) =>
    reply.status(200).send(ok(await useCases.getExtraNumbers.execute(platformActorOf(request), request.params.tenantId))));

  app.put<TenantParams & { Body: { extraNumbers: number } }>('/tenants/:tenantId/extra-numbers', {
    preHandler, schema: { tags, summary: 'Define os números extras da conta (auditado)', params: tenantParams, body: extraNumbersBody },
  }, async (request, reply) => {
    const out = await useCases.setExtraNumbers.execute(platformActorOf(request), request.params.tenantId, request.body.extraNumbers);
    return reply.status(200).send(ok(out));
  });

  // ── Conteúdo ───────────────────────────────────────────────────────────────
  app.get('/scripts', {
    preHandler, schema: { tags, summary: 'Roteiros da plataforma' },
  }, async (_request, reply) => reply.status(200).send(ok({ scripts: (await useCases.scripts.list()).map(present.script) })));

  app.post<{ Body: Omit<WarmerScriptInput, 'enabled'> & { enabled?: boolean } }>('/scripts', {
    preHandler, schema: { tags, summary: 'Cria roteiro (auditado)', body: createScriptBody },
  }, async (request, reply) => {
    const out = await useCases.scripts.create({ ...request.body, enabled: request.body.enabled ?? true }, request.user.userId);
    return reply.status(201).send(ok(present.script(out)));
  });

  app.patch<IdParams & { Body: Partial<WarmerScriptInput> }>('/scripts/:id', {
    preHandler, schema: { tags, summary: 'Edita, liga ou desliga o roteiro (auditado)', params: idParams, body: updateScriptBody },
  }, async (request, reply) => {
    const out = await useCases.scripts.update(request.params.id, request.body, request.user.userId);
    return reply.status(200).send(ok(present.script(out)));
  });

  app.get('/media', {
    preHandler, schema: { tags, summary: 'Acervo de mídia da plataforma' },
  }, async (_request, reply) => reply.status(200).send(ok({ assets: (await useCases.media.list()).map(present.media) })));

  app.post<{ Body: { uploadId: string; kind: WarmerMediaKind } }>('/media', {
    // `tenantHook`: o upload em partes pertence ao usuário na conta ativa.
    preHandler: [...preHandler, tenantHook],
    schema: { tags, summary: 'Inclui no acervo um upload em partes concluído (auditado)', body: registerMediaBody },
  }, async (request, reply) => {
    const { tenantId, userId } = request.tenantContext;
    const { asset, created } = await useCases.media.register({ ...request.body, tenantId, userId });
    return reply.status(created ? 201 : 200).send(ok(present.media(asset)));
  });

  app.patch<IdParams & { Body: { enabled: boolean } }>('/media/:id', {
    preHandler, schema: { tags, summary: 'Liga ou desliga a mídia (auditado)', params: idParams, body: setMediaEnabledBody },
  }, async (request, reply) => {
    const out = await useCases.media.setEnabled(request.params.id, request.body.enabled, request.user.userId);
    return reply.status(200).send(ok(present.media(out)));
  });
}
