import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { withProduct } from '../../../../app/productRoutes';
import { errorHandler } from '../../../../shared/http/errorHandler';
import type { WarmerSessionItemDTO } from '../../application/use-cases/warmerSessionView';
import { NOW, adminRow, engineSettings, warmerNumber } from '../../application/use-cases/warmerPanelFakes';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import { warmerRoutes } from './warmer.routes';
import { warmerAdminRoutes } from './warmerAdmin.routes';

/* Contrato HTTP sem banco: autenticação, conta e audiência falsas; use cases trocados por dublês. */
const st = vi.hoisted(() => ({ isSuperAdmin: false, role: 'ADMIN', memberOf: true, superAdminOnly: false, hasProduct: true }));

vi.mock('../../../../shared/database/prisma.client', () => ({ prisma: {} }));
vi.mock('../../../../shared/http/hooks/authHook', () => ({
  authHook: async (request: { user?: unknown }) => { request.user = { userId: 'u1', isSuperAdmin: st.isSuperAdmin }; },
}));
vi.mock('../../../../shared/http/hooks/tenantHook', () => ({
  tenantHook: async (request: { tenantContext?: unknown }) => {
    request.tenantContext = { userId: 'u1', tenantId: 't1', role: st.isSuperAdmin ? 'SUPER_ADMIN' : st.role, isSuperAdmin: st.isSuperAdmin };
  },
}));
vi.mock('../../../../shared/http/hooks/resolveMembership', () => ({
  resolveMembership: async () => { if (!st.memberOf) throw new Error('no'); },
}));
vi.mock('../../../tenants/infrastructure/featureAudience', () => ({
  featureAudienceReader: () => ({ superAdminOnly: async (key: string) => key === 'warmer' && st.superAdminOnly }),
}));

vi.mock('../../../tenants/infrastructure/productAccessContainer', () => ({
  productAccessReader: () => ({ has: async (_tenantId: string, product: string) => product === 'WARMER' && st.hasProduct }),
}));

const uc = vi.hoisted(() => {
  const group = () => new Proxy({} as Record<string, Record<'execute' | 'list' | 'create' | 'update' | 'register' | 'setEnabled', ReturnType<typeof vi.fn>>>, {
    get: (target, name: string) => (target[name] ??= {
      execute: vi.fn(), list: vi.fn(), create: vi.fn(), update: vi.fn(), register: vi.fn(), setEnabled: vi.fn(),
    }),
  });
  return { panel: group(), platform: group() };
});
vi.mock('../../infrastructure/warmerPanelContainer', () => ({ warmerPanelUseCases: uc.panel, warmerPlatformUseCases: uc.platform }));

const item: WarmerSessionItemDTO = {
  sessionId: 's1', name: 'Vendas', phone: '5511999990001', sessionStatus: 'CONNECTED', dedicated: false,
  number: { id: 'n1', state: 'WARMING', pauseReason: null, day: 4, phase: 2 }, unavailableReason: null,
};

let app: FastifyInstance;
beforeEach(async () => {
  Object.assign(st, { isSuperAdmin: false, role: 'ADMIN', memberOf: true, superAdminOnly: false, hasProduct: true });
  app = Fastify();
  app.setErrorHandler(errorHandler);
  const reader = { has: async () => st.hasProduct, list: async () => [], invalidate: () => undefined };
  await app.register(withProduct('WARMER', warmerRoutes, { reader, mode: 'off' }), { prefix: '/warmer' });
  await app.register(warmerAdminRoutes, { prefix: '/admin/warmer' });
});
afterEach(async () => {
  vi.clearAllMocks();
  await app.close();
});

const send = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { 'x-tenant-id': 't1' } });

