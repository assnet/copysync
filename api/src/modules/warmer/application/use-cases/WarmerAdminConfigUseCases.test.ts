import { describe, expect, it, vi } from 'vitest';
import { WarmerSettingsConflictError } from '../../../../shared/errors/internal/WarmerErrors';
import { DEFAULT_ENGINE_SETTINGS, type WarmerEngineSettings } from '../../domain/services/engineSettings';
import { GetWarmerEngineSettingsUseCase, UpdateWarmerEngineSettingsUseCase } from './WarmerEngineSettingsUseCases';
import { GetWarmerExtraNumbersUseCase, SetWarmerExtraNumbersUseCase } from './WarmerExtraNumbersUseCases';
import { NOW, engineSettings, fakeAudit, platformActor, slotSources } from './warmerPanelFakes';

function settingsSetup(saved: WarmerEngineSettings | null) {
  let record = saved && { settings: saved, updatedAt: NOW, updatedById: 'root' as string | null };
  const repo = {
    get: vi.fn(async () => record),
    save: vi.fn(async (settings: WarmerEngineSettings, actorId: string | null, expected: Date | null) => {
      if ((record?.updatedAt.getTime() ?? null) !== (expected?.getTime() ?? null)) throw new WarmerSettingsConflictError();
      return (record = { settings, updatedAt: new Date(NOW.getTime() + 1000), updatedById: actorId });
    }),
  };
  const audit = fakeAudit();
  const provider = { refresh: vi.fn(async () => undefined) };
  return { repo, audit, provider, update: new UpdateWarmerEngineSettingsUseCase(repo, audit, provider) };
}

describe('configuração do motor', () => {
  it('nunca gravada: devolve os padrões, sem data', async () => {
    expect(await new GetWarmerEngineSettingsUseCase(settingsSetup(null).repo).execute(platformActor())).toEqual({
      settings: DEFAULT_ENGINE_SETTINGS, defaults: DEFAULT_ENGINE_SETTINGS, updatedAt: null, updatedById: null,
    });
  });

  it('grava, relê o provider e audita só o que mudou; e-mail nunca vai para a auditoria', async () => {
    const { update, audit, provider } = settingsSetup(engineSettings());
    const next = engineSettings({ enabled: false });
    next.delays.readSeconds = [5, 60];
    next.notifications.platformEmails = ['dono@exemplo.com'];
    const out = await update.execute({ actor: platformActor(), settings: next, expectedUpdatedAt: NOW });
    expect(out.settings.enabled).toBe(false);
    expect(provider.refresh).toHaveBeenCalled();
    expect(audit.entries).toEqual([{
      userId: 'root',
      action: 'WARMER_SETTINGS_UPDATED',
      meta: { changes: {
        enabled: { from: true, to: false },
        'delays.readSeconds': { from: [4, 90], to: [5, 60] },
        'notifications.platformEmails': { from: 0, to: 1 },
      } },
    }]);
  });

  it('primeira gravação com null', async () => {
    const { update, repo } = settingsSetup(null);
    await update.execute({ actor: platformActor(), settings: engineSettings(), expectedUpdatedAt: null });
    expect(repo.save).toHaveBeenCalledWith(expect.anything(), 'root', null);
  });

  it('outra gravação no meio = 409, sem auditoria', async () => {
    const { update, audit } = settingsSetup(engineSettings());
    await expect(update.execute({ actor: platformActor(), settings: engineSettings(), expectedUpdatedAt: new Date(0) }))
      .rejects.toMatchObject({ code: 'WARMER_SETTINGS_CONFLICT', statusCode: 409 });
    expect(audit.entries).toEqual([]);
  });

  it('valor inválido = 400 com o campo, sem gravar', async () => {
    const { update, repo } = settingsSetup(engineSettings());
    const bad = engineSettings();
    bad.phases[1]!.untilDay = 2;
    await expect(update.execute({ actor: platformActor(), settings: bad, expectedUpdatedAt: NOW }))
      .rejects.toMatchObject({ code: 'WARMER_SETTINGS_INVALID', statusCode: 400, meta: { field: 'phases.1.untilDay' } });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('só super admin', async () => {
    const { update, repo } = settingsSetup(engineSettings());
    await expect(update.execute({ actor: platformActor(false), settings: engineSettings(), expectedUpdatedAt: NOW })).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.get).not.toHaveBeenCalled();
  });
});

describe('números extras', () => {
  function setup(over: { hasProduct?: boolean; exists?: boolean } = {}) {
    const snapshot: Record<string, unknown> = { warmer_numbers: 5 };
    const audit = fakeAudit();
    const store = {
      findTenant: vi.fn(async () => (over.exists === false ? null : { name: 'Loja', status: 'SUSPENDED', planSlug: 'WARMER_PRO', source: 'BILLING' as const })),
      set: vi.fn(async (_tenantId: string, extra: number) => { snapshot.warmer_extra_numbers = extra; }),
    };
    const deps = { ...slotSources(snapshot, over.hasProduct ?? true), store, numbers: { slotUsage: vi.fn(async () => ({ used: 2, active: 2 })) }, audit };
    return { deps, store, audit };
  }

  it('soma às vagas do plano e audita a troca', async () => {
    const { deps, audit } = setup();
    expect(await new SetWarmerExtraNumbersUseCase(deps).execute(platformActor(), 't1', 3)).toEqual({
      tenantId: 't1', tenantName: 'Loja', tenantStatus: 'SUSPENDED', productActive: true, planSlug: 'WARMER_PRO', source: 'BILLING', planNumbers: 5, extraNumbers: 3, slots: { used: 2, limit: 8 },
    });
    expect(audit.entries).toEqual([{ tenantId: 't1', userId: 'root', action: 'WARMER_EXTRA_NUMBERS_SET', meta: { from: 0, to: 3 } }]);
  });

  it('mesmo valor não grava nem audita', async () => {
    const { deps, store, audit } = setup();
    await new SetWarmerExtraNumbersUseCase(deps).execute(platformActor(), 't1', 0);
    expect(store.set).not.toHaveBeenCalled();
    expect(audit.entries).toEqual([]);
  });

  it('sem o produto o limite é 0, com os extras à vista', async () => {
    const { deps } = setup({ hasProduct: false });
    expect(await new GetWarmerExtraNumbersUseCase(deps).execute(platformActor(), 't1')).toMatchObject({ productActive: false, planSlug: 'WARMER_PRO', planNumbers: 5, slots: { limit: 0 } });
  });

  it.each([-1, 1.5, 501])('%s é recusado', async (value) => {
    await expect(new SetWarmerExtraNumbersUseCase(setup().deps).execute(platformActor(), 't1', value))
      .rejects.toMatchObject({ statusCode: 400, meta: { field: 'extraNumbers' } });
  });

  it('conta inexistente = 404 e sem super admin = 403', async () => {
    await expect(new SetWarmerExtraNumbersUseCase(setup({ exists: false }).deps).execute(platformActor(), 'x', 1)).rejects.toMatchObject({ statusCode: 404 });
    await expect(new SetWarmerExtraNumbersUseCase(setup().deps).execute(platformActor(false), 't1', 1)).rejects.toMatchObject({ statusCode: 403 });
  });
});
