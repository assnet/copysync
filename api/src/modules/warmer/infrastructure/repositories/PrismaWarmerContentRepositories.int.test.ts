import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { WarmerSettingsConflictError } from '../../../../shared/errors/internal/WarmerErrors';
import { WarmerMessageKind, WarmerNotificationAudience, WarmerNotificationKind } from '../../domain/enums/WarmerEnums';
import { DEFAULT_ENGINE_SETTINGS } from '../../domain/services/engineSettings';
import { PrismaWarmerDailyRepository } from './PrismaWarmerDailyRepository';
import { PrismaWarmerEngineSettingsRepository, WARMER_ENGINE_SETTINGS_KEY } from './PrismaWarmerEngineSettingsRepository';
import { PrismaWarmerMediaAssetRepository } from './PrismaWarmerMediaAssetRepository';
import { PrismaWarmerNotificationRepository } from './PrismaWarmerNotificationRepository';
import { PrismaWarmerScriptRepository } from './PrismaWarmerScriptRepository';
import { warmerFixtures } from './warmerIntFixtures';

/** Diário, conteúdo, configuração e avisos no Postgres descartável (T15). */
const fx = warmerFixtures('content');
const now = new Date('2026-12-03T15:00:00.000Z');

const clearSettings = () => prisma.platformSetting.deleteMany({ where: { key: WARMER_ENGINE_SETTINGS_KEY } });
beforeAll(clearSettings);
afterAll(async () => {
  await clearSettings();
  await prisma.warmerScript.deleteMany({ where: { title: { startsWith: fx.run } } });
  await prisma.warmerMediaAsset.deleteMany({ where: { storageKey: { startsWith: fx.run } } });
  await fx.cleanup();
});

describe('diário', () => {
  it('incrementos concorrentes somam certo; totais por número e por dia respeitam a faixa', async () => {
    const daily = new PrismaWarmerDailyRepository(prisma);
    const [a, b] = [await fx.enrolled(), await fx.enrolled()];
    await Promise.all(Array.from({ length: 30 }, (_, i) => daily.increment(a.id, '1999-01-02', { sent: 1, read: i % 2 })));
    await daily.increment(a.id, '1999-01-03', { sent: 4 });
    await daily.increment(b.id, '1999-01-02', { failed: 2 });
    await daily.increment(b.id, '1999-01-09', { failed: 9 });
    expect(await daily.find(a.id, '1999-01-02')).toMatchObject({ sent: 30, read: 15, failed: 0, healthScore: null });
    const sums = await daily.sumByNumber({ from: '1999-01-02', to: '1999-01-03' }, [a.id, b.id, 'ninguem']);
    expect(sums.get(a.id)).toMatchObject({ sent: 34, read: 15 });
    expect(sums.get(b.id)).toMatchObject({ failed: 2 });
    expect(sums.has('ninguem')).toBe(false);
    expect(await daily.totalsByDay({ from: '1999-01-01', to: '1999-01-03' })).toMatchObject([
      { dayKey: '1999-01-02', sent: 30, failed: 2 }, { dayKey: '1999-01-03', sent: 4 },
    ]);
    await fx.numbers.saveHealth(a.id, '1999-01-02', 72, now);
    expect(await daily.find(a.id, '1999-01-02')).toMatchObject({ sent: 30, healthScore: 72 });
    expect(await fx.numbers.findByIdForPlatform(a.id)).toMatchObject({ healthScore: 72, healthAt: now });
  });
});

