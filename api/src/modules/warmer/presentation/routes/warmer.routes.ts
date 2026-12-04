import type { FastifyInstance } from 'fastify';
import { WarmerUnavailableError } from '../../../../shared/errors/internal/WarmerErrors';
import { authHook } from '../../../../shared/http/hooks/authHook';
import { tenantHook } from '../../../../shared/http/hooks/tenantHook';
import { warmerPanelUseCases as useCases } from '../../infrastructure/warmerPanelContainer';
import { isWarmerVisible, warmerAudienceHook } from '../hooks/warmerAudienceHook';
import {
  acceptTermBody,
  accessResponse,
  dedicatedSessionBody,
  dedicatedSessionResponse,
  enableBody,
  idParams,
  overviewResponse,
  plansResponse,
  sessionItemResponse,
  setActiveBody,
  termResponse,
} from '../schemas/warmer.schema';
import { ok, warmerActorOf } from './warmerHttp';

/*
 * Aquecedor da conta, registrado com `withProduct('WARMER', …)`: o gate de produto entra logo após o `tenantHook`.
 * Papel (`ADMIN` escreve, `OPERATOR` vê) só nos use cases.
 */
const preHandler = [authHook, warmerAudienceHook, tenantHook];
const tags = ['Warmer'];

type IdParams = { Params: { id: string } };

export async function warmerRoutes(app: FastifyInstance): Promise<void> {
  // Fora do gate (exceção em `UNGATED_PRODUCT_ROUTE_EXCEPTIONS`): nunca 403 nem 404.
  app.get('/access', {
    preHandler: [authHook],
    schema: { tags, summary: 'Se o item aparece no menu (audiência do produto)', response: { 200: accessResponse } },
  }, async (request, reply) => reply.status(200).send(ok({ visible: await isWarmerVisible(request) })));

  /*
   * Vitrine: quem não tem o plano precisa ver, então fica fora do gate de produto (exceção em
   * `UNGATED_PRODUCT_ROUTE_EXCEPTIONS`). Guarda = a de `/access` (membro da conta + audiência); fora dela, 404 como
   * nas demais rotas. Só o limite gravado de cada plano: nenhum dado de conta, nenhum preço.
   */
  app.get('/plans', {
    preHandler: [authHook],
    schema: { tags, summary: 'Limites gravados de cada plano, para a vitrine', response: { 200: plansResponse } },
  }, async (request, reply) => {
    if (!(await isWarmerVisible(request))) throw new WarmerUnavailableError();
    return reply.status(200).send(ok({ plans: await useCases.listPlanLimits.execute() }));
  });

  app.get('/overview', {
    preHandler,
    schema: { tags, summary: 'Vagas, termo e sessões com o estado do aquecimento', response: { 200: overviewResponse } },
  }, async (request, reply) => reply.status(200).send(ok(await useCases.getOverview.execute(warmerActorOf(request)))));

  app.post<{ Body: { version: string } }>('/term-acceptances', {
    preHandler,
    schema: { tags, summary: 'Aceita o termo de uso na versão lida (só ADMIN, auditado)', body: acceptTermBody, response: { 201: termResponse } },
  }, async (request, reply) => reply.status(201).send(ok(await useCases.acceptTerm.execute(warmerActorOf(request), request.body.version))));

  app.post<{ Body: { sessionId: string } }>('/numbers', {
    preHandler,
    schema: { tags, summary: 'Habilita a sessão WhatsApp conectada (só ADMIN, auditado)', body: enableBody, response: { 201: sessionItemResponse } },
  }, async (request, reply) => reply.status(201).send(ok(await useCases.enableNumber.execute(warmerActorOf(request), request.body.sessionId))));

  app.patch<IdParams & { Body: { active: boolean } }>('/numbers/:id', {
    preHandler,
    schema: { tags, summary: 'Pausa ou retoma o número (só ADMIN, auditado)', params: idParams, body: setActiveBody, response: { 200: sessionItemResponse } },
  }, async (request, reply) => {
    const out = await useCases.setNumberActive.execute(warmerActorOf(request), request.params.id, request.body.active);
    return reply.status(200).send(ok(out));
  });

  app.delete<IdParams>('/numbers/:id', {
    preHandler,
    schema: { tags, summary: 'Remove o número e encerra as conversas em andamento (só ADMIN, auditado)', params: idParams },
  }, async (request, reply) => {
    await useCases.removeNumber.execute(warmerActorOf(request), request.params.id);
    return reply.status(204).send();
  });

  app.post<IdParams>('/numbers/:id/resume-after-restriction', {
    preHandler,
    schema: { tags, summary: 'Retoma com uma conversa de teste após possível restrição (só ADMIN, auditado)', params: idParams, response: { 200: sessionItemResponse } },
  }, async (request, reply) => {
    const actor = warmerActorOf(request);
    const number = await useCases.resolveRestriction.execute({ actor, numberId: request.params.id, now: new Date() });
    return reply.status(200).send(ok(await useCases.getNumberItem.execute(actor, number.id)));
  });

  app.post<{ Body: { name: string; declaredPhone?: string | null } }>('/dedicated-sessions', {
    preHandler,
    schema: {
      tags,
      summary: 'Cria sessão só para aquecer; conectar segue em /sessions/:id/connect (só ADMIN, auditado)',
      body: dedicatedSessionBody,
      response: { 201: dedicatedSessionResponse },
    },
  }, async (request, reply) => reply.status(201).send(ok(await useCases.connectDedicated.execute(warmerActorOf(request), request.body))));
}
