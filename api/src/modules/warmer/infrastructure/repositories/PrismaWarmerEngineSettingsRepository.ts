import type { Prisma, PrismaClient } from '@prisma/client';
import { WarmerSettingsConflictError } from '../../../../shared/errors/internal/WarmerErrors';
import { parseEngineSettings, type WarmerEngineSettings } from '../../domain/services/engineSettings';
import type { IWarmerEngineSettingsRepository, WarmerEngineSettingsRecord } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import { ts } from './warmerTx';

/** Chave em `platform_settings` (WARM-63). */
export const WARMER_ENGINE_SETTINGS_KEY = 'warmer_engine';

/**
 * Concorrência otimista por `updatedAt` (molde `PrismaWorkerScalingSettingsRepository`): `null` = primeira gravação, com
 * `ON CONFLICT DO NOTHING`; data = update condicionado. 0 linhas = conflito.
 */
export class PrismaWarmerEngineSettingsRepository implements IWarmerEngineSettingsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async get(): Promise<WarmerEngineSettingsRecord | null> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: WARMER_ENGINE_SETTINGS_KEY } });
    return row ? { settings: parseEngineSettings(row.value), updatedAt: row.updatedAt, updatedById: row.updatedById } : null;
  }

  async save(settings: WarmerEngineSettings, actorId: string | null, expectedUpdatedAt: Date | null): Promise<WarmerEngineSettingsRecord> {
    // Sempre depois do esperado: duas gravações no mesmo ms não podem repetir o `updatedAt`.
    const updatedAt = new Date(Math.max(Date.now(), (expectedUpdatedAt?.getTime() ?? 0) + 1));
    const count =
      expectedUpdatedAt === null
        ? await this.prisma.$executeRaw`
            INSERT INTO "platform_settings" ("key", "value", "updatedById", "updatedAt")
            VALUES (${WARMER_ENGINE_SETTINGS_KEY}, ${JSON.stringify(settings)}::jsonb, ${actorId}, ${ts(updatedAt)})
            ON CONFLICT ("key") DO NOTHING`
        : (
            await this.prisma.platformSetting.updateMany({
              where: { key: WARMER_ENGINE_SETTINGS_KEY, updatedAt: expectedUpdatedAt },
              data: { value: settings as unknown as Prisma.InputJsonValue, updatedById: actorId, updatedAt },
            })
          ).count;
    if (count === 0) throw new WarmerSettingsConflictError();
    return { settings, updatedAt, updatedById: actorId };
  }
}