describe('configuração do motor', () => {
  it('primeira gravação com null, depois só com o updatedAt lido; corrida tem um vencedor', async () => {
    const repo = new PrismaWarmerEngineSettingsRepository(prisma);
    expect(await repo.get()).toBeNull();
    const on = { ...DEFAULT_ENGINE_SETTINGS, enabled: true };
    const firsts = await Promise.allSettled([repo.save(on, 'u1', null), repo.save(on, 'u1', null)]);
    expect(firsts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const saved = (await repo.get())!;
    expect(saved).toMatchObject({ settings: { enabled: true }, updatedById: 'u1' });

    await expect(repo.save(on, 'u2', new Date(saved.updatedAt.getTime() - 1))).rejects.toBeInstanceOf(WarmerSettingsConflictError);
    const race = await Promise.allSettled([1, 2, 3].map((i) => repo.save({ ...on, retentionDays: i }, `r${i}`, saved.updatedAt)));
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await repo.get())!.updatedAt.getTime()).toBeGreaterThan(saved.updatedAt.getTime());
  });

  it('valor gravado inválido é lido como padrão e ainda pode ser corrigido', async () => {
    const repo = new PrismaWarmerEngineSettingsRepository(prisma);
    await prisma.platformSetting.update({ where: { key: WARMER_ENGINE_SETTINGS_KEY }, data: { value: { enabled: 'sim' } } });
    const broken = (await repo.get())!;
    expect(broken.settings).toEqual(DEFAULT_ENGINE_SETTINGS);
    await expect(repo.save(DEFAULT_ENGINE_SETTINGS, null, broken.updatedAt)).resolves.toMatchObject({ updatedById: null });
  });
});

describe('conteúdo', () => {
  it('roteiro: cria, edita em parte, desliga; inexistente = null', async () => {
    const repo = new PrismaWarmerScriptRepository(prisma);
    const script = await repo.create({ title: `${fx.run} a`, turns: [['oi', 'olá'], ['tudo bem?', 'e aí?']], enabled: true, actorId: 'u1' });
    expect(await repo.update(script.id, { enabled: false, actorId: 'u2' })).toMatchObject({ turns: script.turns, enabled: false, updatedById: 'u2' });
    expect((await repo.listEnabled()).map((s) => s.id)).not.toContain(script.id);
    expect((await repo.list()).map((s) => s.id)).toContain(script.id);
    expect(await repo.update('nada', { enabled: true, actorId: 'u' })).toBeNull();
  });

  it('mídia repetida não grava de novo', async () => {
    const repo = new PrismaWarmerMediaAssetRepository(prisma);
    const input = { kind: WarmerMessageKind.STICKER as const, mimeType: 'image/webp', sizeBytes: 10, sha256: fx.uid(), createdById: 'u1' };
    const first = await repo.createIfAbsent({ ...input, storageKey: `${fx.run}/1` });
    const again = await repo.createIfAbsent({ ...input, storageKey: `${fx.run}/2` });
    expect([first.created, again.created]).toEqual([true, false]);
    expect(again.asset).toEqual(first.asset);
    expect(await repo.findBySha256(input.sha256)).toEqual(first.asset);
    expect(await repo.setEnabled(first.asset.id, false)).toMatchObject({ enabled: false });
    expect((await repo.listEnabled()).map((a) => a.id)).not.toContain(first.asset.id);
    expect(await repo.setEnabled('nada', true)).toBeNull();
  });
});

describe('avisos', () => {
  it('um por número, tipo e público no período, mesmo com pedidos simultâneos', async () => {
    const repo = new PrismaWarmerNotificationRepository(prisma);
    const { id: numberId } = await fx.enrolled();
    const day = 86_400_000;
    const reserve = (audience: WarmerNotificationAudience, at: Date) =>
      repo.tryReserve({ numberId, kind: WarmerNotificationKind.RESTRICTION, audience, now: at, notSince: new Date(at.getTime() - day) });
    const { TENANT, PLATFORM } = WarmerNotificationAudience;
    const raced = await Promise.all([1, 2, 3].map(() => reserve(TENANT, now)));
    expect(raced.filter(Boolean)).toHaveLength(1);
    expect(await reserve(PLATFORM, now)).toBe(true);
    expect(await reserve(TENANT, new Date(now.getTime() + day - 1))).toBe(false);
    expect(await reserve(TENANT, new Date(now.getTime() + day))).toBe(true);
  });
});
