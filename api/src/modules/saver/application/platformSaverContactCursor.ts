import { createHash } from 'crypto';
import { createCursor, readCursor } from '../../../shared/http/pagination/OpaqueCursor';
import type {
  PlatformSaverContactFilter,
  PlatformSaverContactKey,
  PlatformSaverTenantKey,
} from '../domain/contracts/IPlatformSaverContactRepository';

/**
 * Cursor keyset assinado da base da plataforma (molde `metrics/.../infraCostTenantCursor.ts`, sem mudar o
 * `OpaqueCursor`): `base64url(chave)~cursor assinado`, com o hash da chave no escopo. O escopo também leva
 * o hash dos filtros: cursor de outro filtro, adulterado ou vencido = `null` (a rota responde 400).
 */
const SEPARATOR = '~';
const digest = (key: string) => createHash('sha256').update(key).digest('base64url');

export function platformSaverContactScope(filter: PlatformSaverContactFilter): string {
  const raw = JSON.stringify([
    filter.search?.trim() || null,
    filter.tenantId,
    filter.from?.toISOString() ?? null,
    filter.to?.toISOString() ?? null,
    filter.ddi,
    filter.ddd,
  ]);
  return `saver-platform-contacts|${digest(raw)}`;
}

export function createPlatformSaverContactCursor(scope: string, key: PlatformSaverContactKey): string {
  const raw = JSON.stringify({ s: key.lastSeenAt.toISOString(), i: key.id });
  return `${Buffer.from(raw).toString('base64url')}${SEPARATOR}${createCursor(`${scope}|${digest(raw)}`, 0)}`;
}

export function readPlatformSaverContactCursor(cursor: string, scope: string): PlatformSaverContactKey | null {
  const at = cursor.indexOf(SEPARATOR);
  if (at <= 0) return null;
  const raw = Buffer.from(cursor.slice(0, at), 'base64url').toString();
  if (readCursor(cursor.slice(at + 1), `${scope}|${digest(raw)}`) !== 0) return null;
  try {
    const parsed = JSON.parse(raw) as { s?: unknown; i?: unknown };
    if (typeof parsed.s !== 'string' || typeof parsed.i !== 'string' || !parsed.i) return null;
    const lastSeenAt = new Date(parsed.s);
    return Number.isNaN(lastSeenAt.getTime()) ? null : { lastSeenAt, id: parsed.i };
  } catch {
    return null;
  }
}

/** Cursor das contas do seletor (`name`, `id`): mesmo formato, escopo próprio e sem filtro. */
const TENANT_SCOPE = 'saver-platform-tenants';

export function createPlatformSaverTenantCursor(key: PlatformSaverTenantKey): string {
  const raw = JSON.stringify({ n: key.name, i: key.id });
  return `${Buffer.from(raw).toString('base64url')}${SEPARATOR}${createCursor(`${TENANT_SCOPE}|${digest(raw)}`, 0)}`;
}

export function readPlatformSaverTenantCursor(cursor: string): PlatformSaverTenantKey | null {
  const at = cursor.indexOf(SEPARATOR);
  if (at <= 0) return null;
  const raw = Buffer.from(cursor.slice(0, at), 'base64url').toString();
  if (readCursor(cursor.slice(at + 1), `${TENANT_SCOPE}|${digest(raw)}`) !== 0) return null;
  try {
    const parsed = JSON.parse(raw) as { n?: unknown; i?: unknown };
    if (typeof parsed.n !== 'string' || typeof parsed.i !== 'string' || !parsed.i) return null;
    return { name: parsed.n, id: parsed.i };
  } catch {
    return null;
  }
}

/** Cursor das contas do painel do super admin (`name`, `id`), preso aos filtros da lista. */
export function saverAdminAccountScope(filter: { planSlug: string | null; status: string | null; search: string | null }): string {
  return `saver-admin-accounts|${digest(JSON.stringify([filter.planSlug, filter.status, filter.search]))}`;
}

export function createSaverAdminAccountCursor(scope: string, key: PlatformSaverTenantKey): string {
  const raw = JSON.stringify({ n: key.name, i: key.id });
  return `${Buffer.from(raw).toString('base64url')}${SEPARATOR}${createCursor(`${scope}|${digest(raw)}`, 0)}`;
}

export function readSaverAdminAccountCursor(cursor: string, scope: string): PlatformSaverTenantKey | null {
  const at = cursor.indexOf(SEPARATOR);
  if (at <= 0) return null;
  const raw = Buffer.from(cursor.slice(0, at), 'base64url').toString();
  if (readCursor(cursor.slice(at + 1), `${scope}|${digest(raw)}`) !== 0) return null;
  try {
    const parsed = JSON.parse(raw) as { n?: unknown; i?: unknown };
    if (typeof parsed.n !== 'string' || typeof parsed.i !== 'string' || !parsed.i) return null;
    return { name: parsed.n, id: parsed.i };
  } catch {
    return null;
  }
}
