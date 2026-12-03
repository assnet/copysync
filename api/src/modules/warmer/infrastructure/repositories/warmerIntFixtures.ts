import { randomUUID } from 'node:crypto';
import { prisma } from '../../../../shared/database/prisma.client';
import type { WarmerNumber } from '../../domain/entities/WarmerEntities';
import { PrismaSessionRepository } from '../../../sessions/infrastructure/repositories/PrismaSessionRepository';
import { PrismaWarmerNumberRepository } from './PrismaWarmerNumberRepository';

/** Dados dos testes de integração do Aquecedor (só `*.int.test.ts`). Cada arquivo usa um `prefix` e limpa no fim. */
export function warmerFixtures(prefix: string) {
  const run = `int-wm-${prefix}-${Date.now()}`;
  let seq = 0;
  const numbers = new PrismaWarmerNumberRepository(prisma, (data, tx) => new PrismaSessionRepository().createDedicated(data, tx));

  const tenant = async (): Promise<string> =>
    (await prisma.tenant.create({ data: { name: run, slug: `${run}-${(seq += 1)}` } })).id;

  const session = async (
    tenantId: string,
    over: { owner?: string | null; leaseMs?: number; phone?: string | null; status?: string; engine?: string; dedicated?: boolean; connectedAt?: Date } = {},
  ): Promise<string> => {
    const row = await prisma.session.create({
      data: {
        tenantId,
        name: 'sessão',
        engine: over.engine ?? 'baileys',
        phone: over.phone === undefined ? `55${String(Date.now()).slice(-8)}${String((seq += 1)).padStart(4, '0')}` : over.phone,
        status: (over.status ?? 'CONNECTED') as 'CONNECTED',
        ingestionMode: over.dedicated ? 'WARMER' : 'FULL',
        ownerWorkerId: over.owner === undefined ? `${run}-w1` : over.owner,
        leaseUntil: new Date(Date.now() + (over.leaseMs ?? 10 * 60_000)),
        lastConnectedAt: over.connectedAt ?? new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    return row.id;
  };

  /** Número ativo em conta própria, com a sessão do worker `owner`. */
  const enrolled = async (over: Parameters<typeof session>[1] & { tenantId?: string; now?: Date } = {}): Promise<WarmerNumber> => {
    const tenantId = over.tenantId ?? (await tenant());
    const sessionId = await session(tenantId, over);
    return numbers.enableWithinLimit({ tenantId, sessionId, now: over.now ?? new Date('2026-12-01T12:00:00.000Z') }, 100);
  };

  return {
    run,
    worker1: `${run}-w1`,
    worker2: `${run}-w2`,
    uid: () => randomUUID(),
    numbers,
    tenant,
    session,
    enrolled,
    cleanup: async () => {
      await prisma.tenant.deleteMany({ where: { slug: { startsWith: run } } });
      await prisma.$disconnect();
    },
  };
}
