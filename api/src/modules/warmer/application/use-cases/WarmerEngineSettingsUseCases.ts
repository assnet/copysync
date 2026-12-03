import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { WarmerSettingsInvalidError } from '../../../../shared/errors/internal/WarmerErrors';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import { DEFAULT_ENGINE_SETTINGS, validateEngineSettings, type WarmerEngineSettings } from '../../domain/services/engineSettings';
import { assertWarmerPlatform, type WarmerPlatformActor } from './warmerActor';

export interface WarmerEngineSettingsDTO {
  settings: WarmerEngineSettings;
  defaults: WarmerEngineSettings;
  /** null = nunca gravada (valem os padrões). */
  updatedAt: Date | null;
  updatedById: string | null;
}

export class GetWarmerEngineSettingsUseCase {
  constructor(private readonly repo: IWarmerEngineSettingsRepository) {}

  async execute(actor: WarmerPlatformActor): Promise<WarmerEngineSettingsDTO> {
    assertWarmerPlatform(actor);
    const record = await this.repo.get();
    return {
      settings: record?.settings ?? DEFAULT_ENGINE_SETTINGS,
      defaults: DEFAULT_ENGINE_SETTINGS,
      updatedAt: record?.updatedAt ?? null,
      updatedById: record?.updatedById ?? null,
    };
  }
}

export type SettingsDiff = Record<string, { from: unknown; to: unknown }>;

/** Campos que mudaram, por caminho com pontos. Lista entra inteira; e-mail vira só a quantidade. */
export function diffEngineSettings(from: WarmerEngineSettings, to: WarmerEngineSettings): SettingsDiff {
  const diff: SettingsDiff = {};
  const walk = (a: unknown, b: unknown, path: string): void => {
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      for (const key of Object.keys(b)) {
        walk((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key);
      }
      return;
    }
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    diff[path] = path === 'notifications.platformEmails'
      ? { from: (a as string[]).length, to: (b as string[]).length }
      : { from: a, to: b };
  };
  walk(from, to, '');
  return diff;
}

export interface UpdateWarmerEngineSettingsInput {
  actor: WarmerPlatformActor;
  /** Configuração completa, sem confiar no formato. */
  settings: unknown;
  /** `updatedAt` da leitura que o super admin editou; null = nunca gravada. */
  expectedUpdatedAt: Date | null;
}

export class UpdateWarmerEngineSettingsUseCase {
  constructor(
    private readonly repo: IWarmerEngineSettingsRepository,
    private readonly audit: IAuditLogRepository,
    private readonly provider?: Pick<IWarmerEngineSettingsProvider, 'refresh'>,
  ) {}

  async execute(input: UpdateWarmerEngineSettingsInput): Promise<WarmerEngineSettingsDTO> {
    assertWarmerPlatform(input.actor);
    const validation = validateEngineSettings(input.settings);
    if (!validation.ok) throw new WarmerSettingsInvalidError(validation.field, validation.message);

    const { userId } = input.actor;
    const previous = (await this.repo.get())?.settings ?? DEFAULT_ENGINE_SETTINGS;
    // Outra gravação entre a leitura e esta = conflito; então `previous` é mesmo o que foi trocado.
    const saved = await this.repo.save(validation.value, userId, input.expectedUpdatedAt);
    await this.audit.create({
      userId,
      action: 'WARMER_SETTINGS_UPDATED',
      meta: { changes: diffEngineSettings(previous, saved.settings) },
    });
    // Os demais processos releem sozinhos em até 30 s.
    await this.provider?.refresh();
    return { settings: saved.settings, defaults: DEFAULT_ENGINE_SETTINGS, updatedAt: saved.updatedAt, updatedById: saved.updatedById };
  }
}
