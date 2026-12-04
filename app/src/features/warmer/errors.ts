import { warmerStrings as s } from './strings';

/** O que a tela faz com o erro: abrir o termo, levar aos planos, reler a lista… */
export type WarmerErrorKind = 'termRequired' | 'limitReached' | 'phoneInvalid' | 'listOutdated' | 'serviceUnavailable' | 'other';

export interface WarmerError {
  kind: WarmerErrorKind;
  message: string;
  /** Só em `limitReached`. */
  limit?: number;
  /** Só em `termRequired`: versão atual do termo na API. */
  termVersion?: string;
}

type ApiErr = { code?: unknown; meta?: Record<string, unknown>; serviceUnavailable?: unknown } | null;

const KIND_BY_CODE: Readonly<Record<string, WarmerErrorKind>> = {
  WARMER_TERM_REQUIRED: 'termRequired',
  PLAN_LIMIT_REACHED: 'limitReached',
  SESSION_PHONE_INVALID: 'phoneInvalid',
  WARMER_NUMBER_NOT_FOUND: 'listOutdated',
  WARMER_SESSION_NOT_ELIGIBLE: 'listOutdated',
  WARMER_ACTION_NOT_ALLOWED: 'listOutdated',
};

/** Traduz o erro rejeitado pelo `apiClient` (`code`, `meta`, `serviceUnavailable`). */
export function describeWarmerError(err: unknown): WarmerError {
  const e = (err && typeof err === 'object' ? err : null) as ApiErr;
  if (e?.serviceUnavailable === true) return { kind: 'serviceUnavailable', message: s.errors.SERVICE_UNAVAILABLE! };

  const code = typeof e?.code === 'string' ? e.code : '';
  const reason = typeof e?.meta?.reason === 'string' ? e.meta.reason : '';
  const message = s.errorReasons[reason] ?? s.errors[code] ?? s.errors.generic!;
  const error: WarmerError = { kind: KIND_BY_CODE[code] ?? 'other', message };
  if (error.kind === 'limitReached') error.limit = typeof e?.meta?.limit === 'number' ? e.meta.limit : 0;
  if (error.kind === 'termRequired' && typeof e?.meta?.noticeVersion === 'string') error.termVersion = e.meta.noticeVersion;
  return error;
}
