import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { CachedWarmerPeerSuppression } from './CachedWarmerPeerSuppression';
import { PrismaSuppressionSessionSource } from './PrismaSuppressionSessionSource';

const stamp = Date.now();
const phoneOf = (n: number) => `55${stamp}${n}`;
const ids: Record<string, string> = {};

/** `sessionPhone` diferente do habilitado = sessão pareada de novo com outro número. */
async function session(tag: string, opts: { phone: string; status?: string; mode?: string; sessionPhone?: string }) {
  const tenant = await prisma.tenant.create({ data: { name: tag, slug: `int-wm-sup-${stamp}-${tag}` } });
  const row = await prisma.session.create({
    data: { tenantId: tenant.id, name: tag, phone: opts.sessionPhone ?? opts.phone, ingestionMode: opts.mode ?? 'FULL' },
  });
  if (opts.status) {
    await prisma.warmerNumber.create({ data: { tenantId: tenant.id, sessionId: row.id, phone: opts.phone, status: opts.status } });
  }
  ids[tag] = row.id;
}

beforeAll(async () => {
  await session('active', { phone: phoneOf(1), status: 'ACTIVE' });
  await session('paused', { phone: phoneOf(2), status: 'PAUSED', sessionPhone: phoneOf(9) });
  await session('removed', { phone: phoneOf(3), status: 'REMOVED' });
  await session('plain', { phone: phoneOf(4) });
  await session('dedicated', { phone: phoneOf(5), mode: 'WARMER' });
  await session('dedicated-removed', { phone: phoneOf(6), mode: 'WARMER', status: 'REMOVED' });
});

afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { slug: { startsWith: `int-wm-sup-${stamp}` } } });
  await prisma.$disconnect();
});

describe('PrismaSuppressionSessionSource', () => {
  it('traz sessões habilitadas (ativas ou pausadas) e dedicadas; removida e comum ficam fora', async () => {
    const mine = new Set(Object.values(ids));
    const rows = (await new PrismaSuppressionSessionSource(prisma).listSessions()).filter((r) => mine.has(r.sessionId));
    const expected = [
      { sessionId: ids['active'], dedicated: false, phones: [phoneOf(1), phoneOf(1)] },
      { sessionId: ids['paused'], dedicated: false, phones: [phoneOf(2), phoneOf(9)] },
      { sessionId: ids['dedicated'], dedicated: true, phones: [] },
      { sessionId: ids['dedicated-removed'], dedicated: true, phones: [] },
    ];
    expect(rows).toHaveLength(expected.length);
    expect(rows).toEqual(expect.arrayContaining(expected));
  });

  it('decisão de ponta a ponta entre clientes diferentes', async () => {
    const sup = new CachedWarmerPeerSuppression(new PrismaSuppressionSessionSource(prisma), { readTimeoutMs: 10_000 });
    const skip = (tag: string, n?: number) => sup.shouldSkip({ sessionId: ids[tag]!, peerPhone: n ? phoneOf(n) : null });
    expect(await skip('active', 2)).toBe(true);
    expect(await skip('active', 9)).toBe(true);
    expect(await skip('paused', 1)).toBe(true);
    expect(await skip('active', 3)).toBe(false);
    expect(await skip('removed', 1)).toBe(false);
    expect(await skip('plain', 1)).toBe(false);
    expect(await skip('dedicated', 4)).toBe(true);
    expect(await skip('active')).toBe(false);
  });
});
