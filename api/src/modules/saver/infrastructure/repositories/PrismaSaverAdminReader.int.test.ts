import { afterAll, describe, expect, it } from 'vitest';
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

const timeoutsInPool = async (): Promise<string[]> => {
  const rows = await Promise.all(Array.from({ length: 12 }, () => prisma.$queryRaw<{ statement_timeout: string }[]>`SHOW statement_timeout`));
  return [...new Set(rows.map((r) => r[0]!.statement_timeout))];
};

afterAll(() => blocker.$disconnect());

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
