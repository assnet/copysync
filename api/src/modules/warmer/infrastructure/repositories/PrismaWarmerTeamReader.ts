import type { PrismaClient } from '@prisma/client';
import type { WarmerNoticeRecipient } from '../../domain/contracts/IWarmerNotifier';
import type { IWarmerTeamReader } from '../../domain/contracts/IWarmerTeamReader';

const recipient = { name: true, email: true } as const;

export class PrismaWarmerTeamReader implements IWarmerTeamReader {
  constructor(private readonly prisma: PrismaClient) {}

  async tenantAdmins(tenantId: string): Promise<{ workspaceName: string; admins: WarmerNoticeRecipient[] }> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        userTenants: { where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' }, select: { user: { select: recipient } } },
      },
    });
    return { workspaceName: tenant?.name ?? '', admins: tenant?.userTenants.map((m) => m.user) ?? [] };
  }

  superAdmins(): Promise<WarmerNoticeRecipient[]> {
    return this.prisma.user.findMany({ where: { isSuperAdmin: true }, orderBy: { createdAt: 'asc' }, select: recipient });
  }
}
