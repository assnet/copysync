import { describe, expect, it } from 'vitest';
import { readWarmerSlotLimit } from './warmerLimits';

describe('vagas do aquecedor', () => {
  it('chave ausente ou null vale zero (nunca ilimitado)', () => {
    expect(readWarmerSlotLimit({})).toBe(0);
    expect(readWarmerSlotLimit({ warmer_numbers: null })).toBe(0);
    expect(readWarmerSlotLimit({ warmer_numbers: null, warmer_extra_numbers: 1 })).toBe(1);
  });

  it('soma os números do plano com os extras', () => {
    expect(readWarmerSlotLimit({ warmer_numbers: 5, warmer_extra_numbers: 2 })).toBe(7);
    expect(readWarmerSlotLimit({ warmer_extra_numbers: 2 })).toBe(2);
  });

  it('extra negativo ou inválido vale zero e não tira vaga do plano', () => {
    for (const extra of [-3, 'x', null, Number.NaN]) {
      expect(readWarmerSlotLimit({ warmer_numbers: 5, warmer_extra_numbers: extra })).toBe(5);
    }
  });

  it('valor inválido do plano vale zero; fração é truncada', () => {
    for (const numbers of [-1, '', true, Number.POSITIVE_INFINITY]) {
      expect(readWarmerSlotLimit({ warmer_numbers: numbers })).toBe(0);
    }
    expect(readWarmerSlotLimit({ warmer_numbers: 5.9 })).toBe(5);
    expect(readWarmerSlotLimit({ warmer_numbers: '5' })).toBe(5);
  });
});