describe('audiência e gate de produto', () => {
  it('audiência fechada e conta sem o produto: 404 antes do 403 de produto; access diz só que não aparece', async () => {
    Object.assign(st, { superAdminOnly: true, hasProduct: false });
    for (const [method, url, body] of [
      ['GET', '/warmer/overview'], ['POST', '/warmer/numbers', { sessionId: 's1' }], ['DELETE', '/warmer/numbers/n1'],
      ['POST', '/warmer/dedicated-sessions', { name: 'x' }], ['POST', '/warmer/numbers/n1/resume-after-restriction'],
    ] as const) {
      const res = await send(method, url, body);
      expect([res.statusCode, res.json().error.code]).toEqual([404, 'WARMER_UNAVAILABLE']);
    }
    expect((await send('GET', '/warmer/access')).json()).toEqual({ success: true, data: { visible: false } });
  });

  it('audiência fechada e conta com o produto ativo: vê e usa; quem não é da conta segue sem ver', async () => {
    st.superAdminOnly = true;
    uc.panel.getOverview!.execute.mockResolvedValue({ slots: { used: 0, limit: 5 }, term: { version: 'v', accepted: false }, canManage: true, sessions: [] });
    expect((await send('GET', '/warmer/overview')).statusCode).toBe(200);
    expect((await send('GET', '/warmer/access')).json().data.visible).toBe(true);
    st.memberOf = false;
    expect((await send('GET', '/warmer/overview')).json().error.code).toBe('WARMER_UNAVAILABLE');
    expect((await send('GET', '/warmer/access')).json().data.visible).toBe(false);
  });

  it('aberta e sem o produto: 403, mas o item aparece (com cadeado)', async () => {
    st.hasProduct = false;
    expect((await send('GET', '/warmer/overview')).json().error.code).toBe('PRODUCT_UNAVAILABLE');
    expect((await send('GET', '/warmer/access')).json().data.visible).toBe(true);
    st.memberOf = false;
    expect((await send('GET', '/warmer/access')).json().data.visible).toBe(false);
  });

  it('super admin passa pela audiência e pelo gate', async () => {
    Object.assign(st, { isSuperAdmin: true, superAdminOnly: true, hasProduct: false });
    uc.panel.getOverview!.execute.mockResolvedValue({ slots: { used: 0, limit: 0 }, term: { version: 'v', accepted: false }, canManage: true, sessions: [] });
    expect((await send('GET', '/warmer/overview')).statusCode).toBe(200);
    expect(uc.panel.getOverview!.execute).toHaveBeenCalledWith({ tenantId: 't1', userId: 'u1', role: 'SUPER_ADMIN' });
    expect((await send('GET', '/warmer/access')).json().data.visible).toBe(true);
  });
});

describe('GET /warmer/plans (vitrine)', () => {
  const PLANS = [{ planSlug: 'WARMER_LITE', numbers: 2 }, { planSlug: 'WARMER_PRO', numbers: 8 }, { planSlug: 'WARMER_MAX', numbers: 0 }];
  beforeEach(() => {
    uc.panel.listPlanLimits!.execute.mockResolvedValue(PLANS.map((p) => ({ ...p, price: 29.9, tenantId: 't1' })));
  });

  it('aberta e conta sem o produto: lê os limites (fora do gate), só com o que a vitrine mostra', async () => {
    await app.close();
    app = Fastify();
    app.setErrorHandler(errorHandler);
    const reader = { has: async () => false, list: async () => [], invalidate: () => undefined };
    await app.register(withProduct('WARMER', warmerRoutes, { reader, mode: 'enforce' }), { prefix: '/warmer' });
    st.hasProduct = false;
    expect((await send('GET', '/warmer/overview')).json().error.code).toBe('PRODUCT_UNAVAILABLE');
    const res = await send('GET', '/warmer/plans');
    expect([res.statusCode, res.json()]).toEqual([200, { success: true, data: { plans: PLANS } }]);
  });

  it('audiência fechada: conta com o produto e super admin leem; as demais 404, sem ler os presets', async () => {
    st.superAdminOnly = true;
    expect((await send('GET', '/warmer/plans')).json().data.plans).toEqual(PLANS);
    st.hasProduct = false;
    const denied = await send('GET', '/warmer/plans');
    expect([denied.statusCode, denied.json().error.code]).toEqual([404, 'WARMER_UNAVAILABLE']);
    expect(uc.panel.listPlanLimits!.execute).toHaveBeenCalledTimes(1);
    st.isSuperAdmin = true;
    expect((await send('GET', '/warmer/plans')).statusCode).toBe(200);
  });

  it('quem não é da conta não lê, mesmo com a audiência aberta', async () => {
    st.memberOf = false;
    expect((await send('GET', '/warmer/plans')).statusCode).toBe(404);
    expect(uc.panel.listPlanLimits!.execute).not.toHaveBeenCalled();
  });
});

