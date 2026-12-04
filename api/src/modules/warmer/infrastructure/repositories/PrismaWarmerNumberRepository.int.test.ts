import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { PlanLimitReachedError } from '../../../../shared/errors/internal/PlanErrors';
import { WarmerNumberAlreadyEnrolledError, WarmerSessionNotEligibleError } from '../../../../shared/errors/internal/WarmerErrors';
import { WarmerAbortReason, WarmerBreakerState, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { PrismaWarmerSessionReader } from './PrismaWarmerSessionReader';
import { PrismaWarmerTermAcceptanceRepository } from './PrismaWarmerTermAcceptanceRepository';
import { warmerFixtures } from './warmerIntFixtures';

const fx = warmerFixtures('numbers');
const { numbers } = fx;
const now = new Date('2026-12-03T15:00:00.000Z');
const DAY = '2026-12-03';
const abort = { reason: WarmerAbortReason.NUMBER_UNAVAILABLE, nextPlanAt: null };

afterAll(fx.cleanup);

describe('vaga', () => {
  it('duas habilitações simultâneas com uma vaga: só uma entra', async () => {
    const t = await fx.tenant();
    const sessions = await Promise.all([fx.session(t), fx.session(t), fx.session(t)]);
    const results = await Promise.allSettled(sessions.map((sessionId) => numbers.enableWithinLimit({ tenantId: t, sessionId, now }, 1)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(PlanLimitReachedError);
    expect(await numbers.slotUsage(t)).toEqual({ used: 1, active: 1 });
  });

  it('pausado segura a vaga e removido libera; religar volta ao dia 1 na mesma linha', async () => {
    const t = await fx.tenant();
    const [a, b] = [await fx.session(t), await fx.session(t)];
    const first = await numbers.enableWithinLimit({ tenantId: t, sessionId: a, now }, 1);
    await numbers.pause({ tenantId: t, numberId: first.id, reason: WarmerPauseReason.USER, abort, now });
    await expect(numbers.enableWithinLimit({ tenantId: t, sessionId: b, now }, 1)).rejects.toBeInstanceOf(PlanLimitReachedError);

    await prisma.warmerNumber.update({ where: { id: first.id }, data: { activeDays: 9, lastActiveDayKey: DAY, healthScore: 10 } });
    expect(await numbers.remove({ tenantId: t, numberId: first.id, actorUserId: 'u', now })).toMatchObject({ status: 'REMOVED', removedAt: now });
    expect(await numbers.remove({ tenantId: t, numberId: first.id, actorUserId: 'u', now })).toBeNull();
    await numbers.enableWithinLimit({ tenantId: t, sessionId: b, now }, 1);
    const again = await numbers.enableWithinLimit({ tenantId: t, sessionId: a, now }, 2);
    expect(again).toMatchObject({ id: first.id, status: 'ACTIVE', activeDays: 0, lastActiveDayKey: null, healthScore: null, removedAt: null });
  });

  it('sessão dedicada ocupa a vaga ao ser criada e o número dela não conta em dobro', async () => {
    const t = await fx.tenant();
    const results = await Promise.allSettled([1, 2].map((i) => numbers.createDedicatedSession({ tenantId: t, name: `d${i}` }, 1)));
    const created = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    expect(created).toHaveLength(1);
    expect(created[0]!.isDedicatedToWarming()).toBe(true);
    expect(await numbers.slotUsage(t)).toEqual({ used: 1, active: 0 });

    const sessionId = created[0]!.id;
    await expect(numbers.enableWithinLimit({ tenantId: t, sessionId, now }, 1)).rejects.toMatchObject({ meta: { reason: 'NOT_CONNECTED' } });
    await prisma.session.update({ where: { id: sessionId }, data: { status: 'CONNECTED', phone: `77${Date.now()}`, declaredPhone: '5511911112222' } });
    expect((await numbers.listDedicatedAwaitingEnrollment(t)).map((d) => d.sessionId)).toEqual([sessionId]);
    expect(await numbers.listDedicatedAwaitingEnrollment(await fx.tenant())).toEqual([]);
    const number = await numbers.enableWithinLimit({ tenantId: t, sessionId, now }, 1);
    expect(await numbers.listDedicatedAwaitingEnrollment(t)).toEqual([]);
    expect(number.dedicated).toBe(true);
    expect(number.phone.startsWith('77')).toBe(true);
    expect(await numbers.slotUsage(t)).toEqual({ used: 1, active: 1 });

    await expect(numbers.enableWithinLimit({ tenantId: t, sessionId: await fx.session(t), now }, 1)).rejects.toBeInstanceOf(PlanLimitReachedError);
    await prisma.session.update({ where: { id: sessionId }, data: { deletedAt: now } });
    expect(await numbers.slotUsage(t)).toMatchObject({ used: 0 });
    const removed = await numbers.removeForDeletedSessions(now);
    expect(removed.map((n) => n.id)).toContain(number.id);
  });

  it('acima do limite pausa os mais novos; retomar exige menos ativos que o limite', async () => {
    const t = await fx.tenant();
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const at = new Date(now.getTime() + i * 1000);
      ids.push((await numbers.enableWithinLimit({ tenantId: t, sessionId: await fx.session(t), now: at }, 5)).id);
    }
    const paused = await numbers.pauseExcess(t, 1, now);
    expect(paused.map((n) => n.id).sort()).toEqual([ids[1], ids[2]].sort());
    expect(paused[0]).toMatchObject({ status: 'PAUSED', pauseReason: 'PLAN_LIMIT' });
    expect(await numbers.pauseExcess(t, 1, now)).toEqual([]);
    const waiting = (await numbers.listPausedByPlanLimit()).filter((n) => n.tenantId === t);
    expect(waiting.map((n) => n.id)).toEqual([ids[1], ids[2]]);

    const resume = (numberId: string, limit: number) =>
      numbers.resume({ tenantId: t, numberId, allowedReasons: [WarmerPauseReason.PLAN_LIMIT], now }, limit);
    await expect(resume(ids[1]!, 1)).rejects.toBeInstanceOf(PlanLimitReachedError);
    const raced = await Promise.allSettled([resume(ids[1]!, 2), resume(ids[2]!, 2)]);
    expect(raced.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
});

describe('trava do super admin', () => {
  const lock = { reason: WarmerPauseReason.ADMIN, abort, now, overrideReasons: [WarmerPauseReason.USER, WarmerPauseReason.PLAN_LIMIT] };

  it('troca o motivo só dos permitidos, e o cliente deixa de poder retomar', async () => {
    const n = await fx.enrolled();
    const target = { tenantId: n.tenantId, numberId: n.id };
    await numbers.pause({ ...target, reason: WarmerPauseReason.USER, abort, now });
    // Sem a lista, pausado continua fora do alcance.
    expect(await numbers.pause({ ...target, reason: WarmerPauseReason.ADMIN, abort, now })).toBeNull();
    expect(await numbers.pause({ ...lock, ...target, tenantId: await fx.tenant() })).toBeNull();
    expect(await numbers.pause({ ...lock, ...target })).toMatchObject({ status: 'PAUSED', pauseReason: 'ADMIN' });
    expect(await numbers.resume({ ...target, allowedReasons: [WarmerPauseReason.USER], now }, 5)).toBeNull();

    await prisma.warmerNumber.update({ where: { id: n.id }, data: { pauseReason: WarmerPauseReason.RESTRICTION } });
    expect(await numbers.pause({ ...lock, ...target })).toBeNull();
    await numbers.remove({ ...target, actorUserId: 'u', now });
    expect(await numbers.pause({ ...lock, ...target })).toBeNull();
  });

  it('remover e habilitar de novo não tira a trava, nem por outra sessão; depois de liberado, entra normal', async () => {
    const n = await fx.enrolled();
    const { tenantId, phone } = n;
    await numbers.pause({ tenantId, numberId: n.id, reason: WarmerPauseReason.ADMIN, abort, now });
    await numbers.remove({ tenantId, numberId: n.id, actorUserId: 'cliente', now });
    expect(await numbers.enableWithinLimit({ tenantId, sessionId: n.sessionId, now }, 5)).toMatchObject({ status: 'PAUSED', pauseReason: 'ADMIN' });

    await prisma.session.update({ where: { id: n.sessionId }, data: { deletedAt: now } });
    await numbers.removeForDeletedSessions(now);
    const other = await numbers.enableWithinLimit({ tenantId, sessionId: await fx.session(tenantId, { phone }), now }, 5);
    expect(other).toMatchObject({ phone, status: 'PAUSED', pauseReason: 'ADMIN' });

    const later = new Date(now.getTime() + 1_000);
    await numbers.resume({ tenantId, numberId: other.id, allowedReasons: [WarmerPauseReason.ADMIN], now: later }, 5);
    await numbers.remove({ tenantId, numberId: other.id, actorUserId: 'cliente', now: later });
    expect(await numbers.enableWithinLimit({ tenantId, sessionId: other.sessionId, now: later }, 5)).toMatchObject({ status: 'ACTIVE', pauseReason: null });
  });
});

describe('elegibilidade e isolamento', () => {
  it('o mesmo telefone não entra por duas contas, nem em corrida', async () => {
    const phone = `88${Date.now()}`;
    const [t1, t2] = [await fx.tenant(), await fx.tenant()];
    const [s1, s2] = [await fx.session(t1, { phone }), await fx.session(t2, { phone })];
    const results = await Promise.allSettled([
      numbers.enableWithinLimit({ tenantId: t1, sessionId: s1, now }, 5),
      numbers.enableWithinLimit({ tenantId: t2, sessionId: s2, now }, 5),
    ]);
    const failed = results.filter((r) => r.status === 'rejected');
    expect(failed).toHaveLength(1);
    expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(WarmerNumberAlreadyEnrolledError);
  });

  it('Telegram, desconectada e sessão de outra conta são recusadas', async () => {
    const [t, other] = [await fx.tenant(), await fx.tenant()];
    const reasonOf = async (sessionId: string) =>
      numbers.enableWithinLimit({ tenantId: t, sessionId, now }, 5).catch((e: WarmerSessionNotEligibleError) => e.meta?.['reason']);
    expect(await reasonOf(await fx.session(t, { engine: 'telegram' }))).toBe('UNSUPPORTED_CHANNEL');
    expect(await reasonOf(await fx.session(t, { status: 'DISCONNECTED' }))).toBe('NOT_CONNECTED');
    expect(await reasonOf(await fx.session(other))).toBe('NOT_FOUND');
  });

  it('outra conta não vê, pausa, retoma nem remove o número', async () => {
    const n = await fx.enrolled();
    const tenantId = await fx.tenant();
    expect(await numbers.findById(tenantId, n.id)).toBeNull();
    expect(await numbers.pause({ tenantId, numberId: n.id, reason: WarmerPauseReason.USER, abort, now })).toBeNull();
    expect(await numbers.remove({ tenantId, numberId: n.id, actorUserId: 'u', now })).toBeNull();
    await numbers.pause({ tenantId: n.tenantId, numberId: n.id, reason: WarmerPauseReason.ADMIN, abort, now });
    const resume = (t: string, allowedReasons: WarmerPauseReason[]) => numbers.resume({ tenantId: t, numberId: n.id, allowedReasons, now }, 9);
    expect(await resume(tenantId, [WarmerPauseReason.ADMIN])).toBeNull();
    expect(await resume(n.tenantId, [WarmerPauseReason.USER])).toBeNull();
    expect(await resume(n.tenantId, [WarmerPauseReason.ADMIN])).toMatchObject({
      status: 'ACTIVE', pauseReason: null, nextPlanAt: new Date(now.getTime() + 120_000),
    });
  });

  it('chip de sessão excluída entra por outra sessão; se estava restrito, volta em meia-abertura', async () => {
    const old = await fx.enrolled();
    await prisma.warmerNumber.update({ where: { id: old.id }, data: { status: 'PAUSED', pauseReason: 'RESTRICTION' } });
    await prisma.warmerRestrictionEvent.create({
      data: { numberId: old.id, tenantId: old.tenantId, signal: 'SEND_REJECTED', evidence: {}, detectedAt: now },
    });
    const sessionId = await fx.session(old.tenantId, { phone: old.phone });
    await expect(numbers.enableWithinLimit({ tenantId: old.tenantId, sessionId, now }, 5)).rejects.toBeInstanceOf(WarmerNumberAlreadyEnrolledError);
    await prisma.session.update({ where: { id: old.sessionId }, data: { deletedAt: now } });
    const fresh = await numbers.enableWithinLimit({ tenantId: old.tenantId, sessionId, now }, 1);
    expect(fresh).toMatchObject({ phone: old.phone, status: 'ACTIVE', breakerState: 'HALF_OPEN' });
    expect(await numbers.findByIdForPlatform(old.id)).toMatchObject({ status: 'REMOVED' });
    expect(await prisma.warmerRestrictionEvent.findFirst({ where: { numberId: old.id } })).toMatchObject({ resolution: 'REMOVED', resolvedAt: now });
  });

  it('sessão excluída já recolhida pela manutenção: o chip restrito ainda volta em meia-abertura', async () => {
    const old = await fx.enrolled();
    await prisma.warmerNumber.update({ where: { id: old.id }, data: { status: 'PAUSED', pauseReason: 'RESTRICTION' } });
    await prisma.session.update({ where: { id: old.sessionId }, data: { deletedAt: now } });
    await numbers.removeForDeletedSessions(now);
    const sessionId = await fx.session(old.tenantId, { phone: old.phone });
    expect(await numbers.enableWithinLimit({ tenantId: old.tenantId, sessionId, now }, 1)).toMatchObject({ status: 'ACTIVE', breakerState: 'HALF_OPEN' });
  });

  it('leitor de sessões traz só as do tenant, com a marca de dedicada', async () => {
    const t = await fx.tenant();
    const full = await fx.session(t);
    const dedicated = await fx.session(t, { dedicated: true });
    const telegram = await fx.session(t, { engine: 'telegram' });
    const reader = new PrismaWarmerSessionReader(prisma);
    expect((await reader.listWhatsapp(t)).map((s) => [s.id, s.dedicated])).toEqual([[full, false], [dedicated, true]]);
    expect(await reader.findById(t, telegram)).toMatchObject({ engine: 'telegram' });
    expect(await reader.findById(await fx.tenant(), full)).toBeNull();
  });

  it('termo: segundo aceite da mesma versão mantém o primeiro', async () => {
    const tenantId = await fx.tenant();
    const terms = new PrismaWarmerTermAcceptanceRepository(prisma);
    expect(await terms.find(tenantId, 'v1')).toBeNull();
    const first = { tenantId, noticeVersion: 'v1', acceptedByUserId: 'u1', acceptedAt: now };
    expect(await terms.accept(first)).toEqual(first);
    expect(await terms.accept({ ...first, acceptedByUserId: 'u2' })).toEqual(first);
    expect(await terms.find(tenantId, 'v2')).toBeNull();
  });
});

describe('motor', () => {
  it('falhas simultâneas não se perdem no disjuntor e a abertura é avisada uma vez', async () => {
    const n = await fx.enrolled();
    const outcomes = await Promise.all(
      Array.from({ length: 5 }, () =>
        numbers.updateBreaker(n.id, now, (b) => {
          const consecutiveFailures = b.consecutiveFailures + 1;
          const open = consecutiveFailures >= 3;
          return { ...b, consecutiveFailures, breakerState: open ? WarmerBreakerState.OPEN : b.breakerState };
        }),
      ),
    );
    expect(outcomes.filter((o) => o!.opened)).toHaveLength(1);
    expect(await numbers.findByIdForPlatform(n.id)).toMatchObject({ consecutiveFailures: 5, breakerState: 'OPEN', breakerOpenedAt: now });
    expect(await numbers.updateBreaker(n.id, now, (b) => b)).toMatchObject({ opened: false });
  });

  it('candidatos: sessão conectada com lease vivo de qualquer worker, descanso e disjuntor vencidos, com o dia', async () => {
    const ok1 = await fx.enrolled();
    const ok2 = await fx.enrolled({ owner: fx.worker2 });
    const reopened = await fx.enrolled();
    const out = await Promise.all([fx.enrolled(), fx.enrolled(), fx.enrolled(), fx.enrolled(), fx.enrolled(), fx.enrolled()]);
    const later = new Date(now.getTime() + 60_000);
    await prisma.warmerNumber.update({ where: { id: reopened.id }, data: { breakerState: 'OPEN', breakerUntil: now } });
    await prisma.warmerNumber.update({ where: { id: out[0]!.id }, data: { nextPlanAt: later } });
    await prisma.warmerNumber.update({ where: { id: out[1]!.id }, data: { breakerState: 'OPEN', breakerUntil: later } });
    await prisma.warmerNumber.update({ where: { id: out[2]!.id }, data: { status: 'PAUSED' } });
    await prisma.session.update({ where: { id: out[3]!.sessionId }, data: { leaseUntil: new Date(Date.now() - 1000) } });
    await prisma.session.update({ where: { id: out[4]!.sessionId }, data: { status: 'DISCONNECTED' } });
    await prisma.session.update({ where: { id: out[5]!.sessionId }, data: { phone: '1' } });
    await prisma.warmerNumberDaily.create({ data: { numberId: ok1.id, dayKey: DAY, sent: 4, newPartners: 1 } });

    const rows = new Map((await numbers.listPlannable(now, DAY)).map((r) => [r.id, r]));
    expect(rows.get(ok1.id)).toMatchObject({ ownerWorkerId: fx.worker1, today: { sent: 4, newPartners: 1 } });
    expect(rows.get(ok2.id)).toMatchObject({ ownerWorkerId: fx.worker2, today: { sent: 0, newPartners: 0 } });
    expect(rows.has(reopened.id)).toBe(true);
    for (const n of out) expect(rows.has(n.id)).toBe(false);
  });

  it('supressão lista habilitados e dedicadas sem número; desconectados saem pelo prazo', async () => {
    const n = await fx.enrolled();
    const t = await fx.tenant();
    const pending = await numbers.createDedicatedSession({ tenantId: t, name: 'd' }, 1);
    const entries = new Map((await numbers.listSuppressionEntries()).map((e) => [e.sessionId, e]));
    expect(entries.get(n.sessionId)).toEqual({ sessionId: n.sessionId, phone: n.phone, active: true, dedicated: false });
    expect(entries.get(pending.id)).toEqual({ sessionId: pending.id, phone: null, active: false, dedicated: true });

    await prisma.session.update({ where: { id: n.sessionId }, data: { status: 'LOGGED_OUT', lastDisconnectedAt: now } });
    const idsAt = async (before: Date) => (await numbers.listDisconnectedSince(before)).map((d) => d.number.id);
    expect(await idsAt(now)).toContain(n.id);
    expect(await idsAt(new Date(now.getTime() - 1))).not.toContain(n.id);
  });

  it('desconectados: reabrindo depois de queda do worker não conta (a data é de queda antiga), e cada queda avisa uma vez', async () => {
    const n = await fx.enrolled();
    const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    const listed = async () => (await numbers.listDisconnectedSince(now)).some((d) => d.number.id === n.id);
    const session = (data: { status: 'CONNECTING' | 'DISCONNECTED'; lastDisconnectedAt: Date; lastConnectedAt: Date }) =>
      prisma.session.update({ where: { id: n.sessionId }, data });

    await session({ status: 'CONNECTING', lastDisconnectedAt: at(-600), lastConnectedAt: at(-500) });
    expect(await listed()).toBe(false);

    await session({ status: 'DISCONNECTED', lastDisconnectedAt: at(-60), lastConnectedAt: at(-500) });
    expect(await listed()).toBe(true);
    await prisma.warmerNotification.create({ data: { numberId: n.id, kind: 'DISCONNECTED', audience: 'TENANT', sentAt: at(-30) } });
    expect(await listed()).toBe(false);

    await session({ status: 'DISCONNECTED', lastDisconnectedAt: at(-10), lastConnectedAt: at(-20) });
    expect(await listed()).toBe(true);
  });
});
