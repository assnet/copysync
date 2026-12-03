import type { PrismaClient } from '@prisma/client';
import type {
  ActiveMonitoredGroup, BroadcastGroupInput, IGroupMonitorRepository, MonitoredGroupInput, TenantGroupJids,
} from '../../domain/contracts/IGroupMonitorRepository';
import { PRODUCT_SESSION_WHERE } from '../../../sessions/infrastructure/productSessionFilter';
import type { BroadcastGroup, GroupMonitorConfig, MonitoredGroup } from '../../domain/entities/GroupMonitor';
import { DEFAULT_MONITOR_SETTINGS, type MonitorSettingsWithWeekdays } from '../../domain/services/monitorSettings';
import { PrismaGroupMonitorMapper } from '../mappers/PrismaGroupMonitorMapper';

const groupView = { select: { groupName: true, groupAvatarUrl: true } } as const;
const { toConfig } = PrismaGroupMonitorMapper;

/** Monitoramento de grupos. Toda consulta filtra por `tenantId`. */
export class PrismaGroupMonitorRepository implements IGroupMonitorRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async sessionExists(tenantId: string, sessionId: string): Promise<boolean> {
    return (await this.prisma.session.count({ where: { id: sessionId, tenantId, deletedAt: null, ...PRODUCT_SESSION_WHERE } })) > 0;
  }

  async sessionEngines(tenantId: string, sessionIds: string[]): Promise<Map<string, string>> {
    const ids = [...new Set(sessionIds)];
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.session.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, engine: true } });
    return new Map(rows.map((r) => [r.id, r.engine]));
  }

  async findConfig(tenantId: string, sessionId: string): Promise<GroupMonitorConfig | null> {
    const r = await this.prisma.groupMonitorConfig.findUnique({ where: { tenantId_sessionId: { tenantId, sessionId } } });
    return r ? toConfig(r) : null;
  }

  async saveSettings(tenantId: string, sessionId: string, settings: MonitorSettingsWithWeekdays): Promise<GroupMonitorConfig> {
    const data = PrismaGroupMonitorMapper.toSettingsData(settings);
    const r = await this.prisma.groupMonitorConfig.upsert({
      where: { tenantId_sessionId: { tenantId, sessionId } },
      create: { tenantId, sessionId, ...data },
      update: data,
    });
    return toConfig(r);
  }

  async ensureConfig(tenantId: string, sessionId: string): Promise<string> {
    const r = await this.prisma.groupMonitorConfig.upsert({
      where: { tenantId_sessionId: { tenantId, sessionId } },
      create: { tenantId, sessionId, ...DEFAULT_MONITOR_SETTINGS },
      update: {},
      select: { id: true },
    });
    return r.id;
  }

  async listMonitored(tenantId: string, sessionId: string): Promise<MonitoredGroup[]> {
    const rows = await this.prisma.monitoredGroup.findMany({
      where: { tenantId, sessionId },
      include: { conversation: groupView },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id, conversationId: r.conversationId, groupJid: r.groupJid, keywords: r.keywords,
      title: r.conversation.groupName, avatarUrl: r.conversation.groupAvatarUrl,
    }));
  }

  async listBroadcast(tenantId: string, monitorSessionId: string): Promise<BroadcastGroup[]> {
    const rows = await this.prisma.broadcastGroup.findMany({
      where: { tenantId, config: { sessionId: monitorSessionId } },
      include: { conversation: groupView },
      orderBy: { position: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id, sessionId: r.sessionId, conversationId: r.conversationId, groupJid: r.groupJid, position: r.position,
      title: r.conversation.groupName, avatarUrl: r.conversation.groupAvatarUrl,
    }));
  }

  async replaceMonitored(tenantId: string, sessionId: string, configId: string, groups: MonitoredGroupInput[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.monitoredGroup.deleteMany({ where: { tenantId, sessionId } }),
      this.prisma.monitoredGroup.createMany({
        data: groups.map((g) => ({ tenantId, sessionId, configId, conversationId: g.conversationId, groupJid: g.groupJid, keywords: g.keywords })),
      }),
    ]);
  }

  async replaceBroadcast(tenantId: string, _monitorSessionId: string, configId: string, groups: BroadcastGroupInput[]): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (groups.length > 0) {
        // Linhas dos mesmos grupos em outros monitoramentos; ficam só as de sessão apagada (dona ou do monitor)
        const others = await tx.broadcastGroup.findMany({
          where: { tenantId, configId: { not: configId }, OR: groups.map((g) => ({ sessionId: g.sessionId, conversationId: g.conversationId })) },
          select: { id: true, sessionId: true, config: { select: { sessionId: true } } },
        });
        if (others.length > 0) {
          const ids = [...new Set(others.flatMap((o) => [o.sessionId, o.config.sessionId]))];
          const alive = new Set((await tx.session.findMany({ where: { tenantId, id: { in: ids }, deletedAt: null }, select: { id: true } })).map((r) => r.id));
          const stale = others.filter((o) => !alive.has(o.sessionId) || !alive.has(o.config.sessionId)).map((o) => o.id);
          if (stale.length > 0) await tx.broadcastGroup.deleteMany({ where: { tenantId, id: { in: stale } } });
        }
      }
      await tx.broadcastGroup.deleteMany({ where: { tenantId, configId } });
      await tx.broadcastGroup.createMany({
        data: groups.map((g, position) => ({ tenantId, sessionId: g.sessionId, configId, conversationId: g.conversationId, groupJid: g.groupJid, position })),
      });
    });
  }

  async tenantGroupJids(tenantId: string): Promise<TenantGroupJids> {
    const [monitored, broadcast] = await Promise.all([
      this.prisma.monitoredGroup.findMany({ where: { tenantId }, select: { sessionId: true, groupJid: true } }),
      this.prisma.broadcastGroup.findMany({ where: { tenantId }, select: { sessionId: true, groupJid: true, config: { select: { sessionId: true } } } }),
    ]);
    // Grupo não tem relação com Session no schema: engine e soft delete numa consulta só (sessão sumida = WhatsApp, apagada)
    const ids = [...new Set([...monitored, ...broadcast].map((g) => g.sessionId).concat(broadcast.map((b) => b.config.sessionId)))];
    const rows = ids.length === 0 ? [] : await this.prisma.session.findMany({
      where: { tenantId, id: { in: ids } }, select: { id: true, engine: true, deletedAt: true },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const engineOf = (id: string) => byId.get(id)?.engine ?? 'baileys';
    const alive = (id: string) => byId.get(id)?.deletedAt === null;
    return {
      monitored: monitored.map((m) => ({ ...m, engine: engineOf(m.sessionId), live: alive(m.sessionId) })),
      broadcast: broadcast.map((b) => ({
        sessionId: b.sessionId, groupJid: b.groupJid, monitorSessionId: b.config.sessionId, engine: engineOf(b.sessionId),
        live: alive(b.sessionId) && alive(b.config.sessionId),
      })),
    };
  }

  /** Índice (sessionId, groupJid); tenant e monitoramento ligado no mesmo filtro. */
  async findActiveMonitoredGroup(tenantId: string, sessionId: string, groupJid: string): Promise<ActiveMonitoredGroup | null> {
    const r = await this.prisma.monitoredGroup.findFirst({
      where: { sessionId, groupJid, tenantId, config: { enabled: true } },
      select: {
        id: true, tenantId: true, configId: true, keywords: true,
        config: { select: { windowStartMinute: true, windowEndMinute: true, weekdaysMask: true, captureOutsideWindow: true } },
      },
    });
    return r && { id: r.id, tenantId: r.tenantId, configId: r.configId, keywords: r.keywords, ...r.config };
  }
}
