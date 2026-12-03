import type { SessionIngestionMode } from '../../../sessions/domain/enums/SessionIngestionMode';

/** Perfil de ingestão da sessão, lido a cada abertura de socket. */
export interface ISessionProfileReader {
  /** Sessão inexistente = `FULL`. Pode lançar: a engine trata falha e demora como `FULL`. */
  profileOf(sessionId: string): Promise<SessionIngestionMode>;
}
