import { afterAll, expect, it } from 'vitest';
import { prisma } from '../../../../shared/database/prisma.client';
import { PrismaWarmerTeamReader } from './PrismaWarmerTeamReader';
import { warmerFixtures } from './warmerIntFixtures';

const fx = warmerFixtures('team');
const team = new PrismaWarmerTeamReader(prisma);

const user = (name: string, isSuperAdmin = false) =>
  prisma.user.create({ data: { name, email: `${fx.run}-${name}@example.test`, isSuperAdmin } });

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: fx.run } } });
  await fx.cleanup();
});

it('avisos vão só para ADMIN da própria conta e para super admins', async () => {
  const [mine, other] = [await fx.tenant(), await fx.tenant()];
  const [admin, operator, stranger, root] = [await user('admin'), await user('operador'), await user('outro'), await user('raiz', true)];
  await prisma.userTenant.createMany({
    data: [
      { userId: admin.id, tenantId: mine, role: 'ADMIN' },
      { userId: operator.id, tenantId: mine, role: 'OPERATOR' },
      { userId: stranger.id, tenantId: other, role: 'ADMIN' },
    ],
  });
  expect(await team.tenantAdmins(mine)).toEqual({ workspaceName: fx.run, admins: [{ name: 'admin', email: admin.email }] });
  expect(await team.tenantAdmins('inexistente')).toEqual({ workspaceName: '', admins: [] });
  expect((await team.superAdmins()).map((u) => u.email)).toContain(root.email);
  expect((await team.superAdmins()).map((u) => u.email)).not.toContain(admin.email);
});
