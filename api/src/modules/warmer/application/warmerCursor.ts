import { createHash } from 'node:crypto';
import { WarmerCursorInvalidError } from '../../../shared/errors/internal/WarmerErrors';
import { createCursor, readCursor } from '../../../shared/http/pagination/OpaqueCursor';

/** Tamanho de página das listas do super admin: decisão do servidor. */
export const WARMER_PAGE_SIZE = 50;

/**
 * Cursor keyset assinado (data + id), molde da base do Saver: `base64url(chave)~cursor assinado`. O escopo leva a lista
 * e o hash dos filtros; cursor de outro filtro, adulterado ou vencido = 400.
 */
interface CursorKey {
  at: Date;
  id: string;
}

const SEPARATOR = '~';
const digest = (raw: string) => createHash('sha256').update(raw).digest('base64url');

export function warmerCursorScope(list: string, filter: object): string {
  const entries = Object.entries(filter).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
  return `warmer-${list}|${digest(JSON.stringify(entries))}`;
}

function encode(scope: string, key: CursorKey): string {
  const raw = JSON.stringify([key.at.toISOString(), key.id]);
  return `${Buffer.from(raw).toString('base64url')}${SEPARATOR}${createCursor(`${scope}|${digest(raw)}`, 0)}`;
}

/** Sem cursor = primeira página. */
export function readWarmerCursor(cursor: string | undefined, scope: string): CursorKey | null {
  if (cursor === undefined) return null;
  const at = cursor.indexOf(SEPARATOR);
  const raw = Buffer.from(cursor.slice(0, Math.max(0, at)), 'base64url').toString();
  // Assinatura conferida antes do parse: daqui em diante a chave é a que o servidor emitiu.
  if (at <= 0 || readCursor(cursor.slice(at + 1), `${scope}|${digest(raw)}`) !== 0) throw new WarmerCursorInvalidError();
  const [date, id] = JSON.parse(raw) as [string, string];
  return { at: new Date(date), id };
}

/** `rows` lidas com `WARMER_PAGE_SIZE + 1`: a sobra só diz que há mais. */
export function toWarmerPage<T>(rows: readonly T[], scope: string, keyOf: (row: T) => CursorKey): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, WARMER_PAGE_SIZE);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > WARMER_PAGE_SIZE && last ? encode(scope, keyOf(last)) : null };
}
