import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { PrismaSessionRepository } from './PrismaSessionRepository';

/** Sessões ativas sem lease vivo (LEASE-10) contra Postgres local: relógio do banco. */
const repo = new PrismaSessionRepository();
let tenantId = '';

const newSession = async (data: Record<string, unknown> = {}) =>
  (await prisma.session.create({ data: { tenantId, name: 'int-session', status: 'CONNECTED', ...data } })).id;
const mine = async () => (await repo.findActiveSessionsWithoutLiveLease()).filter((s) => s.tenantId === tenantId).map((s) => s.id).sort();

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: 'int', slug: `int-session-${Date.now()}` } })).id;
});
beforeEach(async () => {
  await prisma.session.deleteMany({ where: { tenantId } });
});
afterAll(async () => {
  await prisma.session.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.$disconnect();
});

describe('findActiveSessionsWithoutLiveLease', () => {
  it('lease nulo e vencido entram; vivo de outro worker fica fora', async () => {
    const free = await newSession();
    const expired = await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() - 1_000) });
    await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() + 60_000) });
    expect(await mine()).toEqual([free, expired].sort());
  });

  it('excluída fica fora mesmo sem lease', async () => {
    await newSession({ deletedAt: new Date() });
    await newSession({ deletedAt: new Date(), leaseUntil: new Date(Date.now() - 1_000) });
    expect(await mine()).toEqual([]);
  });

  it('só status ativos: inativos ficam fora; todos os ativos entram', async () => {
    const active = [];
    for (const status of ['CONNECTING', 'AWAITING_QR', 'AWAITING_PAIRING', 'AWAITING_CODE', 'AWAITING_PASSWORD', 'CONNECTED']) {
      active.push(await newSession({ status }));
    }
    for (const status of ['PENDING', 'DISCONNECTED', 'LOGGED_OUT', 'FAILED']) await newSession({ status });
    expect(await mine()).toEqual(active.sort());
  });

  it('mapeia para o domínio com os campos da sessão', async () => {
    const id = await newSession({ name: 'mapeada', engine: 'baileys' });
    const [s] = (await repo.findActiveSessionsWithoutLiveLease()).filter((x) => x.id === id);
    expect(s).toMatchObject({ id, tenantId, name: 'mapeada', status: 'CONNECTED' });
  });
});

describe('findActiveSessionsForBootstrap — religar após deploy', () => {
  const boot = async () => (await repo.findActiveSessionsForBootstrap()).filter((s) => s.tenantId === tenantId).map((s) => s.id).sort();

  it('DISCONNECTED com pedido vivo (deixado pelo shutdown) entra; sem pedido fica fora', async () => {
    const afterShutdown = await newSession({ status: 'DISCONNECTED', connectRequestedAt: new Date() });
    await newSession({ status: 'DISCONNECTED', connectRequestedAt: null });
    const connected = await newSession();
    expect(await boot()).toEqual([afterShutdown, connected].sort());
  });

  it('FAILED/LOGGED_OUT com pedido vivo e excluída ficam fora', async () => {
    await newSession({ status: 'FAILED', connectRequestedAt: new Date() });
    await newSession({ status: 'LOGGED_OUT', connectRequestedAt: new Date() });
    await newSession({ status: 'DISCONNECTED', connectRequestedAt: new Date(), deletedAt: new Date() });
    expect(await boot()).toEqual([]);
  });
});

describe('markConnectRequested — backoff de adoção (ADOPT-04)', () => {
  const read = async (id: string) =>
    prisma.session.findUniqueOrThrow({ where: { id }, select: { connectRequestedAt: true, adoptFailures: true, nextAdoptAt: true } });

  it('pedido nulo → grava pedido e zera contador e próxima tentativa', async () => {
    const id = await newSession({ status: 'FAILED', adoptFailures: 5, nextAdoptAt: new Date(Date.now() + 60_000) });
    await repo.markConnectRequested(id, tenantId);
    const s = await read(id);
    expect(s.connectRequestedAt).toBeInstanceOf(Date);
    expect(s).toMatchObject({ adoptFailures: 0, nextAdoptAt: null });
  });

  it('pedido vivo → horário, contador e próxima tentativa intactos', async () => {
    const requestedAt = new Date(Date.now() - 120_000);
    const nextAdoptAt = new Date(Date.now() + 60_000);
    const id = await newSession({ connectRequestedAt: requestedAt, adoptFailures: 3, nextAdoptAt });
    await repo.markConnectRequested(id, tenantId);
    expect(await read(id)).toEqual({ connectRequestedAt: requestedAt, adoptFailures: 3, nextAdoptAt });
  });

  it('outro tenant não é afetado', async () => {
    const id = await newSession({ adoptFailures: 2 });
    await repo.markConnectRequested(id, 'outro-tenant');
    expect(await read(id)).toEqual({ connectRequestedAt: null, adoptFailures: 2, nextAdoptAt: null });
  });
});

