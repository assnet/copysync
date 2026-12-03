import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { SessionIngestionMode } from '../../domain/enums/SessionIngestionMode';
import { PrismaGroupMonitorRepository } from '../../../automation/infrastructure/repositories/PrismaGroupMonitorRepository';
import { PrismaOfferGeneratorConfigRepository } from '../../../campaigns/infrastructure/repositories/PrismaOfferGeneratorConfigRepository';
import { PrismaSendQueueReader } from '../../../campaigns/infrastructure/repositories/PrismaSendQueueReader';
import { PrismaLinkRotationSessionReader } from '../../../link-rotation/infrastructure/repositories/PrismaLinkRotationSessionReader';
import { PrismaSaverSessionReader } from '../../../saver/infrastructure/repositories/PrismaSaverSessionReader';
import { PrismaLiveFeatureUsageReader } from '../../../metrics/infrastructure/repositories/PrismaLiveFeatureUsageReader';
import { PrismaSessionProfileReader } from './PrismaSessionProfileReader';
import { PrismaSessionRepository } from './PrismaSessionRepository';

/** Sessão só de aquecimento × limite de sessões e produtos, contra Postgres local. */
const repo = new PrismaSessionRepository();
const limit = (n: number) => ({ key: 'whatsapp_sessions', limit: n, engine: 'baileys' });
let tenantId = '';
const full = (name = 'completa') => repo.create({ tenantId, name, engine: 'baileys' });
const dedicated = (name = 'aquecer') => repo.createDedicated({ tenantId, name, declaredPhone: '5511988887777' });

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: 'int', slug: `int-dedicated-${Date.now()}` } })).id;
});
beforeEach(async () => { await prisma.session.deleteMany({ where: { tenantId } }); });
afterAll(async () => {
  await prisma.session.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.$disconnect();
});

describe('limite de sessões do plano', () => {
  it('1 completa + 3 dedicadas com limite 1: não cria a 2ª completa e a contagem ignora as dedicadas', async () => {
    for (const n of ['a', 'b', 'c']) await dedicated(n);
    const first = await repo.createWithinLimit({ tenantId, name: 'ok', engine: 'baileys' }, limit(1));
    expect(first.ingestionMode).toBe(SessionIngestionMode.FULL);
    await expect(repo.createWithinLimit({ tenantId, name: 'x', engine: 'baileys' }, limit(1))).rejects.toBeInstanceOf(PlanLimitReachedError);
    expect(await repo.countByEngine(tenantId)).toEqual({ baileys: 1 });
    expect(await repo.findAllByTenant(tenantId)).toHaveLength(4);
  });
});

describe('createDedicated', () => {
  it('grava sessão WhatsApp pendente no modo leve; leitor de perfil devolve o modo', async () => {
    const s = await dedicated();
    expect(s).toMatchObject({ tenantId, engine: 'baileys', status: 'PENDING', declaredPhone: '5511988887777', ingestionMode: 'WARMER' });
    expect(s.isDedicatedToWarming()).toBe(true);
    const profiles = new PrismaSessionProfileReader(prisma);
    expect(await profiles.profileOf(s.id)).toBe('WARMER');
    expect(await profiles.profileOf((await full()).id)).toBe('FULL');
    expect(await profiles.profileOf('inexistente')).toBe('FULL');
  });

  it('na transação de quem chama: rollback desfaz e duas criações simultâneas respeitam 1 vaga', async () => {
    await expect(prisma.$transaction(async (tx) => {
      await repo.createDedicated({ tenantId, name: 'desfeita' }, tx);
      throw new Error('sem vaga');
    })).rejects.toThrow('sem vaga');
    expect(await repo.findAllByTenant(tenantId)).toHaveLength(0);

    const createWithinOneSlot = () => prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'warmer-limit:' + tenantId}::text))`;
      if (await tx.session.count({ where: { tenantId, ingestionMode: 'WARMER', deletedAt: null } }) >= 1) throw new Error('sem vaga');
      return repo.createDedicated({ tenantId, name: 'vaga' }, tx);
    });
    const results = await Promise.allSettled([createWithinOneSlot(), createWithinOneSlot()]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });
});

describe('produtos não veem nem aceitam a sessão dedicada', () => {
  it('gerador, caçador, monitoramento, rodízio, Saver e fila de envios', async () => {
    const ok = (await full()).id;
    const no = (await dedicated()).id;

    const offers = new PrismaOfferGeneratorConfigRepository(prisma);
    expect((await offers.findSession(tenantId, ok))?.id).toBe(ok);
    expect(await offers.findSession(tenantId, no)).toBeNull();
    expect((await offers.findSessions(tenantId, [ok, no])).map((s) => s.id)).toEqual([ok]);

    const monitors = new PrismaGroupMonitorRepository(prisma);
    expect(await monitors.sessionExists(tenantId, ok)).toBe(true);
    expect(await monitors.sessionExists(tenantId, no)).toBe(false);

    const links = new PrismaLinkRotationSessionReader(prisma);
    expect((await links.listByTenant(tenantId)).map((s) => s.id)).toEqual([ok]);
    expect(await links.findById(tenantId, no)).toBeNull();
    expect((await links.findById(tenantId, ok))?.id).toBe(ok);

    const saver = new PrismaSaverSessionReader(prisma);
    expect((await saver.findById(tenantId, ok))?.id).toBe(ok);
    expect(await saver.findById(tenantId, no)).toBeNull();

    const queue = await new PrismaSendQueueReader(prisma).read(tenantId, {
      since: new Date(0), openLimitPerSession: 5, recentLimitPerSession: 5,
    } as Parameters<PrismaSendQueueReader['read']>[1]);
    expect(queue.sessions.map((s) => s.id)).toEqual([ok]);
  });

  it('adoção, boot e lease continuam vendo a dedicada', async () => {
    const s = await dedicated();
    await prisma.session.update({ where: { id: s.id }, data: { status: 'CONNECTED' } });
    expect((await repo.findActiveSessionsForBootstrap()).map((x) => x.id)).toContain(s.id);
    expect((await repo.findActiveSessionsWithoutLiveLease()).map((x) => x.id)).toContain(s.id);
  });
});
