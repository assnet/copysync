import type { SessionItem } from '@/types/api.types';

/** Sessão conectada só para aquecer o número. Sem o campo (API antiga) = sessão completa. */
export const isWarmerOnlySession = (session: Pick<SessionItem, 'ingestionMode'>): boolean =>
  session.ingestionMode === 'WARMER';

/**
 * Sessões que os produtos (Afiliados, Chat, Saver) podem oferecer. Toda tela que lista sessão para escolha usa
 * isto: a API recusa a sessão só de aquecimento mesmo com o id mandado direto.
 */
export const productSessions = (sessions: readonly SessionItem[] | null | undefined): SessionItem[] =>
  (sessions ?? []).filter((s) => !isWarmerOnlySession(s));