describe('markDisconnectedIfNoLiveLease', () => {
  const read = (id: string) => prisma.session.findUniqueOrThrow({ where: { id } });

  it('lease nulo ou vencido: marca DISCONNECTED com lastDisconnectedAt', async () => {
    const free = await newSession();
    const expired = await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() - 1_000) });
    for (const id of [free, expired]) {
      expect(await repo.markDisconnectedIfNoLiveLease(id, tenantId)).toBe(true);
      const s = await read(id);
      expect(s.status).toBe('DISCONNECTED');
      expect(s.lastDisconnectedAt).not.toBeNull();
    }
  });

  it('lease vivo (connect no meio): não toca a sessão', async () => {
    const id = await newSession({ ownerWorkerId: 'w-local', leaseUntil: new Date(Date.now() + 60_000) });
    const before = await read(id);
    expect(await repo.markDisconnectedIfNoLiveLease(id, tenantId)).toBe(false);
    const after = await read(id);
    expect(after.status).toBe('CONNECTED');
    expect(after.lastDisconnectedAt).toBeNull();
    expect(after.updatedAt).toEqual(before.updatedAt);
  });

  it('outro tenant, excluída ou status inativo: não grava', async () => {
    const a = await newSession();
    expect(await repo.markDisconnectedIfNoLiveLease(a, 'outro-tenant')).toBe(false);
    expect((await read(a)).status).toBe('CONNECTED');
    const del = await newSession({ deletedAt: new Date() });
    expect(await repo.markDisconnectedIfNoLiveLease(del, tenantId)).toBe(false);
    const failed = await newSession({ status: 'FAILED' });
    expect(await repo.markDisconnectedIfNoLiveLease(failed, tenantId)).toBe(false);
    expect((await read(failed)).status).toBe('FAILED');
  });
});