describe('rotas da conta', () => {
  it('a resposta corta qualquer campo fora do contrato (WARM-16)', async () => {
    const leaky = { ...item, partners: ['x'], number: { ...item.number, healthScore: 50, sent: 9 } };
    uc.panel.getOverview!.execute.mockResolvedValue({
      slots: { used: 1, limit: 5, sent: 9 }, term: { version: 'v', accepted: true }, canManage: true, sessions: [leaky], today: {},
      plan: { phases: [{ phase: 1, fromDay: 1, untilDay: 3, messagesPerDay: [8, 16], newPartnersPerDay: 2 }, { phase: 2, fromDay: 4, untilDay: null, mediaPercent: 5 }], sent: 9 },
    });
    expect((await send('GET', '/warmer/overview')).json().data).toEqual({
      slots: { used: 1, limit: 5 }, term: { version: 'v', accepted: true }, canManage: true, sessions: [item],
      plan: { phases: [{ phase: 1, fromDay: 1, untilDay: 3 }, { phase: 2, fromDay: 4, untilDay: null }] },
    });
  });

  it('habilitar, pausar, remover e conectar dedicada passam o ator e o corpo', async () => {
    const actor = { tenantId: 't1', userId: 'u1', role: 'ADMIN' };
    uc.panel.enableNumber!.execute.mockResolvedValue(item);
    uc.panel.setNumberActive!.execute.mockResolvedValue({ ...item, number: null, unavailableReason: 'NOT_CONNECTED' });
    uc.panel.connectDedicated!.execute.mockResolvedValue({ sessionId: 's9', name: 'Chip', declaredPhone: null, status: 'PENDING' });

    const enabled = await send('POST', '/warmer/numbers', { sessionId: 's1' });
    expect([enabled.statusCode, enabled.json().data]).toEqual([201, item]);
    expect(uc.panel.enableNumber!.execute).toHaveBeenCalledWith(actor, 's1');
    const patched = await send('PATCH', '/warmer/numbers/n1', { active: false });
    expect(patched.json().data.number).toBeNull();
    expect(uc.panel.setNumberActive!.execute).toHaveBeenCalledWith(actor, 'n1', false);
    expect((await send('DELETE', '/warmer/numbers/n1')).statusCode).toBe(204);
    const dedicated = await send('POST', '/warmer/dedicated-sessions', { name: 'Chip', declaredPhone: null });
    expect([dedicated.statusCode, dedicated.json().data.declaredPhone]).toEqual([201, null]);
  });

  it('retomar após restrição responde com a sessão atualizada', async () => {
    uc.panel.resolveRestriction!.execute.mockResolvedValue(warmerNumber());
    uc.panel.getNumberItem!.execute.mockResolvedValue(item);
    const res = await send('POST', '/warmer/numbers/n1/resume-after-restriction');
    expect(res.json().data).toEqual(item);
    expect(uc.panel.resolveRestriction!.execute).toHaveBeenCalledWith(expect.objectContaining({ numberId: 'n1', actor: expect.objectContaining({ tenantId: 't1' }) }));
  });
});

