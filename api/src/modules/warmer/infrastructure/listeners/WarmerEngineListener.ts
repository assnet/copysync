import type { internalEventBus } from '../../../../shared/events/InternalEventBus';
import type { InternalMessagingEvent } from '../../../../shared/events/InternalMessagingEvent';
import { logger } from '../../../../shared/logger/logger';
import type { HandleWarmerSessionDownUseCase } from '../../application/use-cases/HandleWarmerSessionDownUseCase';
import type { RecordWarmerInboundUseCase } from '../../application/use-cases/RecordWarmerInboundUseCase';
import type { RecordWarmerReceiptUseCase } from '../../application/use-cases/RecordWarmerReceiptUseCase';
import type { RecordWarmerSendRejectedUseCase } from '../../application/use-cases/RecordWarmerSendRejectedUseCase';
import type { CachedWarmerPeerSuppression } from '../suppression/CachedWarmerPeerSuppression';

type Event<T extends InternalMessagingEvent['type']> = Extract<InternalMessagingEvent, { type: T }>;
type Bus = Pick<typeof internalEventBus, 'on' | 'off'>;

/** Uma mensagem de grupo gera um recibo por participante: só o primeiro de cada tipo consulta o banco. */
const RECEIPT_MEMORY = 5_000;

export interface WarmerEngineListenerDeps {
  bus: Bus;
  /** O mesmo conjunto em cache que o chat consulta: evento alheio ao aquecedor não gera consulta. */
  peers: Pick<CachedWarmerPeerSuppression, 'shouldSkip' | 'sessionKind'>;
  inbound: Pick<RecordWarmerInboundUseCase, 'execute'>;
  receipt: Pick<RecordWarmerReceiptUseCase, 'execute'>;
  rejected: Pick<RecordWarmerSendRejectedUseCase, 'execute'>;
  sessionDown: Pick<HandleWarmerSessionDownUseCase, 'execute'>;
  enrollDedicated: { execute(input: { tenantId: string }): Promise<unknown> };
  now?: () => Date;
}

/** Eventos da engine deste processo → motor. Nada lançado aqui volta para o barramento. */
export class WarmerEngineListener {
  private readonly seenReceipts = new Set<string>();
  private readonly now: () => Date;
  private off: (() => void)[] = [];

  constructor(private readonly deps: WarmerEngineListenerDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  start(): void {
    if (this.off.length > 0) return;
    this.on<Event<'MESSAGE_RECEIVED'>>('MESSAGE_RECEIVED', (e) => this.received(e));
    this.on<Event<'MESSAGE_DELIVERED'>>('MESSAGE_DELIVERED', (e) => this.receipt(e, 'DELIVERED'));
    this.on<Event<'MESSAGE_READ'>>('MESSAGE_READ', (e) => this.receipt(e, 'READ'));
    this.on<Event<'MESSAGE_FAILED'>>('MESSAGE_FAILED', (e) => this.failed(e));
    this.on<Event<'SESSION_DISCONNECTED'>>('SESSION_DISCONNECTED', (e) => this.down(e));
    this.on<Event<'SESSION_LOGGED_OUT'>>('SESSION_LOGGED_OUT', (e) => this.down(e));
    this.on<Event<'SESSION_CONNECTED'>>('SESSION_CONNECTED', (e) => this.connected(e));
  }

  stop(): void {
    for (const off of this.off) off();
    this.off = [];
  }

  private on<E extends InternalMessagingEvent & { sessionId: string }>(type: E['type'], handle: (event: E) => Promise<unknown>): void {
    const listener = (event: E) => {
      handle(event).catch((err: unknown) => logger.error({ err, event: type, sessionId: event.sessionId }, 'warmer: evento não tratado'));
    };
    this.deps.bus.on<E>(type, listener);
    this.off.push(() => this.deps.bus.off<E>(type, listener));
  }

  private async received(event: Event<'MESSAGE_RECEIVED'>): Promise<void> {
    if (event.isGroup || event.fromMe) return;
    const now = this.now();
    if (!(await this.deps.peers.shouldSkip({ sessionId: event.sessionId, peerPhone: event.from }))) return;
    await this.deps.inbound.execute({
      sessionId: event.sessionId,
      from: event.from,
      body: event.body,
      externalMessageId: event.externalMessageId ?? null,
      now,
    });
  }

  private async receipt({ sessionId, messageId }: Event<'MESSAGE_DELIVERED' | 'MESSAGE_READ'>, kind: 'DELIVERED' | 'READ'): Promise<void> {
    const now = this.now();
    if (!(await this.deps.peers.sessionKind(sessionId))) return;
    const key = `${sessionId}:${messageId}:${kind}`;
    if (this.seenReceipts.has(key)) return;
    this.seenReceipts.add(key);
    if (this.seenReceipts.size > RECEIPT_MEMORY) this.seenReceipts.delete(this.seenReceipts.values().next().value!);
    await this.deps.receipt.execute({ sessionId, messageId, kind, now });
  }

  private async failed({ sessionId, messageId, reason, errorCode }: Event<'MESSAGE_FAILED'>): Promise<void> {
    const now = this.now();
    if (!(await this.deps.peers.sessionKind(sessionId))) return;
    await this.deps.rejected.execute({ sessionId, messageId, reason, errorCode, now });
  }

  /** Sem filtro de propósito: queda é rara e o use case precisa ler o status da sessão antes de ele ser regravado. */
  private down(event: Event<'SESSION_DISCONNECTED' | 'SESSION_LOGGED_OUT'>): Promise<void> {
    return this.deps.sessionDown.execute({
      event: event.type,
      sessionId: event.sessionId,
      tenantId: event.tenantId,
      ...(event.type === 'SESSION_DISCONNECTED' && { reason: event.reason, wasConnected: event.wasConnected }),
      now: this.now(),
    });
  }

  /** Sessão criada há pouco em outro processo pode faltar no cache: a manutenção habilita no próximo ciclo. */
  private async connected({ sessionId, tenantId }: Event<'SESSION_CONNECTED'>): Promise<void> {
    if ((await this.deps.peers.sessionKind(sessionId)) === 'DEDICATED') await this.deps.enrollDedicated.execute({ tenantId });
  }
}
