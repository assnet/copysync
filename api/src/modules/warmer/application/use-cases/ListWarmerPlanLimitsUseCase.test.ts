import { describe, expect, it, vi } from 'vitest';
import { ListWarmerPlanLimitsUseCase } from './ListWarmerPlanLimitsUseCase';

const reader = (presets: Record<string, Record<string, unknown>>) => ({ snapshots: vi.fn(async () => presets) });

describe('limites dos planos do Aquecedor para a vitrine', () => {
  it('devolve LITE, PRO e MAX pelo preset gravado, lendo só a chave dos números do plano', async () => {
    const r = reader({ WARMER_MAX: { warmer_numbers: 40 }, WARMER_LITE: { warmer_numbers: 2 }, WARMER_PRO: { warmer_numbers: 8 } });
    expect(await new ListWarmerPlanLimitsUseCase(r).execute()).toEqual([
      { planSlug: 'WARMER_LITE', numbers: 2 }, { planSlug: 'WARMER_PRO', numbers: 8 }, { planSlug: 'WARMER_MAX', numbers: 40 },
    ]);
    expect(r.snapshots).toHaveBeenCalledWith(['WARMER_LITE', 'WARMER_PRO', 'WARMER_MAX'], ['warmer_numbers']);
  });

  it('preset ausente, nulo ou inválido = 0: o Aquecedor nunca é ilimitado', async () => {
    const out = await new ListWarmerPlanLimitsUseCase(reader({ WARMER_PRO: { warmer_numbers: null }, WARMER_MAX: { warmer_numbers: 'x' } })).execute();
    expect(out.map((p) => p.numbers)).toEqual([0, 0, 0]);
  });

  it('número extra é da conta e não entra no limite do plano', async () => {
    const out = await new ListWarmerPlanLimitsUseCase(reader({ WARMER_LITE: { warmer_numbers: 1, warmer_extra_numbers: 9 } })).execute();
    expect(out[0]).toEqual({ planSlug: 'WARMER_LITE', numbers: 1 });
  });
});
