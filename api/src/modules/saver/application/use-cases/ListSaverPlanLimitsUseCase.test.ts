import { describe, expect, it, vi } from 'vitest';
import { ListSaverPlanLimitsUseCase, saverPlanLimitsOf } from './ListSaverPlanLimitsUseCase';

const reader = (presets: Record<string, Record<string, unknown>>) => ({ planPresets: vi.fn(async () => presets) });

describe('limites dos planos do Saver para a vitrine', () => {
  it('devolve LITE, PRO e MAX pelo preset gravado, com ilimitado como null e os números de WhatsApp', async () => {
    const r = reader({
      SAVER_MAX: { saver_groups: null, saver_contacts: null, saver_group_scans_per_day: 500, saver_auto_refresh_enabled: true, whatsapp_sessions: 2 },
      SAVER_LITE: { saver_groups: 12, saver_contacts: 9_000, saver_group_scans_per_day: 20, saver_auto_refresh_enabled: false, whatsapp_sessions: 1 },
      SAVER_PRO: { saver_groups: 70, saver_contacts: null, saver_group_scans_per_day: 120, saver_auto_refresh_enabled: true, whatsapp_sessions: 1 },
    });
    expect(await new ListSaverPlanLimitsUseCase(r).execute()).toEqual([
      { planSlug: 'SAVER_LITE', groups: 12, contacts: 9_000, groupScansPerDay: 20, autoRefreshEnabled: false, whatsappSessions: 1 },
      { planSlug: 'SAVER_PRO', groups: 70, contacts: null, groupScansPerDay: 120, autoRefreshEnabled: true, whatsappSessions: 1 },
      { planSlug: 'SAVER_MAX', groups: null, contacts: null, groupScansPerDay: 500, autoRefreshEnabled: true, whatsappSessions: 2 },
    ]);
    expect(r.planPresets).toHaveBeenCalledWith(['SAVER_LITE', 'SAVER_PRO', 'SAVER_MAX'], ['whatsapp_sessions']);
  });

  it('chave ausente = 0 e desligado, como a conta receberia; plano sem preset nenhum também', async () => {
    const out = await new ListSaverPlanLimitsUseCase(reader({ SAVER_LITE: { saver_groups: 5 } })).execute();
    expect(out[0]).toEqual({ planSlug: 'SAVER_LITE', groups: 5, contacts: 0, groupScansPerDay: 0, autoRefreshEnabled: false, whatsappSessions: null });
    expect(out[1]).toEqual({ planSlug: 'SAVER_PRO', groups: 0, contacts: 0, groupScansPerDay: 0, autoRefreshEnabled: false, whatsappSessions: null });
  });

  it('valor inválido no preset nunca vira ilimitado: limite 0 e números de WhatsApp sem valor', async () => {
    const out = await new ListSaverPlanLimitsUseCase(reader({
      SAVER_PRO: { saver_groups: 'muitos', saver_contacts: -3, saver_group_scans_per_day: 10.9, saver_auto_refresh_enabled: 'true', whatsapp_sessions: null },
    })).execute();
    expect(out[1]).toEqual({ planSlug: 'SAVER_PRO', groups: 0, contacts: 0, groupScansPerDay: 10, autoRefreshEnabled: false, whatsappSessions: null });
  });

  it('só devolve os limites: nenhum preço, nenhum dado de conta, nenhuma chave de outro produto', async () => {
    const out = await new ListSaverPlanLimitsUseCase(reader({ SAVER_LITE: { saver_groups: 1, price: 29.9, tenantId: 't1', warmer_numbers: 5 } })).execute();
    for (const plan of out) expect(Object.keys(plan).sort()).toEqual(['autoRefreshEnabled', 'contacts', 'groupScansPerDay', 'groups', 'planSlug', 'whatsappSessions']);
  });

  it('a leitura do painel do super admin usa a mesma regra', () => {
    expect(saverPlanLimitsOf({ SAVER_MAX: { saver_groups: null } }).map((p) => [p.planSlug, p.groups])).toEqual([
      ['SAVER_LITE', 0], ['SAVER_PRO', 0], ['SAVER_MAX', null],
    ]);
  });
});
