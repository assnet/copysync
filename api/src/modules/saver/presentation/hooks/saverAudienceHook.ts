import type { FastifyRequest } from 'fastify';
import { resolveMembership } from '../../../../shared/http/hooks/resolveMembership';
import { SaverUnavailableError } from '../../../../shared/errors/internal/SaverExportErrors';
import { SAVER_AUDIENCE_KEY } from '../../../tenants/domain/featureAudience';
import { saverAudience } from '../../infrastructure/saverContainer';

/*
 * Audiência do Saver (SAVER-47, design §2.3). Chave `saver` em `platform_settings.feature_audience`, lida a cada
 * pedido (nunca gravada = `SAVER_AUDIENCE`). Ligada ("Só super admin"): super admin e contas com o produto `SAVER`
 * ativo (liberado à mão pelo super admin ou comprado); para as demais o item nem aparece. Desligada: passa quem o
 * gate de produto deixou. Mesma regra do Aquecedor: sem ela, a conta que o super admin libera não enxergaria o módulo.
 */

const superAdminOnly = (): Promise<boolean> => saverAudience.reader().superAdminOnly(SAVER_AUDIENCE_KEY);
const hasProduct = (tenantId: string): Promise<boolean> => saverAudience.products().has(tenantId, 'SAVER');

/**
 * preHandler das rotas `/saver/*`, logo após o gate de produto (que já devolveu 403 `PRODUCT_UNAVAILABLE` a quem não
 * tem o produto e deixou o super admin passar, piloto incluído). O produto é conferido de novo aqui para a regra não
 * depender da ordem dos hooks: audiência ligada e conta sem o produto → 403 `SAVER_UNAVAILABLE` (lança, AGENTS §14).
 */
export async function saverAudienceHook(request: FastifyRequest): Promise<void> {
  if (request.user?.isSuperAdmin === true) return;
  if (!(await superAdminOnly())) return;
  if (await hasProduct(request.tenantContext.tenantId)) return;
  throw new SaverUnavailableError();
}

/**
 * `GET /saver/access` (só `authHook`): diz ao painel se o item Saver aparece, sem 403. Sempre exige membro válido do
 * tenant do `X-Tenant-Id` (mesma validação do `tenantHook`; sem header ou membro inválido = invisível), menos para o
 * super admin. Aberta → todo membro (o cadeado vem do acesso por produto). Ligada → além disso, produto ativo.
 */
export async function isSaverVisible(request: FastifyRequest): Promise<boolean> {
  const { userId, isSuperAdmin } = request.user;
  if (isSuperAdmin === true) return true;
  const header = request.headers['x-tenant-id'];
  if (typeof header !== 'string' || !header) return false;
  try {
    await resolveMembership(userId, header, false);
  } catch {
    return false;
  }
  if (!(await superAdminOnly())) return true;
  try {
    return await hasProduct(header);
  } catch {
    // Leitura do produto falhou: o item some em vez de a rota de visibilidade cair.
    return false;
  }
}
