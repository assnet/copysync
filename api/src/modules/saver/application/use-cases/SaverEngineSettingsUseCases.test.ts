import { describe, expect, it, vi } from 'vitest';
import { SaverSettingsConflictError } from '../../../../shared/errors/internal/SaverExportErrors';
import type { SaverEngineSettingsRecord } from '../../domain/contracts/ISaverEngineSettings';
import { DEFAULT_SAVER_ENGINE_SETTINGS, SAVER_ENGINE_SETTINGS_RANGES, type SaverEngineSettings } from '../../domain/services/saverEngineSettings';
import { GetSaverEngineSettingsUseCase, UpdateSaverEngineSettingsUseCase } from './SaverEngineSettingsUseCases';

const admin = { userId: 'root', isSuperAdmin: true };
const AT = new Date('2026-12-04T12:00:00.000Z');
const settings = (over: Partial<SaverEngineSettings> = {}): SaverEngineSettings => ({ ...DEFAULT_SAVER_ENGINE_SETTINGS, scanGapSeconds: [3, 5], ...over });

function setup(stored: SaverEngineSettingsRecord | null = null) {
  let record = stored;
  const repo = {
    get: vi.fn(async () => record),
    save: vi.fn(async (s: SaverEngineSettings, actorId: string | null, expected: Date | null) => {
      if ((record?.updatedAt.getTime() ?? null) !== (expected?.getTime() ?? null)) throw new SaverSettingsConflictError();
      record = { settings: s, updatedAt: new Date(AT.getTime() + 1000), updatedById: actorId };
      return record;
    }),
  };
  const audit = { create: vi.fn(async () => undefined) };
  const provider = { refresh: vi.fn(async () => undefined) };
  return { repo, audit, provider, get: new GetSaverEngineSettingsUseCase(repo), update: new UpdateSaverEngineSettingsUseCase(repo, audit, provider) };
}

describe('configuração do motor do Saver (super admin)', () => {
  it('nunca gravada devolve os padrões, as faixas e updatedAt nulo', async () => {
    const out = await setup().get.execute(admin);
    expect(out).toEqual({
      settings: DEFAULT_SAVER_ENGINE_SETTINGS, defaults: DEFAULT_SAVER_ENGINE_SETTINGS, ranges: SAVER_ENGINE_SETTINGS_RANGES, updatedAt: null, updatedById: null,
    });
  });

  it('quem não é super admin não lê nem grava', async () => {
    const h = setup();
    const actor = { userId: 'u', isSuperAdmin: false };
    await expect(h.get.execute(actor)).rejects.toMatchObject({ statusCode: 403 });
    await expect(h.update.execute({ actor, settings: settings(), expectedUpdatedAt: null })).rejects.toMatchObject({ statusCode: 403 });
    expect(h.repo.get).not.toHaveBeenCalled();
    expect(h.repo.save).not.toHaveBeenCalled();
  });

  it('grava, audita só a diferença e pede a releitura', async () => {
    const h = setup();
    const out = await h.update.execute({ actor: admin, settings: settings({ extractionPaused: true, pauseMinutes: 30 }), expectedUpdatedAt: null });
    expect(out.settings).toMatchObject({ extractionPaused: true, pauseMinutes: 30 });
    expect(out.updatedById).toBe('root');
    expect(h.audit.create).toHaveBeenCalledWith({
      userId: 'root',
      action: 'SAVER_SETTINGS_UPDATED',
      meta: { changes: { extractionPaused: { from: false, to: true }, pauseMinutes: { from: 15, to: 30 } } },
    });
    expect(h.provider.refresh).toHaveBeenCalledTimes(1);
  });

  it('valor fora da faixa = 400 com o campo, sem gravar nem auditar', async () => {
    const h = setup();
    await expect(h.update.execute({ actor: admin, settings: settings({ scanGapSeconds: [1, 5] }), expectedUpdatedAt: null }))
      .rejects.toMatchObject({ statusCode: 400, code: 'SAVER_SETTINGS_INVALID', meta: { field: 'scanGapSeconds.0' } });
    expect(h.repo.save).not.toHaveBeenCalled();
    expect(h.audit.create).not.toHaveBeenCalled();
  });

  it('gravação sobre leitura velha = 409 e nada é auditado', async () => {
    const h = setup({ settings: settings({ pauseMinutes: 20 }), updatedAt: AT, updatedById: 'other' });
    await expect(h.update.execute({ actor: admin, settings: settings(), expectedUpdatedAt: null }))
      .rejects.toMatchObject({ statusCode: 409, code: 'SAVER_SETTINGS_CONFLICT' });
    expect(h.audit.create).not.toHaveBeenCalled();
    expect(h.provider.refresh).not.toHaveBeenCalled();
    const ok = await h.update.execute({ actor: admin, settings: settings(), expectedUpdatedAt: AT });
    expect(ok.settings.pauseMinutes).toBe(15);
  });
});
