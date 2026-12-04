import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { warmerFixtures } from '../repositories/warmerIntFixtures';
import { PrismaWarmerExtraNumbersStore } from './PrismaWarmerExtraNumbersStore';

const fx = warmerFixtures('extras');
const store = new PrismaWarmerExtraNumbersStore(prisma);
const entitlements = (tenantId: string) =>
  prisma.tenantEntitlement.findMany({ where: { tenantId }, select: { key: true, value: true }, orderBy: { key: 'asc' } });

afterAll(fx.cleanup);

describe('PrismaWarmerExtraNumbersStore', () => {
  it('grava e regrava uma linha só da conta, sem tocar a chave do plano nem outra conta', async () => {
    const [tenantId, other] = [await fx.tenant(), await fx.tenant()];
    await prisma.tenantEntitlement.create({ data: { tenantId, key: 'warmer_numbers', value: 5 } });
    await store.set(tenantId, 3);
    await store.set(tenantId, 0);
    expect(await entitlements(tenantId)).toEqual([{ key: 'warmer_extra_numbers', value: 0 }, { key: 'warmer_numbers', value: 5 }]);
    expect(await entitlements(other)).toEqual([]);
  });

  it('diz se a conta existe', async () => {
    expect(await store.tenantExists(await fx.tenant())).toBe(true);
    expect(await store.tenantExists('nao-existe')).toBe(false);
  });
});
