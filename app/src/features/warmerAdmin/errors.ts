import { isServiceUnavailable } from '@/services/apiClient';
import { warmerSharedStrings } from './strings/shared';

const s = warmerSharedStrings.errors;

export interface WarmerApiError {
  status?: number;
  code?: string;
  field?: unknown;
  meta?: Record<string, unknown>;
}

export const asApiError = (err: unknown): WarmerApiError => (typeof err === 'object' && err !== null ? err : {}) as WarmerApiError;

export const isCursorInvalid = (err: unknown): boolean => asApiError(err).code === 'WARMER_CURSOR_INVALID';
export const isNotFound = (err: unknown): boolean => asApiError(err).status === 404;

/** Mensagem pronta para a tela; a mensagem crua da API é em inglês e nunca aparece. */
export function warmerErrorMessage(err: unknown): string {
  if (isServiceUnavailable(err)) return s.unavailable;
  const { code, meta, status } = asApiError(err);
  switch (code) {
    case 'WARMER_NUMBER_NOT_FOUND':
      return s.numberNotFound;
    case 'PLAN_LIMIT_REACHED':
      return s.planLimit(typeof meta?.limit === 'number' ? meta.limit : null);
    case 'WARMER_ACTION_NOT_ALLOWED':
      return s.action[String(meta?.reason)] ?? s.actionOther;
  }
  return status === 404 ? s.notFound : s.generic;
}
