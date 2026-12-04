import { Prisma, type PrismaClient } from '@prisma/client';
import { SaverSettingsConflictError } from '../../../../shared/errors/internal/SaverExportErrors';
import type { ISaverEngineSettingsRepository, SaverEngineSettingsRecord } from '../../domain/contracts/ISaverEngineSettings';
import { parseSaverEngineSettings, type SaverEngineSettings } from '../../domain/services/saverEngineSettings';

export const SAVER_ENGINE_SETTINGS_KEY = 'saver_engine';

/**
 * Concorrência otimista por `updatedAt` (molde `PrismaWorkerScalingSettingsRepository`): `null` = primeira gravação, com
 * `ON CONFLICT DO NOTHING`; data = update condicionado. 0 linhas = conflito.
 */
export class PrismaSaverEngineSettingsRepository implements ISaverEngineSettingsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async get(): Promise<SaverEngineSettingsRecord | null> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: SAVER_ENGINE_SETTINGS_KEY } });
    return row ? { settings: parseSaverEngineSettings(row.value), updatedAt: row.updatedAt, updatedById: row.updatedById } : null;
  }

  async save(settings: SaverEngineSettings, actorId: string | null, expectedUpdatedAt: Date | null): Promise<SaverEngineSettingsRecord> {
    // Sempre depois do esperado: duas gravações no mesmo ms não podem repetir o `updatedAt`.
    const updatedAt = new Date(Math.max(Date.now(), (expectedUpdatedAt?.getTime() ?? 0) + 1));
    const count =
      expectedUpdatedAt === null
        ? await this.prisma.$executeRaw`
            INSERT INTO "platform_settings" ("key", "value", "updatedById", "updatedAt")
            VALUES (${SAVER_ENGINE_SETTINGS_KEY}, ${JSON.stringify(settings)}::jsonb, ${actorId}, ${Prisma.sql`${updatedAt.toISOString()}::timestamp(3)`})
            ON CONFLICT ("key") DO NOTHING`
        : (
            await this.prisma.platformSetting.updateMany({
              where: { key: SAVER_ENGINE_SETTINGS_KEY, updatedAt: expectedUpdatedAt },
              data: { value: settings as unknown as Prisma.InputJsonValue, updatedById: actorId, updatedAt },
            })
          ).count;
    if (count === 0) throw new SaverSettingsConflictError();
    return { settings, updatedAt, updatedById: actorId };
  }
}
