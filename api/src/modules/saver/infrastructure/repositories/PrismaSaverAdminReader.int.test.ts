import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { prisma } from '../../../../shared/database/prisma.client';
import { SaverAdminReadUnavailableError } from '../../../../shared/errors/internal/SaverExportErrors';
import { PrismaPlatformSaverContactRepository } from './PrismaPlatformSaverContactRepository';
import { PrismaSaverAdminReader } from './PrismaSaverAdminReader';

/*
 * Tempo máximo das leituras do painel do super admin no Postgres descartável: a leitura fica presa atrás de uma trava
 * de tabela segurada por outra conexão, estoura os 3 s e vira 503; o `SET LOCAL` morre com a transação.
 */
const blocker = new PrismaClient();
const reader = new PrismaSaverAdminReader(prisma);
const now = new Date();
const input = { now, since: new Date(now.getTime() - 15 * 24 * 60 * 60_000), timeZone: 'America/Sao_Paulo' };

/** Segura `table` com trava exclusiva enquanto `read` roda. */
const whileLocked = <T>(table: string, read: () => Promise<T>): Promise<T> =>
  blocker.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
    return read();
  }, { timeout: 15_000 });

const blocker2 = new PrismaClient();
const whileLocked2 = <T>(table: string, read: () => Promise<T>): Promise<T> =>
  blocker2.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
    return read();
  }, { timeout: 15_000 });

const timeoutsInPool = async (): Promise<string[]> => {
  const rows = await Promise.all(Array.from({ length: 12 }, () => prisma.$queryRaw<{ statement_timeout: string }[]>`SHOW statement_timeout`));
  return [...new Set(rows.map((r) => r[0]!.statement_timeout))];
};

const run = `svrd${Date.now()}`;
const VOLUME = 120_000;
let big = '';

beforeAll(async () => {
  big = (await prisma.tenant.create({ data: { name: `${run} Grande`, slug: `${run}-grande` } })).id;
  await prisma.tenantProduct.create({ data: { tenantId: big, product: 'SAVER', status: 'ACTIVE', planSlug: 'SAVER_MAX', source: 'ADMIN' } });
  await prisma.saverGroup.create({ data: { id: `${run}-g`, tenantId: big, groupJid: `${run}@g.us`, name: 'g' } });
  await prisma.$executeRawUnsafe(`
    INSERT INTO "saver_contacts" ("id", "lid", "firstSeenAt", "lastSeenAt")
    SELECT '${run}-c' || i, '${run}-' || i, now(), now() FROM generate_series(1, ${VOLUME}) i`);
  await prisma.$executeRawUnsafe(`
    INSERT INTO "saver_group_memberships" ("id", "tenantId", "groupId", "contactId", "firstExtractedAt", "lastExtractedAt")
    SELECT '${run}-m' || i, '${big}', '${run}-g', '${run}-c' || i, now(), now() FROM generate_series(1, ${VOLUME}) i`);
}, 60_000);

afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { id: big } });
  await prisma.$executeRawUnsafe(`DELETE FROM "saver_contacts" WHERE "id" LIKE '${run}-c%'`);
  await blocker.$disconnect();
  await blocker2.$disconnect();
}, 60_000);

describe('contatos da conta fora da lista de contas', () => {
  const filter = { planSlug: null, status: null, search: run };

  it('a lista não lê vínculos nem contatos: responde com as duas tabelas travadas e conta grande na página', async () => {
    const rows = await whileLocked('saver_group_memberships', () => whileLocked2('saver_contacts', () => reader.listAccounts(filter, null, 26, now)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tenantId: big, groupsUsed: 1, contactsUsed: null });
  }, 20_000);

  it('o detalhe conta os contatos da conta grande', async () => {
    expect(await reader.findAccount(big, now, 10)).toMatchObject({ tenantId: big, contactsUsed: VOLUME, contactsUnavailable: false, groupsUsed: 1 });
  }, 20_000);

  it('contagem presa no detalhe: contatos nulos com o indicador e o resto da conta, sem 503', async () => {
    const detail = await whileLocked('saver_group_memberships', () => reader.findAccount(big, now, 10));
    expect(detail).toMatchObject({ tenantId: big, contactsUsed: null, contactsUnavailable: true, groupsUsed: 1, product: { planSlug: 'SAVER_MAX' } });
  }, 20_000);
});

describe('tempo máximo das leituras do painel do super admin do Saver', () => {
  it('visão geral presa passa de 3 s e vira SaverAdminReadUnavailableError', async () => {
    const started = Date.now();
    await expect(whileLocked('saver_groups', () => reader.overview(input))).rejects.toBeInstanceOf(SaverAdminReadUnavailableError);
    expect(Date.now() - started).toBeLessThan(6_000);
  }, 20_000);

  it('lista de contas e contagem da base presas também', async () => {
    const accounts = whileLocked('tenant_products', () => reader.listAccounts({ planSlug: null, status: null, search: null }, null, 26, now));
    await expect(accounts).rejects.toBeInstanceOf(SaverAdminReadUnavailableError);
    const contacts = whileLocked('saver_contacts', () => new PrismaPlatformSaverContactRepository(prisma).countAll());
    await expect(contacts).rejects.toBeInstanceOf(SaverAdminReadUnavailableError);
  }, 20_000);

  it('o tempo máximo não fica na conexão: depois do estouro o pool segue sem limite e a leitura volta', async () => {
    expect(await timeoutsInPool()).toEqual(['0']);
    await expect(reader.overview(input)).resolves.toMatchObject({ groups: expect.any(Object) });
  });
});
