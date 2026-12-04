import { asApiError } from './errors';
import { isServiceUnavailable } from '@/services/apiClient';
import { warmerContentStrings as s } from './strings/content';
import { warmerSharedStrings } from './strings/shared';
import { formatCount } from './tabFormat';
import type { WarmerMediaKind, WarmerScript, WarmerScriptTextIssue } from './types';

// ── Roteiros ──────────────────────────────────────────────────────────────────

export const MAX_TITLE = 80;
export const MIN_TURNS = 2;
export const MAX_TURNS = 20;
export const MAX_VERSIONS = 10;

/** A tela edita conversas inteiras: `versions[k][i]` = fala `i` da versão `k` (na API é `turns[i][k]`). */
export interface ScriptDraft {
  id: string | null;
  title: string;
  versions: string[][];
  enabled: boolean;
}

/** Turno com menos variantes repete as suas em ciclo, como a API faz ao sortear. */
export function toVersions(turns: string[][]): string[][] {
  const count = Math.max(1, ...turns.map((variants) => variants.length));
  return Array.from({ length: count }, (_, k) => turns.map((variants) => variants[k % variants.length] ?? ''));
}

export const toTurns = (versions: string[][]): string[][] => versions[0]!.map((_, i) => versions.map((version) => version[i]!));

const BLANK_TURNS = 4;

export const newScriptDraft = (): ScriptDraft => ({ id: null, title: '', versions: [Array<string>(BLANK_TURNS).fill('')], enabled: true });
export const scriptDraftOf = ({ id, title, turns, enabled }: WarmerScript): ScriptDraft => ({ id, title, versions: toVersions(turns), enabled });

export const setTurn = (versions: string[][], k: number, i: number, text: string): string[][] =>
  versions.map((version, kk) => (kk === k ? version.map((old, ii) => (ii === i ? text : old)) : version));
export const addTurn = (versions: string[][]): string[][] => versions.map((version) => [...version, '']);
export const removeTurn = (versions: string[][], i: number): string[][] => versions.map((version) => version.filter((_, ii) => ii !== i));
export const addVersion = (versions: string[][]): string[][] => [...versions, versions[0]!.map(() => '')];

/** `title`, `turns` ou `turns.<fala>.<versão>` (o caminho da API). */
export type ScriptErrors = Record<string, string>;

/** Só o que dá para saber sem a API; link, telefone, e-mail e tamanho quem recusa é ela. */
export function validateScript({ title, versions }: ScriptDraft): ScriptErrors {
  const errors: ScriptErrors = {};
  const clean = title.trim();
  if (!clean || clean.length > MAX_TITLE) errors.title = s.editor.errors.title;
  versions.forEach((version, k) => version.forEach((text, i) => {
    if (!text.trim()) errors[`turns.${i}.${k}`] = s.textIssues.EMPTY(null);
  }));
  return errors;
}

/** Versão da 1ª fala com erro, para abrir a aba certa. */
export function versionWithError(errors: ScriptErrors): number | null {
  const path = Object.keys(errors).find((field) => /^turns\.\d+\.\d+$/.test(field));
  return path ? Number(path.split('.')[2]) : null;
}

export function scriptSaveError(err: unknown): { fields: ScriptErrors; message: string } {
  const e = s.editor.errors;
  if (isServiceUnavailable(err)) return { fields: {}, message: warmerSharedStrings.errors.unavailable };
  const { status, field, meta } = asApiError(err);
  if (status === 404) return { fields: {}, message: e.notFound };
  if (status !== 400 || typeof field !== 'string') return { fields: {}, message: e.failed };
  if (field === 'title') return { fields: { title: e.title }, message: e.title };
  const issue = s.textIssues[meta?.reason as WarmerScriptTextIssue] as ((max: number | null) => string) | undefined;
  if (!issue) return { fields: {}, message: e.turns };
  return { fields: { [field]: issue(typeof meta?.maxChars === 'number' ? meta.maxChars : null) }, message: e.fields };
}

// ── Mídia ─────────────────────────────────────────────────────────────────────

const ACCEPTED: Record<WarmerMediaKind, { accept: string; extension: RegExp }> = {
  IMAGE: { accept: 'image/jpeg,image/png,image/webp', extension: /\.(jpe?g|png|webp)$/i },
  VOICE: { accept: '.ogg,.opus,audio/ogg', extension: /\.(ogg|opus)$/i },
  STICKER: { accept: 'image/webp', extension: /\.webp$/i },
};

export const acceptOf = (kind: WarmerMediaKind): string => ACCEPTED[kind].accept;

export function formatBytes(bytes: number): string {
  const kb = bytes / 1024;
  return kb < 1024 ? `${formatCount(Math.max(1, Math.round(kb)))} KB` : `${formatCount(Math.round((kb / 1024) * 10) / 10)} MB`;
}

/** Evita subir o que a API recusaria; o conteúdo quem confere é ela. `maxBytes` nulo = limite ainda não lido. */
export function checkMediaFile(file: Pick<File, 'name' | 'size'>, kind: WarmerMediaKind, maxBytes: number | null): string | null {
  if (!ACCEPTED[kind].extension.test(file.name)) return s.media.kinds[kind].wrongType;
  if (file.size === 0) return s.media.errors.empty;
  return maxBytes !== null && file.size > maxBytes ? s.media.errors.tooLarge(formatBytes(maxBytes)) : null;
}

export function mediaUploadError(err: unknown, kind: WarmerMediaKind, maxBytes: number | null): string {
  const e = s.media.errors;
  switch (asApiError(err).code) {
    case 'MEDIA_TOO_LARGE':
      return e.tooLarge(maxBytes === null ? null : formatBytes(maxBytes));
    case 'UNSUPPORTED_MEDIA_TYPE':
    case 'MEDIA_PROCESSING_FAILED':
      return s.media.kinds[kind].wrongType;
    case 'UPLOAD_NOT_FOUND':
    case 'UPLOAD_INCOMPLETE':
      return e.uploadLost;
    case 'UPLOAD_IN_PROGRESS':
      return e.inProgress;
    case 'INSUFFICIENT_STORAGE':
      return e.storageFull;
  }
  return isServiceUnavailable(err) ? warmerSharedStrings.errors.unavailable : e.failed;
}
