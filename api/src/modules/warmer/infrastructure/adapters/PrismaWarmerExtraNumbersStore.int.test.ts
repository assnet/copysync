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

  it('conta: nome e plano do Aquecedor, mesmo suspenso, sem confundir com outro produto', async () => {
    const [tenantId, bare] = [await fx.tenant(), await fx.tenant()];
    await prisma.tenantProduct.createMany({
      data: [
        { tenantId, product: 'SAVER', status: 'ACTIVE', planSlug: 'SAVER_PRO', source: 'ADMIN' },
        { tenantId, product: 'WARMER', status: 'INACTIVE', planSlug: 'WARMER_MAX', source: 'BILLING' },
      ],
    });
    expect(await store.findTenant(tenantId)).toEqual({ name: fx.run, status: 'ACTIVE', planSlug: 'WARMER_MAX', source: 'BILLING' });
    await prisma.tenant.update({ where: { id: bare }, data: { status: 'SUSPENDED' } });
    expect(await store.findTenant(bare)).toEqual({ name: fx.run, status: 'SUSPENDED', planSlug: null, source: null });
    expect(await store.findTenant('nao-existe')).toBeNull();
  });
});
