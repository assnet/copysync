import { logger } from '../../../../shared/logger/logger';
import {
  SUPPRESSION_MAX_STALENESS_MS,
  buildSuppressionSnapshot,
  isWarmingConversation,
  type SuppressionSession,
  type SuppressionSnapshot,
} from '../../domain/services/suppressionPolicy';

export interface SuppressionSessionSource {
  listSessions(): Promise<SuppressionSession[]>;
}

/** Prazo da leitura: está no caminho de toda mensagem recebida. */
export const SUPPRESSION_READ_TIMEOUT_MS = 1_000;
/** Após falha, quanto esperar para reler: banco lento não é consultado a cada mensagem. */
export const SUPPRESSION_RETRY_MS = 5_000;

/**
 * Diz ao chat quais conversas são de aquecimento (cumpre `IChatIngestSuppression` pela forma: este módulo
 * não importa o chat). Conjunto inteiro em cache derivado do banco; falha ou prazo = não suprime, nem
 * com o conjunto vencido: conversa a mais no chat é melhor que mensagem real perdida.
 */
export class CachedWarmerPeerSuppression {
  private snapshot: SuppressionSnapshot | null = null;
  private validUntil = 0;
  private retryAt = 0;
  private inFlight: Promise<SuppressionSnapshot | null> | null = null;
  private generation = 0;
  private readonly now: () => number;
  private readonly readTimeoutMs: number;

  constructor(
    private readonly source: SuppressionSessionSource,
    opts: { now?: () => number; readTimeoutMs?: number } = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.readTimeoutMs = opts.readTimeoutMs ?? SUPPRESSION_READ_TIMEOUT_MS;
  }

  async shouldSkip(input: { sessionId: string; peerPhone?: string | null }): Promise<boolean> {
    const snapshot = await this.current();
    return snapshot !== null && isWarmingConversation(snapshot, input);
  }

  /** Sessão do aquecedor? null = não é (ou o conjunto não pôde ser lido). Filtro barato dos eventos do motor. */
  async sessionKind(sessionId: string): Promise<'DEDICATED' | 'ENROLLED' | null> {
    const snapshot = await this.current();
    if (!snapshot) return null;
    if (snapshot.dedicatedSessions.has(sessionId)) return 'DEDICATED';
    return snapshot.enrolledSessions.has(sessionId) ? 'ENROLLED' : null;
  }

  /** Chamar ao habilitar número ou criar sessão dedicada. Vale só neste processo. */
  invalidate(): void {
    // Leitura já em voo pode ter começado antes da gravação: o resultado dela não entra no cache.
    this.generation += 1;
    this.snapshot = null;
    this.retryAt = 0;
    this.inFlight = null;
  }

  private current(): Promise<SuppressionSnapshot | null> {
    const now = this.now();
    if (this.snapshot && now < this.validUntil) return Promise.resolve(this.snapshot);
    if (this.inFlight) return this.inFlight;
    if (now < this.retryAt) return Promise.resolve(null);
    const read = this.load(now, this.generation).finally(() => {
      if (this.inFlight === read) this.inFlight = null;
    });
    this.inFlight = read;
    return read;
  }

  private async load(startedAt: number, generation: number): Promise<SuppressionSnapshot | null> {
    try {
      const snapshot = buildSuppressionSnapshot(await this.readWithTimeout());
      if (generation === this.generation) {
        this.snapshot = snapshot;
        // Conta do início da leitura: o dado pode ser tão velho quanto ele.
        this.validUntil = startedAt + SUPPRESSION_MAX_STALENESS_MS;
      }
      return snapshot;
    } catch (err) {
      if (generation === this.generation) {
        this.snapshot = null;
        this.retryAt = this.now() + SUPPRESSION_RETRY_MS;
      }
      logger.warn({ err: (err as Error)?.message }, 'Failed to read warming numbers; chat ingestion not suppressed');
      return null;
    }
  }

  private readWithTimeout(): Promise<SuppressionSession[]> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('warming numbers read timeout')), this.readTimeoutMs);
      timer.unref?.();
    });
    return Promise.race([this.source.listSessions(), timeout]).finally(() => clearTimeout(timer));
  }
}