describe('markDisconnectedUnlessLeasedElsewhere — dono da sessão (OWN-04)', () => {
  const ME = 'w-me';
  // No evento (listener) e na varredura o tenant já não está ACTIVE.
  beforeEach(async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } });
  });
  afterAll(async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'ACTIVE' } });
  });
  const read = (id: string) => prisma.session.findUniqueOrThrow({ where: { id } });
  const expectDisconnected = async (id: string) => {
    const s = await read(id);
    expect(s.status).toBe('DISCONNECTED');
    expect(s.lastDisconnectedAt).not.toBeNull();
    expect(s.connectRequestedAt).toBeNull();
  };

  it('lease nulo, vencido de outro ou vivo meu: grava DISCONNECTED e limpa o pedido', async () => {
    const free = await newSession({ connectRequestedAt: new Date() });
    const expired = await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() - 1_000) });
    const own = await newSession({ ownerWorkerId: ME, leaseUntil: new Date(Date.now() + 60_000) });
    for (const id of [free, expired, own]) {
      expect(await repo.markDisconnectedUnlessLeasedElsewhere(id, tenantId, ME)).toBe(true);
      await expectDisconnected(id);
    }
  });

  it('lease vivo de outro processo: não toca a sessão', async () => {
    const id = await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() + 60_000) });
    const before = await read(id);
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(id, tenantId, ME)).toBe(false);
    expect(await read(id)).toEqual(before);
  });

  it('outro tenant ou excluída: não grava', async () => {
    const a = await newSession();
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(a, 'outro-tenant', ME)).toBe(false);
    expect((await read(a)).status).toBe('CONNECTED');
    const del = await newSession({ deletedAt: new Date() });
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(del, tenantId, ME)).toBe(false);
    expect((await read(del)).status).toBe('CONNECTED');
  });

  it('tenant reativado entre o SELECT e o UPDATE: não derruba o socket novo', async () => {
    const id = await newSession({ ownerWorkerId: ME, leaseUntil: new Date(Date.now() + 60_000), connectRequestedAt: new Date() });
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'ACTIVE' } });
    const before = await read(id);
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(id, tenantId, ME)).toBe(false);
    expect(await read(id)).toEqual(before);
  });

  it('já DISCONNECTED (listener concluiu): não grava de novo', async () => {
    const at = new Date(Date.now() - 3_600_000);
    const id = await newSession({ status: 'DISCONNECTED', lastDisconnectedAt: at });
    const before = await read(id);
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(id, tenantId, ME)).toBe(false);
    expect(await read(id)).toEqual(before);
    // Lease vivo de outro (http gravou, comando ainda vai ao dono): também não.
    const other = await newSession({ status: 'DISCONNECTED', ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() + 60_000) });
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(other, tenantId, ME)).toBe(false);
  });

  it('DISCONNECTED gravado pelo http com lease vivo meu (comando não chegou): grava e o dono derruba o socket', async () => {
    const id = await newSession({ status: 'DISCONNECTED', ownerWorkerId: ME, leaseUntil: new Date(Date.now() + 60_000) });
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(id, tenantId, ME)).toBe(true);
    await expectDisconnected(id);
  });

  it('relógio UTC com TimeZone da conexão ≠ UTC (São Paulo)', async () => {
    const db = (await prisma.$queryRaw<{ d: string }[]>`SELECT current_database() AS d`)[0]!.d;
    await prisma.$executeRawUnsafe(`ALTER DATABASE "${db}" SET timezone = 'America/Sao_Paulo'`);
    await prisma.$disconnect();
    try {
      const tz = (await prisma.$queryRaw<{ tz: string }[]>`SELECT current_setting('TimeZone') AS tz`)[0]!.tz;
      expect(tz).toBe('America/Sao_Paulo');
      // Vencido há 1 h em UTC: no relógio local (UTC-3) pareceria vivo.
      const expired = await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() - 3_600_000) });
      expect(await repo.markDisconnectedUnlessLeasedElsewhere(expired, tenantId, ME)).toBe(true);
      await expectDisconnected(expired);
      // Vivo por 10 min em UTC: continua vivo.
      const alive = await newSession({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() + 600_000) });
      expect(await repo.markDisconnectedUnlessLeasedElsewhere(alive, tenantId, ME)).toBe(false);
      expect((await read(alive)).status).toBe('CONNECTED');
      // lastDisconnectedAt gravado em UTC (sem deslocamento de 3 h).
      const at = (await read(expired)).lastDisconnectedAt!.getTime();
      expect(Math.abs(at - Date.now())).toBeLessThan(60_000);
    } finally {
      await prisma.$executeRawUnsafe(`ALTER DATABASE "${db}" SET timezone = 'UTC'`);
      await prisma.$disconnect();
    }
  });
});

describe('updateStatus com droppedAt — uma data por queda', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 3, 12, minute));
  const read = (id: string) =>
    prisma.session.findUniqueOrThrow({ where: { id }, select: { status: true, lastDisconnectedAt: true } });
  const drop = (id: string, minute: number, tenant = tenantId) =>
    repo.updateStatus(id, tenant, { status: 'DISCONNECTED', droppedAt: at(minute) });

  it('grava na queda, não empurra a data nas reconexões que falham e grava de novo na queda seguinte', async () => {
    const id = await newSession({ lastConnectedAt: at(10), lastDisconnectedAt: at(5) });
    await drop(id, 20);
    expect(await read(id)).toEqual({ status: 'DISCONNECTED', lastDisconnectedAt: at(20) });
    await drop(id, 22);
    expect((await read(id)).lastDisconnectedAt).toEqual(at(20));
    await repo.updateStatus(id, tenantId, { status: 'CONNECTED', lastConnectedAt: at(30) });
    expect((await read(id)).lastDisconnectedAt).toEqual(at(20));
    await drop(id, 40);
    expect((await read(id)).lastDisconnectedAt).toEqual(at(40));
  });

  it('nunca conectada (QR não lido) ou já reconectada depois do fechamento: só o status muda', async () => {
    const never = await newSession({ status: 'AWAITING_QR' });
    await drop(never, 20);
    expect(await read(never)).toEqual({ status: 'DISCONNECTED', lastDisconnectedAt: null });
    const newer = await newSession({ lastConnectedAt: at(30), lastDisconnectedAt: null });
    await drop(newer, 20);
    expect((await read(newer)).lastDisconnectedAt).toBeNull();
  });

  it('data de desconexão pedida pelo usuário não é reescrita pelo fechamento que ela provoca', async () => {
    const id = await newSession({ lastConnectedAt: at(10) });
    await repo.updateStatus(id, tenantId, { status: 'LOGGED_OUT', lastDisconnectedAt: at(20) });
    await repo.updateStatus(id, tenantId, { status: 'LOGGED_OUT', droppedAt: at(21) });
    expect((await read(id)).lastDisconnectedAt).toEqual(at(20));
  });

  it('outra conta não altera nada', async () => {
    const id = await newSession({ lastConnectedAt: at(10) });
    await expect(drop(id, 20, 'outro-tenant')).rejects.toThrow();
    expect(await read(id)).toEqual({ status: 'CONNECTED', lastDisconnectedAt: null });
  });
});

