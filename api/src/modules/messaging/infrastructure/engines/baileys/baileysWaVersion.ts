/**
 * Versão do WhatsApp Web anunciada no handshake do socket.
 *
 * O WhatsApp recusa (405 "Connection Failure") cliente com versão vencida: sessão conectada cai e
 * nenhuma reconecta nem gera QR. A versão embutida na lib e a de `fetchLatestBaileysVersion` (lida
 * do repositório da lib) só mudam quando a lib é atualizada, então vencem juntas. Fonte primária
 * aqui é a que o próprio WhatsApp Web publica (`sw.js`).
 *
 * Ordem: `BAILEYS_WA_VERSION` (trava manual) → cache → WhatsApp Web → repositório da lib →
 * última boa conhecida → embutida na lib.
 *
 * Cache em memória por processo: valor público e derivável, sem equivalente externo necessário.
 * Ver docs/sessoes-e-chat-diagnostico.md, seção "Versão do WhatsApp Web".
 */
import { fetchLatestBaileysVersion, fetchLatestWaWebVersion } from '@whiskeysockets/baileys';
import { env } from '../../../../../shared/config/env';
import { logger as appLogger } from '../../../../../shared/logger/logger';

export type WaVersion = [number, number, number];

/** Código do `connection.close` quando o WhatsApp recusa a versão do cliente. */
export const WA_VERSION_REJECTED_STATUS = 405;

const CACHE_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;
/** Depois de uma recusa, no máximo uma nova consulta por minuto (30 sessões caindo = 1 busca). */
const REFRESH_MIN_INTERVAL_MS = 60_000;

type Fetched = { version: WaVersion; isLatest: boolean };
export type WaVersionSources = {
  pinned: () => string | undefined;
  fromWaWeb: () => Promise<Fetched>;
  fromLibRepo: () => Promise<Fetched>;
  now: () => number;
};

const log = appLogger.child({ module: 'baileys-wa-version' });

function withDeadline<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('wa version fetch timed out')), FETCH_TIMEOUT_MS);
    work.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

const defaultSources: WaVersionSources = {
  pinned: () => env.BAILEYS_WA_VERSION,
  fromWaWeb: () => withDeadline(fetchLatestWaWebVersion({ signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) } as never)) as Promise<Fetched>,
  fromLibRepo: () => withDeadline(fetchLatestBaileysVersion()) as Promise<Fetched>,
  now: () => Date.now(),
};

/** Aceita `2.3000.1056616254` ou `2,3000,1056616254`. Inválido = sem trava. */
export function parseWaVersion(raw: string | undefined): WaVersion | null {
  if (!raw) return null;
  const parts = raw.trim().split(/[.,]/).map((p) => Number(p.trim()));
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) return null;
  return [parts[0], parts[1], parts[2]];
}

export function createWaVersionResolver(sources: WaVersionSources = defaultSources) {
  let cached: { version: WaVersion; at: number } | null = null;
  let lastGood: WaVersion | null = null;
  let inFlight: Promise<WaVersion | undefined> | null = null;
  let lastFetchAt = 0;

  async function fetchFresh(): Promise<WaVersion | undefined> {
    lastFetchAt = sources.now();
    for (const [source, read] of [['wa-web', sources.fromWaWeb], ['lib-repo', sources.fromLibRepo]] as const) {
      try {
        const res = await read();
        if (res.isLatest) {
          cached = { version: res.version, at: sources.now() };
          lastGood = res.version;
          log.info({ source, version: res.version.join('.') }, 'WhatsApp Web version resolved');
          return res.version;
        }
        // isLatest false = a lib devolveu a embutida por falha na leitura
        if (!lastGood) lastGood = res.version;
      } catch (err) {
        log.warn({ err, source }, 'WhatsApp Web version lookup failed');
      }
    }
    // Sem fonte viva: não cacheia, a próxima abertura tenta de novo (respeitando o intervalo)
    log.error({ fallback: lastGood?.join('.') ?? null }, 'WhatsApp Web version unavailable — using fallback');
    return lastGood ?? undefined;
  }

  return {
    /** `undefined` = nenhuma fonte respondeu nem há valor anterior: o socket usa a embutida na lib. */
    async resolve(): Promise<WaVersion | undefined> {
      const pinned = parseWaVersion(sources.pinned());
      if (pinned) return pinned;
      if (cached && sources.now() - cached.at < CACHE_TTL_MS) return cached.version;
      if (lastGood && sources.now() - lastFetchAt < REFRESH_MIN_INTERVAL_MS) return lastGood;
      inFlight ??= fetchFresh().finally(() => { inFlight = null; });
      return inFlight;
    },
    /** O WhatsApp recusou a versão em uso: a próxima abertura consulta de novo. */
    reportRejected(): void {
      if (!cached) return;
      log.warn({ version: cached.version.join('.') }, 'WhatsApp rejected client version — cache dropped');
      cached = null;
    },
  };
}

export const waVersionResolver = createWaVersionResolver();
