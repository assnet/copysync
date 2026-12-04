import type { Prisma, PrismaClient } from '@prisma/client';
import type { WarmerNumber, WarmerRestrictionEvent } from '../../domain/entities/WarmerEntities';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionResolution,
} from '../../domain/enums/WarmerEnums';
import { CLOSED_BREAKER } from '../../domain/services/circuitBreaker';
import type {
  IWarmerRestrictionEventRepository,
  OpenWarmerRestrictionInput,
  ResolveWarmerRestrictionInput,
  WarmerRestrictionKey,
  WarmerRestrictionRow,
} from '../../domain/contracts/IWarmerRestrictionEventRepository';
import { PrismaWarmerMapper } from '../mappers/PrismaWarmerMapper';
import { assertActiveSlot, reactivateIn } from './PrismaWarmerNumberRepository';
import { lockWarmerSlots } from './warmerSlots';
import { abortRunningIn, lockNumbers, lockNumbersWithPeers } from './warmerTx';

export class PrismaWarmerRestrictionEventRepository implements IWarmerRestrictionEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async openAndPause(input: OpenWarmerRestrictionInput): Promise<{ event: WarmerRestrictionEvent; number: WarmerNumber } | null> {
    const { numberId, signal, evidence, now } = input;
    return this.prisma.$transaction(async (tx) => {
      // Com a linha travada e fora de `ACTIVE` após o 1º sinal, o 2º sai aqui; o índice parcial é a rede.
      const [row] = await lockNumbersWithPeers(tx, [numberId]);
      if (!row || row.status !== WarmerNumberStatus.ACTIVE) return null;
      if ((await tx.warmerRestrictionEvent.count({ where: { numberId, resolvedAt: null } })) > 0) return null;
      const event = await tx.warmerRestrictionEvent.create({
        data: { numberId, tenantId: row.tenantId, signal, evidence: evidence as Prisma.InputJsonObject, detectedAt: now },
      });
      await abortRunningIn(tx, {
        numberIds: [numberId], reason: WarmerAbortReason.RESTRICTION, now, nextPlanAt: input.partnersNextPlanAt,
      });
      const number = await tx.warmerNumber.update({
        where: { id: numberId },
        data: { status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION },
      });
      return { event: PrismaWarmerMapper.restrictionEvent(event), number: PrismaWarmerMapper.number(number) };
    });
  }

  async resolveAndResume(input: ResolveWarmerRestrictionInput, limit: number): Promise<WarmerNumber | null> {
    const { tenantId, numberId, userId, now } = input;
    return this.prisma.$transaction(async (tx) => {
      await lockWarmerSlots(tx, tenantId);
      const [row] = await lockNumbers(tx, [numberId]);
      if (!row || row.tenantId !== tenantId) return null;
      if (row.status !== WarmerNumberStatus.PAUSED || row.pauseReason !== WarmerPauseReason.RESTRICTION) return null;
      await assertActiveSlot(tx, tenantId, limit);
      await tx.warmerRestrictionEvent.updateMany({
        where: { numberId, tenantId, resolvedAt: null },
        data: { resolvedAt: now, resolvedByUserId: userId, resolution: WarmerRestrictionResolution.RESUMED },
      });
      await tx.warmerNumber.update({
        where: { id: numberId },
        data: { ...CLOSED_BREAKER, breakerState: WarmerBreakerState.HALF_OPEN },
      });
      return PrismaWarmerMapper.number(await reactivateIn(tx, numberId, now));
    });
  }

  async resumedNumberIdsSince(since: Date): Promise<string[]> {
    const rows = await this.prisma.warmerRestrictionEvent.findMany({
      where: { resolution: WarmerRestrictionResolution.RESUMED, resolvedAt: { gte: since } },
      distinct: ['numberId'],
      select: { numberId: true },
    });
    return rows.map((r) => r.numberId);
  }

  async listForPlatform(
    filter: { open?: boolean; numberId?: string },
    after: WarmerRestrictionKey | null,
    limit: number,
  ): Promise<WarmerRestrictionRow[]> {
    const rows = await this.prisma.warmerRestrictionEvent.findMany({
      where: {
        ...(filter.open === undefined ? {} : { resolvedAt: filter.open ? null : { not: null } }),
        ...(filter.numberId ? { numberId: filter.numberId } : {}),
        ...(after ? { OR: [{ detectedAt: { lt: after.detectedAt } }, { detectedAt: after.detectedAt, id: { lt: after.id } }] } : {}),
      },
      orderBy: [{ detectedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: {
        tenant: { select: { name: true } },
        number: { select: { phone: true, session: { select: { name: true } } } },
      },
    });
    // Sem chave estrangeira de propósito: o evento sobrevive ao usuário.
    const userIds = [...new Set(rows.flatMap((r) => r.resolvedByUserId ?? []))];
    const users = userIds.length === 0
      ? []
      : await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
    const nameOf = new Map(users.map((u) => [u.id, u.name]));
    return rows.map(({ tenant, number, ...row }) => ({
      ...PrismaWarmerMapper.restrictionEvent(row),
      tenantName: tenant.name,
      sessionName: number.session.name,
      phone: number.phone,
      resolvedByName: nameOf.get(row.resolvedByUserId ?? '') ?? null,
    }));
  }
}
