import { isServiceUnavailable } from '@/services/apiClient';
import type { CursorListErrors } from '@/features/warmerAdmin/hooks/useCursorList';
import { saverAreaStrings } from './strings/area';

const s = saverAreaStrings.errors;

export interface SaverAdminApiError {
  status?: number;
  code?: string;
  field?: unknown;
}

export const asSaverApiError = (err: unknown): SaverAdminApiError => (typeof err === 'object' && err !== null ? err : {}) as SaverAdminApiError;

/** Mensagem pronta para a tela; a mensagem crua da API é em inglês e nunca aparece. */
export function saverAdminErrorMessage(err: unknown): string {
  const { code, status } = asSaverApiError(err);
  if (code === 'SAVER_OVERVIEW_UNAVAILABLE') return s.slow;
  if (isServiceUnavailable(err)) return s.unavailable;
  if (status === 404) return s.notFound;
  if (status === 400) return s.invalid;
  return s.generic;
}

export const SAVER_CURSOR_ERRORS: CursorListErrors = {
  message: saverAdminErrorMessage,
  isCursorInvalid: (err) => asSaverApiError(err).code === 'SAVER_CURSOR_INVALID',
};