describe('rotas do super admin', () => {
  it('ADMIN de conta recebe 403 em todas', async () => {
    for (const [method, url, body] of [
      ['GET', '/admin/warmer/overview'], ['GET', '/admin/warmer/map?window=24h'], ['GET', '/admin/warmer/numbers'],
      ['GET', '/admin/warmer/numbers/n1'], ['POST', '/admin/warmer/numbers/n1/actions', { action: 'PAUSE' }],
      ['GET', '/admin/warmer/restrictions'], ['GET', '/admin/warmer/exchanges'], ['GET', '/admin/warmer/exchanges/d1'],
      ['GET', '/admin/warmer/settings'], ['PUT', '/admin/warmer/settings', { settings: {}, expectedUpdatedAt: null }],
      ['GET', '/admin/warmer/tenants?search=loja'], ['GET', '/admin/warmer/tenants/t1/extra-numbers'], ['PUT', '/admin/warmer/tenants/t1/extra-numbers', { extraNumbers: 1 }],
      ['GET', '/admin/warmer/scripts'], ['POST', '/admin/warmer/scripts', { title: 'x', turns: [] }],
      ['PATCH', '/admin/warmer/scripts/s1', { enabled: false }], ['GET', '/admin/warmer/media'],
      ['POST', '/admin/warmer/media', { uploadId: 'u', kind: 'IMAGE' }], ['PATCH', '/admin/warmer/media/m1', { enabled: false }],
    ] as const) expect([url, (await send(method, url, body)).statusCode]).toEqual([url, 403]);
  });

  describe('como super admin', () => {
    beforeEach(() => { st.isSuperAdmin = true; });

    it('números: filtros tipados e datas em ISO', async () => {
      uc.platform.listNumbers!.execute.mockResolvedValue({ items: [{ ...adminRow(), state: 'WARMING', day: 1, phase: 1 }], nextCursor: 'c2' });
      const res = await send('GET', '/admin/warmer/numbers?status=ACTIVE&search=loja&cursor=c1');
      expect(uc.platform.listNumbers!.execute).toHaveBeenCalledWith({ userId: 'u1', isSuperAdmin: true }, { status: 'ACTIVE', search: 'loja' }, 'c1');
      expect(res.json().data).toMatchObject({
        nextCursor: 'c2',
        items: [{ id: 'n1', tenantName: 'Loja', state: 'WARMING', enrolledAt: '2026-12-01T12:00:00.000Z', breaker: { state: 'CLOSED', until: null }, openRestriction: null }],
      });
      expect((await send('GET', '/admin/warmer/numbers?status=XX')).statusCode).toBe(400);
    });

    it('restrições: `open` chega como booleano', async () => {
      uc.platform.listRestrictions!.execute.mockResolvedValue({ items: [], nextCursor: null });
      await send('GET', '/admin/warmer/restrictions?open=false');
      expect(uc.platform.listRestrictions!.execute).toHaveBeenCalledWith(expect.anything(), { open: false }, undefined);
    });

    it('a configuração chega inteira ao use case, inclusive campo desconhecido (quem recusa é o domínio)', async () => {
      const settings = { ...engineSettings(), unknown: 1 };
      uc.platform.updateSettings!.execute.mockResolvedValue({ settings: engineSettings(), defaults: engineSettings(), updatedAt: NOW, updatedById: 'u1' });
      const res = await send('PUT', '/admin/warmer/settings', { settings, expectedUpdatedAt: NOW.toISOString() });
      expect(uc.platform.updateSettings!.execute).toHaveBeenCalledWith({ actor: { userId: 'u1', isSuperAdmin: true }, settings, expectedUpdatedAt: NOW });
      expect(res.json().data).toMatchObject({ updatedAt: NOW.toISOString(), settings: { phases: expect.any(Array) } });
    });

    it('primeira gravação da configuração com data nula', async () => {
      uc.platform.updateSettings!.execute.mockResolvedValue({ settings: engineSettings(), defaults: engineSettings(), updatedAt: NOW, updatedById: 'u1' });
      await send('PUT', '/admin/warmer/settings', { settings: engineSettings(), expectedUpdatedAt: null });
      expect(uc.platform.updateSettings!.execute).toHaveBeenCalledWith(expect.objectContaining({ expectedUpdatedAt: null }));
    });

    it('mídia: o upload é do usuário na conta ativa; 200 quando o arquivo já existia', async () => {
      const asset = { id: 'm1', kind: WarmerMessageKind.IMAGE, url: '/x.jpg', mimeType: 'image/jpeg', sizeBytes: 10, enabled: true, createdById: 'u1', createdAt: NOW };
      uc.platform.media!.register.mockResolvedValue({ asset, created: false });
      const res = await send('POST', '/admin/warmer/media', { uploadId: 'up1', kind: 'IMAGE' });
      expect(uc.platform.media!.register).toHaveBeenCalledWith({ uploadId: 'up1', kind: 'IMAGE', tenantId: 't1', userId: 'u1' });
      expect([res.statusCode, res.json().data.url]).toEqual([200, '/x.jpg']);
    });

    it('roteiro nasce ligado se não disser o contrário', async () => {
      uc.platform.scripts!.create.mockResolvedValue({ id: 's', title: 'Oi', turns: [['a'], ['b']], enabled: true, updatedById: 'u1', updatedAt: NOW });
      expect((await send('POST', '/admin/warmer/scripts', { title: 'Oi', turns: [['a'], ['b']] })).statusCode).toBe(201);
      expect(uc.platform.scripts!.create).toHaveBeenCalledWith({ title: 'Oi', turns: [['a'], ['b']], enabled: true }, 'u1');
    });

    it('ação responde com o número relido; ação desconhecida = 400', async () => {
      uc.platform.getNumber!.execute.mockResolvedValue({ number: { ...adminRow(), state: 'PAUSED', day: 1, phase: 1 }, last7Days: {} });
      expect((await send('POST', '/admin/warmer/numbers/n1/actions', { action: 'PAUSE' })).json().data).toMatchObject({ id: 'n1', state: 'PAUSED' });
      expect(uc.platform.numberAction!.execute).toHaveBeenCalledWith(expect.anything(), 'n1', 'PAUSE');
      expect((await send('POST', '/admin/warmer/numbers/n1/actions', { action: 'BAN' })).statusCode).toBe(400);
    });
  });
});
