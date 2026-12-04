import { describe, expect, it } from 'vitest';
import { WarmerStrategy } from '../enums/WarmerEnums';
import { pickPartner, ringOrder, type PairingHistory, type PairingNumber, type PickPartnerInput } from './pairingStrategies';
import { seededRng } from './rampPolicy';

const number = (id: string, patch: Partial<PairingNumber> = {}): PairingNumber => ({ id, tenantId: `t-${id}`, newPartnersLeft: 5, ...patch });
const pair = (partnerId: string, patch: Partial<PairingHistory> = {}): PairingHistory => ({
  partnerId,
  dialogues: 1,
  dialoguesToday: 0,
  lastDialogueAt: new Date('2026-12-01T12:00:00Z'),
  ...patch,
});
const ids = (n: number) => Array.from({ length: n }, (_, i) => `n${String(i).padStart(2, '0')}`);

function pick(patch: Partial<PickPartnerInput>): string | null {
  return pickPartner({
    strategy: WarmerStrategy.COVERAGE,
    selfId: 'a',
    eligible: [number('a'), number('b'), number('c')],
    history: [],
    limits: { allowSameTenantPairs: true, maxDialoguesPerPairPerDay: 2 },
    ring: { memberIds: ['a', 'b', 'c'], round: 0 },
    rng: seededRng('teste'),
    ...patch,
  });
}

describe('RING', () => {
  it.each([2, 3, 5, 6, 9, 10])('com %i números cobre todos os pares, nos dois sentidos, em N−1 rodadas', (n) => {
    const members = ids(n);
    const seen = new Set<string>();
    for (let round = 0; round < n - 1; round += 1) {
      const targets = members.map((selfId) =>
        pick({ strategy: WarmerStrategy.RING, selfId, eligible: members.map((id) => number(id)), ring: { memberIds: members, round } }),
      );
      expect(new Set(targets).size).toBe(n); // cada um recebe de exatamente um
      targets.forEach((target, i) => seen.add(`${members[i]}>${target}`));
    }
    expect(seen.size).toBe(n * (n - 1));
  });

  it('a primeira rodada forma A→B→C→A', () => {
    const next = (selfId: string) => ringOrder(selfId, { memberIds: ['c', 'a', 'b'], round: 0 })[0];
    expect(['a', 'b', 'c'].map(next)).toEqual(['b', 'c', 'a']);
  });

  it('depois que entra ou sai número, as N−1 conversas seguintes cobrem todos de novo', () => {
    for (const members of [ids(7), ids(4)]) {
      const rounds = Array.from({ length: members.length - 1 }, (_, i) => 3 + i);
      const targets = rounds.map((round) => ringOrder('n01', { memberIds: members, round })[0]);
      expect(new Set(targets)).toEqual(new Set(members.filter((id) => id !== 'n01')));
    }
  });

  it('alvo indisponível passa para o próximo do anel', () => {
    expect(pick({ strategy: WarmerStrategy.RING, eligible: [number('a'), number('c')] })).toBe('c');
  });

  it('sem a posição no anel é erro de programação', () => {
    expect(() => pick({ strategy: WarmerStrategy.RING, ring: null })).toThrow();
  });
});

describe('COVERAGE', () => {
  it('escolhe o par nunca feito antes de qualquer outro', () => {
    expect(pick({ history: [pair('b')] })).toBe('c');
  });

  it('sem par novo, escolhe o que está há mais tempo sem conversar', () => {
    const history = [pair('b', { lastDialogueAt: new Date('2026-12-02') }), pair('c', { lastDialogueAt: new Date('2026-11-20') })];
    expect(pick({ history })).toBe('c');
  });
});

describe('AFFINITY', () => {
  const eligible = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'x'].map((id) => number(id));
  const history = ['b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => pair(id, { dialogues: 60 - i * 10 }));
  const draw = (patch: Partial<PickPartnerInput> = {}) => {
    const rng = seededRng('afinidade');
    const counts: Record<string, number> = {};
    for (let i = 0; i < 2000; i += 1) {
      const partner = pick({ strategy: WarmerStrategy.AFFINITY, eligible, history, rng, ...patch })!;
      counts[partner] = (counts[partner] ?? 0) + 1;
    }
    return counts;
  };

  it('mantém poucos contatos frequentes e abre contato novo aos poucos', () => {
    const counts = draw();
    expect(counts.b).toBeGreaterThan(counts.f!);
    expect(counts.g).toBeUndefined(); // fora do círculo dos cinco mais frequentes
    expect(counts.x! / 2000).toBeCloseTo(0.2, 1);
  });

  it('sem cota de contato novo fica só nos conhecidos', () => {
    expect(draw({ eligible: eligible.map((n) => ({ ...n, newPartnersLeft: 0 })) }).x).toBeUndefined();
  });

  it('sem conhecido nenhum começa por um contato novo', () => {
    expect(pick({ strategy: WarmerStrategy.AFFINITY })).toMatch(/^[bc]$/);
  });
});

describe.each(Object.values(WarmerStrategy))('limites em %s', (strategy) => {
  it('menos de dois elegíveis, ou quem inicia fora deles, devolve null', () => {
    expect(pick({ strategy, eligible: [] })).toBeNull();
    expect(pick({ strategy, eligible: [number('a')] })).toBeNull();
    expect(pick({ strategy, eligible: [number('b'), number('c')] })).toBeNull();
  });

  it('par da mesma conta só com a opção ligada', () => {
    const eligible = [number('a', { tenantId: 't' }), number('b', { tenantId: 't' })];
    expect(pick({ strategy, eligible })).toBe('b');
    expect(pick({ strategy, eligible, limits: { allowSameTenantPairs: false, maxDialoguesPerPairPerDay: 2 } })).toBeNull();
  });

  it('respeita o teto de conversas do par no dia', () => {
    const eligible = [number('a'), number('b')];
    expect(pick({ strategy, eligible, history: [pair('b', { dialoguesToday: 1 })] })).toBe('b');
    expect(pick({ strategy, eligible, history: [pair('b', { dialoguesToday: 2 })] })).toBeNull();
  });

  it('contato novo exige cota dos dois lados; conhecido não gasta cota', () => {
    const spent = { newPartnersLeft: 0 };
    expect(pick({ strategy, eligible: [number('a', spent), number('b')] })).toBeNull();
    expect(pick({ strategy, eligible: [number('a'), number('b', spent)] })).toBeNull();
    expect(pick({ strategy, eligible: [number('a', spent), number('b', spent)], history: [pair('b')] })).toBe('b');
  });
});
