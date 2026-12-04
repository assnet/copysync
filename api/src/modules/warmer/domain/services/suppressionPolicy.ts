/**
 * Idade máxima do conjunto usado para esconder do chat as conversas de aquecimento. Não há aviso entre
 * processos: número habilitado em outro processo leva até este tempo para ser reconhecido aqui. O
 * planejador DEPENDE disso e só cria conversa bem depois (≥ 2 min) de habilitar o número; encurtar
 * aquela espera para perto deste valor faz as primeiras mensagens aparecerem no chat do cliente.
 */
export const SUPPRESSION_MAX_STALENESS_MS = 60_000;

/** Sessão dedicada ou com número habilitado (`status <> REMOVED`: pausado ainda pode receber resposta). */
export interface SuppressionSession {
  sessionId: string;
  /** `ingestionMode = WARMER`. */
  dedicated: boolean;
  /** Telefones do número habilitado; vazio = sem número (só possível em sessão dedicada). */
  phones: string[];
}

export interface SuppressionSnapshot {
  dedicatedSessions: ReadonlySet<string>;
  /** Sessão habilitada → os próprios telefones. */
  enrolledSessions: ReadonlyMap<string, ReadonlySet<string>>;
  enrolledPhones: ReadonlySet<string>;
}

/**
 * Só dígitos, sem o sufixo de aparelho (`5511…:3@…`). Não mexe no 9º dígito: os dois lados vêm do
 * identificador do próprio WhatsApp, então são iguais como estão.
 */
function phoneKey(raw: string): string {
  return raw.split(/[:@]/)[0].replace(/\D/g, '');
}

export function buildSuppressionSnapshot(sessions: SuppressionSession[]): SuppressionSnapshot {
  const dedicatedSessions = new Set<string>();
  const enrolledSessions = new Map<string, ReadonlySet<string>>();
  const enrolledPhones = new Set<string>();
  for (const s of sessions) {
    if (s.dedicated) dedicatedSessions.add(s.sessionId);
    const phones = s.phones.map(phoneKey).filter(Boolean);
    if (phones.length === 0) continue;
    enrolledSessions.set(s.sessionId, new Set(phones));
    for (const phone of phones) enrolledPhones.add(phone);
  }
  return { dedicatedSessions, enrolledSessions, enrolledPhones };
}

/**
 * Sessão dedicada ignora tudo. Sessão comum ignora só a conversa 1:1 com outro número habilitado.
 *
 * Limitação aceita: dois números habilitados que também conversam de verdade (ex.: duas sessões do
 * mesmo cliente) ficam fora do chat enquanto habilitados. Nada na mensagem distingue a automática da
 * digitada, e casar pelo id não serve: o eco pode chegar antes de o id do envio ser gravado. Conversa
 * do número consigo mesmo não é aquecimento e segue no chat.
 */
export function isWarmingConversation(
  snapshot: SuppressionSnapshot,
  input: { sessionId: string; peerPhone?: string | null },
): boolean {
  if (snapshot.dedicatedSessions.has(input.sessionId)) return true;
  if (!input.peerPhone) return false;
  const own = snapshot.enrolledSessions.get(input.sessionId);
  if (!own) return false;
  const peer = phoneKey(input.peerPhone);
  return snapshot.enrolledPhones.has(peer) && !own.has(peer);
}
