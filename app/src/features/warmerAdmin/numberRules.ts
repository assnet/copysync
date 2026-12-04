import { formatDuration } from './tabFormat';
import { warmerAdminStrings } from './strings';
import { exchangeErrorText } from './strings/exchanges';
import { warmerNumbersStrings } from './strings/numbers';
import type { WarmerAdminNumber, WarmerNumberAction, WarmerRestriction } from './types';

/** Só o que a API aceita no estado atual (o resto responde 409). */
export function numberActions(
  number: Pick<WarmerAdminNumber, 'status' | 'pauseReason' | 'breaker' | 'openRestriction'>,
): WarmerNumberAction[] {
  if (number.status === 'REMOVED') return [];
  if (number.openRestriction || number.pauseReason === 'RESTRICTION') return ['RESUME_AFTER_RESTRICTION', 'REMOVE'];
  const actions: WarmerNumberAction[] = number.status === 'PAUSED' ? ['RESUME'] : [];
  // Pausar um já pausado troca o motivo para o suporte: o cliente deixa de conseguir retomar.
  if (number.pauseReason !== 'ADMIN') actions.push('PAUSE');
  if (number.breaker.state !== 'CLOSED') actions.push('REARM');
  return [...actions, 'REMOVE'];
}

const count = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Evidência do detector em frase. Formato desconhecido cai na explicação geral do sinal. */
export function evidenceText({ signal, evidence }: Pick<WarmerRestriction, 'signal' | 'evidence'>): string {
  const e = warmerNumbersStrings.evidence;
  const fallback = warmerAdminStrings.signals[signal]?.help ?? warmerAdminStrings.breakerReasonOther;
  switch (signal) {
    case 'SESSION_FORBIDDEN':
      return e.SESSION_FORBIDDEN;
    case 'UNDELIVERED_OUTBOUND':
    case 'UNREACHABLE_INBOUND': {
      const [undelivered, peers, minutes] = [count(evidence.undelivered), count(evidence.peers), count(evidence.windowMinutes)];
      if (undelivered === null || peers === null || minutes === null) return fallback;
      return e[signal === 'UNDELIVERED_OUTBOUND' ? 'outbound' : 'inbound'](undelivered, peers, formatDuration(minutes * 60));
    }
    case 'RATE_LIMIT_REPEATED': {
      const limits = count(evidence.rateLimits);
      return limits === null ? fallback : e.rateLimits(limits);
    }
    case 'SEND_REJECTED': {
      const rejections = count(evidence.rejections);
      if (rejections === null) return fallback;
      const codes = Array.isArray(evidence.errorCodes) ? evidence.errorCodes.filter((c) => typeof c === 'string') : [];
      return [e.rejections(rejections), ...new Set(codes.map(exchangeErrorText))].join(' ');
    }
    default:
      return fallback;
  }
}
