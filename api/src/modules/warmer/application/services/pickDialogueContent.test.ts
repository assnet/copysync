import { describe, expect, it } from 'vitest';
import type { WarmerMediaAsset, WarmerScript } from '../../domain/entities/WarmerEntities';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import { pickScriptTurns, withMediaTurns } from './pickDialogueContent';

const script = (id: string, turns: string[][]): WarmerScript => ({
  id, title: id, turns, enabled: true, updatedById: null, updatedAt: new Date(0),
});
const sticker = { id: 'm1', kind: WarmerMessageKind.STICKER } as WarmerMediaAsset;
/** Devolve os valores em ordem e repete o último. */
const sequence = (...values: number[]) => () => (values.length > 1 ? values.shift()! : values[0]!);

describe('pickScriptTurns', () => {
  const options = { minTurns: 2, maxTurns: 8, maxChars: 50, avoidScriptIds: [] as string[] };

  it('usa a mesma variante em todos os turnos, repetindo em turno com menos variantes', () => {
    const s = script('s', [['a0', 'a1', 'a2'], ['b0', 'b1'], ['c0', 'c1', 'c2']]);
    expect(pickScriptTurns([s], options, sequence(0, 0.99))).toEqual({ scriptId: 's', turns: ['a2', 'b0', 'c2'] });
    expect(pickScriptTurns([s], options, sequence(0, 0.4))?.turns).toEqual(['a1', 'b1', 'c1']);
  });

  const sized = (id: string, length: number) => script(id, Array.from({ length }, (_, i) => [`fala ${i}`]));

  it('prefere roteiro inteiro na faixa, depois inteiro mais curto, e só corta se nenhum couber', () => {
    const [short, fits, long] = [sized('curto', 2), sized('cabe', 4), sized('longo', 6)];
    const pick = (scripts: WarmerScript[]) => pickScriptTurns(scripts, { ...options, minTurns: 3, maxTurns: 4 }, () => 0);
    expect(pick([long, short, fits])).toMatchObject({ scriptId: 'cabe', turns: { length: 4 } });
    expect(pick([long, short])).toMatchObject({ scriptId: 'curto', turns: { length: 2 } });
    expect(pick([long])).toMatchObject({ scriptId: 'longo', turns: { length: 4 } });
  });

  it('evita os usados há pouco; se só sobrarem eles, repete em vez de cortar um novo', () => {
    const pick = (scripts: WarmerScript[], avoidScriptIds: string[]) =>
      pickScriptTurns(scripts, { ...options, maxTurns: 4, avoidScriptIds }, () => 0)?.scriptId;
    expect(pick([sized('a', 4), sized('b', 4)], ['a'])).toBe('b');
    expect(pick([sized('longo', 6), sized('a', 4)], ['a'])).toBe('a');
  });

  it('roteiro reprovado, curto demais ou com turno vazio cede a vez a outro; nenhum serve = null', () => {
    const bad = [script('link', [['veja site.com'], ['ok']]), script('curto', [['oi']]), script('vazio', [['oi'], []])];
    expect(pickScriptTurns([...bad, script('bom', [['oi'], ['olá']])], options, () => 0)?.scriptId).toBe('bom');
    expect(pickScriptTurns(bad, options, () => 0)).toBeNull();
    expect(pickScriptTurns([], options, () => 0)).toBeNull();
  });
});

describe('withMediaTurns', () => {
  const texts = ['t0', 't1', 't2', 't3', 't4'];

  it('a primeira fala é texto e não há duas mídias seguidas', () => {
    const turns = withMediaTurns(texts, [sticker], { initiator: 100, responder: 100 }, () => 0);
    expect(turns.map((t) => t.kind)).toEqual(['TEXT', 'STICKER', 'TEXT', 'STICKER', 'TEXT']);
    expect(turns[1]).toEqual({ kind: 'STICKER', body: null, mediaAssetId: 'm1' });
    expect(turns[2]).toEqual({ kind: 'TEXT', body: 't2', mediaAssetId: null });
  });

  it('respeita a porcentagem de quem fala; 0 % nunca sorteia', () => {
    const kinds = (initiator: number, responder: number) =>
      withMediaTurns(texts, [sticker], { initiator, responder }, () => 0).map((t) => t.kind);
    expect(kinds(100, 0)).toEqual(['TEXT', 'TEXT', 'STICKER', 'TEXT', 'STICKER']);
    expect(kinds(0, 0)).toEqual(['TEXT', 'TEXT', 'TEXT', 'TEXT', 'TEXT']);
  });

  it('acervo vazio: só texto', () => {
    expect(withMediaTurns(texts, [], { initiator: 100, responder: 100 }, () => 0).every((t) => t.kind === 'TEXT')).toBe(true);
  });
});
