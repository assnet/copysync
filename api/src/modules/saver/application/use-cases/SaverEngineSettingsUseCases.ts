import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { SaverSettingsInvalidError } from '../../../../shared/errors/internal/SaverExportErrors';
import type { ISaverEngineSettingsProvider, ISaverEngineSettingsRepository } from '../../domain/contracts/ISaverEngineSettings';
import {
  DEFAULT_SAVER_ENGINE_SETTINGS,
  SAVER_ENGINE_SETTINGS_RANGES,
  diffSaverEngineSettings,
  validateSaverEngineSettings,
  type SaverEngineSettings,
} from '../../domain/services/saverEngineSettings';
import { assertSaverPlatform, type SaverPlatformActor } from './saverPlatformActor';

export interface SaverEngineSettingsDTO {
  settings: SaverEngineSettings;
  defaults: SaverEngineSettings;
  ranges: typeof SAVER_ENGINE_SETTINGS_RANGES;
  /** null = nunca gravada (valem os padrões). */
  updatedAt: Date | null;
  updatedById: string | null;
}

const toDTO = (settings: SaverEngineSettings, updatedAt: Date | null, updatedById: string | null): SaverEngineSettingsDTO => ({
  settings,
  defaults: DEFAULT_SAVER_ENGINE_SETTINGS,
  ranges: SAVER_ENGINE_SETTINGS_RANGES,
  updatedAt,
  updatedById,
});

export class GetSaverEngineSettingsUseCase {
  constructor(private readonly repo: Pick<ISaverEngineSettingsRepository, 'get'>) {}

  async execute(actor: SaverPlatformActor): Promise<SaverEngineSettingsDTO> {
    assertSaverPlatform(actor);
    const record = await this.repo.get();
    return toDTO(record?.settings ?? DEFAULT_SAVER_ENGINE_SETTINGS, record?.updatedAt ?? null, record?.updatedById ?? null);
  }
}

export interface UpdateSaverEngineSettingsInput {
  actor: SaverPlatformActor;
  /** Configuração completa, sem confiar no formato. */
  settings: unknown;
  /** `updatedAt` da leitura que o super admin editou; null = nunca gravada. */
  expectedUpdatedAt: Date | null;
}

export class UpdateSaverEngineSettingsUseCase {
  constructor(
    private readonly repo: ISaverEngineSettingsRepository,
    private readonly audit: IAuditLogRepository,
    private readonly provider?: Pick<ISaverEngineSettingsProvider, 'refresh'>,
  ) {}

  async execute(input: UpdateSaverEngineSettingsInput): Promise<SaverEngineSettingsDTO> {
    assertSaverPlatform(input.actor);
    const validation = validateSaverEngineSettings(input.settings);
    if (!validation.ok) throw new SaverSettingsInvalidError(validation.field, validation.message);

    const { userId } = input.actor;
    const previous = (await this.repo.get())?.settings ?? DEFAULT_SAVER_ENGINE_SETTINGS;
    // Outra gravação entre a leitura e esta = conflito; então `previous` é mesmo o que foi trocado.
    const saved = await this.repo.save(validation.value, userId, input.expectedUpdatedAt);
    await this.audit.create({
      userId,
      action: 'SAVER_SETTINGS_UPDATED',
      meta: { changes: diffSaverEngineSettings(previous, saved.settings) },
    });
    // Este processo relê já; o `worker` relê sozinho em até 30 s.
    await this.provider?.refresh();
    return toDTO(saved.settings, saved.updatedAt, saved.updatedById);
  }
}