describe('findWithInactiveTenant — varredura de tenant inativo (OWN-04)', () => {
  const others: string[] = [];
  const otherTenant = async (status: 'SUSPENDED' | 'CANCELLED') => {
    const id = (await prisma.tenant.create({ data: { name: 'int-x', slug: `int-session-${status}-${Date.now()}`, status } })).id;
    others.push(id);
    return id;
  };
  afterAll(async () => {
    await prisma.session.deleteMany({ where: { tenantId: { in: others } } });
    await prisma.tenant.deleteMany({ where: { id: { in: others } } });
  });

  it('lista vazia: não consulta e devolve []', async () => {
    expect(await repo.findWithInactiveTenant([])).toEqual([]);
  });

  it('só sessões de tenant ≠ ACTIVE, entre os ids pedidos e não excluídas', async () => {
    const active = await newSession();
    const suspendedT = await otherTenant('SUSPENDED');
    const cancelledT = await otherTenant('CANCELLED');
    const mk = async (t: string, data: Record<string, unknown> = {}) =>
      (await prisma.session.create({ data: { tenantId: t, name: 'int-inactive', status: 'CONNECTED', ...data } })).id;
    const suspended = await mk(suspendedT);
    const cancelled = await mk(cancelledT);
    const deleted = await mk(suspendedT, { deletedAt: new Date() });
    const notAsked = await mk(suspendedT);
    const out = await repo.findWithInactiveTenant([active, suspended, cancelled, deleted, 'inexistente']);
    expect(out.sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [{ id: suspended, tenantId: suspendedT }, { id: cancelled, tenantId: cancelledT }].sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(out.map((s) => s.id)).not.toContain(notAsked);
  });
});

describe('findOrphanedWithInactiveTenant — sem dono vivo de tenant inativo (OWN-04)', () => {
  let suspendedT = '';
  beforeAll(async () => {
    suspendedT = (await prisma.tenant.create({ data: { name: 'int-o', slug: `int-session-orphan-${Date.now()}`, status: 'SUSPENDED' } })).id;
  });
  afterAll(async () => {
    await prisma.session.deleteMany({ where: { tenantId: suspendedT } });
    await prisma.tenant.delete({ where: { id: suspendedT } });
  });
  const mk = async (data: Record<string, unknown> = {}) =>
    (await prisma.session.create({ data: { tenantId: suspendedT, name: 'int-orphan', status: 'CONNECTED', ...data } })).id;

  it('status ativo e lease nulo/vencido entram; vivo, DISCONNECTED, FAILED, PENDING, excluída e tenant ativo ficam fora', async () => {
    const free = await mk();
    const expired = await mk({ ownerWorkerId: 'w-dead', leaseUntil: new Date(Date.now() - 1_000), status: 'AWAITING_QR' });
    const alive = await mk({ ownerWorkerId: 'w-other', leaseUntil: new Date(Date.now() + 60_000) });
    const disc = await mk({ status: 'DISCONNECTED' });
    const failed = await mk({ status: 'FAILED' });
    const pending = await mk({ status: 'PENDING' });
    const deleted = await mk({ deletedAt: new Date() });
    const activeTenant = await newSession();
    const all = [free, expired, alive, disc, failed, pending, deleted, activeTenant];
    const out = (await repo.findOrphanedWithInactiveTenant()).filter((s) => all.includes(s.id));
    expect(out.sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [{ id: free, tenantId: suspendedT }, { id: expired, tenantId: suspendedT }].sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(await repo.findOrphanedWithInactiveTenant(1)).toHaveLength(1);
    // A desconexão pela varredura tira a sessão do conjunto.
    expect(await repo.markDisconnectedUnlessLeasedElsewhere(free, suspendedT, 'w-me')).toBe(true);
    expect((await repo.findOrphanedWithInactiveTenant()).map((s) => s.id)).not.toContain(free);
  });
});
