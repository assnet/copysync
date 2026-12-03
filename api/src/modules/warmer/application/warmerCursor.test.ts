import { describe, expect, it } from 'vitest';
import { WARMER_PAGE_SIZE, readWarmerCursor, toWarmerPage, warmerCursorScope } from './warmerCursor';

const rows = Array.from({ length: WARMER_PAGE_SIZE + 1 }, (_, i) => ({ at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)), id: `r${i}` }));
const scope = warmerCursorScope('numbers', { status: 'ACTIVE' });

describe('cursor das listas do super admin', () => {
  it('a página seguinte começa depois da última linha mostrada', () => {
    const page = toWarmerPage(rows, scope, (r) => r);
    expect(page.items).toHaveLength(WARMER_PAGE_SIZE);
    expect(readWarmerCursor(page.nextCursor!, scope)).toEqual(rows[WARMER_PAGE_SIZE - 1]);
  });

  it('última página não tem cursor; sem cursor começa do início', () => {
    expect(toWarmerPage(rows.slice(1), scope, (r) => r).nextCursor).toBeNull();
    expect(readWarmerCursor(undefined, scope)).toBeNull();
  });

  it('filtro ausente e indefinido são o mesmo escopo', () => {
    expect(warmerCursorScope('numbers', { search: undefined, status: 'ACTIVE' })).toBe(scope);
  });

  it('lixo, chave trocada e cursor de outro filtro ou lista = 400', () => {
    const cursor = toWarmerPage(rows, scope, (r) => r).nextCursor!;
    const forged = `${Buffer.from(JSON.stringify(['2020-01-01T00:00:00.000Z', 'x'])).toString('base64url')}~${cursor.split('~')[1]}`;
    for (const [c, s] of [
      ['', scope], ['abc', scope], ['~', scope], [forged, scope],
      [cursor, warmerCursorScope('numbers', { status: 'PAUSED' })], [cursor, warmerCursorScope('exchanges', { status: 'ACTIVE' })],
    ] as const) {
      expect(() => readWarmerCursor(c, s)).toThrowError(expect.objectContaining({ code: 'WARMER_CURSOR_INVALID', statusCode: 400 }));
    }
  });
});
