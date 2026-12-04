/**
 * BaileysErrorTranslator
 *
 * Maps Baileys/WA-level errors and disconnect reasons to internal AppErrors.
 * Nothing outside infrastructure/engines/baileys should ever deal with raw Baileys errors.
 */
import { DisconnectReason } from '@whiskeysockets/baileys';
import { MESSAGE_REJECTION_REASONS, type MessageRejectionReason } from '../../../../../shared/events/InternalMessagingEvent';
import { AppError } from '../../../../../shared/errors/AppError';
import {
  EngineNotReadyError,
  EngineTemporarilyUnavailableError,
  EngineRateLimitedError,
  RecoverableConnectionError,
  PairingFailedError,
  MessageSendFailedError,
} from '../../../../../shared/errors/internal/MessagingErrors';
import {
  SessionExpiredError,
  SessionNotConnectedError,
} from '../../../../../shared/errors/internal/SessionErrors';
import { GroupInviteNotAllowedError } from '../../../../../shared/errors/internal/GroupErrors';

// Duck-typed Boom shape — avoids importing @hapi/boom as a direct dependency.
type BoomLike = { output: { statusCode: number } };

function isBoomLike(err: unknown): err is BoomLike {
  return (
    typeof err === 'object' &&
    err !== null &&
    'output' in err &&
    typeof (err as BoomLike).output?.statusCode === 'number'
  );
}

export type BaileysDisconnectInfo = {
  /** Whether the adapter should attempt automatic reconnect */
  shouldReconnect: boolean;
  /**
   * Whether the persisted credentials are definitively dead and must be wiped so
   * the session can be paired again (new QR).  Only true when WhatsApp itself
   * invalidated the device — never for transport-level or concurrency failures,
   * where the credentials are still valid and wiping them would force a pointless
   * re-pairing.
   */
  shouldClearCredentials: boolean;
  /**
   * Another client with the same credentials took the session over (440). Only
   * our own API can hold these credentials, so the taker is another instance of
   * it (deploy overlap, local run against the same database). The taker owns the
   * session and its status from now on; the losing socket must not write status.
   */
  takenOverByAnotherInstance: boolean;
  /** Translated internal error */
  error: AppError;
};

/** Código do `lastDisconnect.error` (statusCode do Boom); `undefined` quando não é Boom. */
export function disconnectStatusCode(lastError: unknown): number | undefined {
  return isBoomLike(lastError) ? lastError.output.statusCode : undefined;
}

/**
 * Translate a Baileys connection-close event into an internal error and
 * a reconnect decision.
 *
 * @param sessionId  - session being closed (for error messages)
 * @param lastError  - the `lastDisconnect.error` from Baileys connection.update
 */
export function translateDisconnect(
  sessionId: string,
  lastError: unknown,
): BaileysDisconnectInfo {
  if (!isBoomLike(lastError)) {
    return {
      shouldReconnect: true,
      shouldClearCredentials: false,
      takenOverByAnotherInstance: false,
      error: new RecoverableConnectionError('non-boom disconnect'),
    };
  }

  const reason = lastError.output?.statusCode as DisconnectReason | undefined;

  switch (reason) {
    // ── Credentials revoked by WhatsApp — only a new pairing recovers the session ──
    case DisconnectReason.loggedOut:
    case DisconnectReason.forbidden:
      return {
        shouldReconnect: false,
        shouldClearCredentials: true,
        takenOverByAnotherInstance: false,
        error: new SessionExpiredError(sessionId),
      };

    case DisconnectReason.multideviceMismatch:
      return {
        shouldReconnect: false,
        shouldClearCredentials: true,
        takenOverByAnotherInstance: false,
        error: new PairingFailedError('multi-device mismatch'),
      };

    case DisconnectReason.connectionReplaced:
      // Another socket with these same credentials took the device over — only another
      // instance of this API can do that. Credentials remain valid — never wipe them —
      // and the status in the database now belongs to the instance that took over.
      return {
        shouldReconnect: false,
        shouldClearCredentials: false,
        takenOverByAnotherInstance: true,
        error: new SessionExpiredError(sessionId),
      };

    case DisconnectReason.restartRequired:
      return {
        shouldReconnect: true,
        shouldClearCredentials: false,
      takenOverByAnotherInstance: false,
        error: new RecoverableConnectionError('restart required'),
      };

    // 500 é o padrão da lib para todo `stream:error` sem código ou com motivo desconhecido
    // (`getErrorCodeFromStreamError`): falha passageira do servidor, não revogação. O aparelho
    // segue vinculado no celular; apagar as credenciais aqui matava uma sessão saudável.
    case DisconnectReason.badSession:
    case DisconnectReason.connectionLost:
    case DisconnectReason.connectionClosed:
    case DisconnectReason.timedOut:
      return {
        shouldReconnect: true,
        shouldClearCredentials: false,
      takenOverByAnotherInstance: false,
        error: new RecoverableConnectionError(`disconnect reason ${reason}`),
      };

    case DisconnectReason.unavailableService:
      return {
        shouldReconnect: true,
        shouldClearCredentials: false,
      takenOverByAnotherInstance: false,
        error: new EngineTemporarilyUnavailableError(),
      };

    default:
      return {
        shouldReconnect: true,
        shouldClearCredentials: false,
      takenOverByAnotherInstance: false,
        error: new RecoverableConnectionError(`unknown reason ${reason ?? 'n/a'}`),
      };
  }
}

/**
 * Translate a generic error raised while calling a Baileys socket method.
 */
/**
 * Limite de taxa do WhatsApp num IQ (ex.: `groupMetadata`). A lib (`assertNodeErrorFree`)
 * lança `new Boom(attrs.text, { data: +attrs.code })`: o código 429 vai em `data`, o texto
 * `rate-overlimit` na mensagem e `output.statusCode` fica 500.
 */
function isRateOverlimit(err: unknown): boolean {
  if (!isBoomLike(err)) return false;
  const data = (err as { data?: unknown }).data;
  const message = err instanceof Error ? err.message.toLowerCase() : '';
  return data === 429 || message === 'rate-overlimit';
}

/**
 * Leitura de grupo para a base de contatos (Saver): limite de taxa vira `ENGINE_RATE_LIMITED` (429) para o job
 * pausar. Fora daqui e do envio de mensagem (pareamento, reação) o limite segue `ENGINE_TEMPORARILY_UNAVAILABLE` (503).
 */
export function translateGroupReadError(err: unknown): AppError {
  return rateLimitOf(err) ?? translateEngineError(err);
}

/**
 * Envio de texto: o limite vem das consultas que a lib faz antes de mandar (aparelhos, chaves, grupo), então nada saiu.
 */
export function translateTextSendError(err: unknown): AppError {
  return rateLimitOf(err) ?? translateEngineError(err);
}

/** Envio de mídia: idem, incluindo a consulta dos servidores de upload. */
export function translateMediaSendError(err: unknown): AppError {
  return rateLimitOf(err) ?? translateSendError(err, 'media not accepted by engine');
}

function rateLimitOf(err: unknown): EngineRateLimitedError | null {
  return !(err instanceof AppError) && isRateOverlimit(err) ? new EngineRateLimitedError() : null;
}

export function translateEngineError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (isBoomLike(err)) {
    const reason = err.output?.statusCode as DisconnectReason | undefined;
    if (reason === DisconnectReason.loggedOut) return new SessionExpiredError('unknown');
    return new EngineTemporarilyUnavailableError();
  }

  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes('not open') || msg.includes('not connected')) {
      return new SessionNotConnectedError('unknown');
    }
    if (msg.includes('timeout') || msg.includes('timed out')) {
      return new RecoverableConnectionError(err.message);
    }
    return new EngineNotReadyError();
  }

  return new EngineNotReadyError();
}

/**
 * Traduz a falha de um envio pontual (ex.: reação).
 *
 * Sessão fora do ar ou expirada mantém o erro de sessão; qualquer outra falha vira
 * MESSAGE_SEND_FAILED. A mensagem crua da lib não sobe — só o código.
 */
export function translateSendError(err: unknown, reason: string): AppError {
  const translated = translateEngineError(err);
  if (
    err instanceof AppError
    || translated instanceof SessionNotConnectedError
    || translated instanceof SessionExpiredError
  ) {
    return translated;
  }
  return new MessageSendFailedError(reason);
}

/**
 * Recusa de mensagem pelo servidor. O `sendMessage` resolve quando o quadro sai do socket, sem esperar resposta; a
 * recusa vem depois, no `<ack class="message" error="…">`, e a lib a entrega em `messages.update` com `status` ERROR (0)
 * e o código em `messageStubParameters[0]` (`handleBadAck`, Socket/messages-recv.js).
 *
 * Confirmados no fonte da 7.0.0-rc14 (Utils/decode-wa-message.js, `SERVER_ERROR_CODES`):
 * - 463: conta restringida para iniciar conversa, ou falta do token de privacidade do contato ("usually means the
 *   account is restricted"). É o único que aponta para a conta; por admitir outra causa, um só não basta como prova.
 * - 479: mensagem malformada ou sessão de aparelho desatualizada. Não é a conta.
 *
 * Só conhecimento comum, sem tratamento na lib: 400, 401, 403, 421, 429, 475. Valem como recusa comum, nunca como
 * restrição, até haver caso real registrado. (487 a 552 são os que o cliente manda ao servidor.)
 */
export function translateSendRejection(stubParameters: readonly (string | null)[] | null | undefined): {
  reason: MessageRejectionReason;
  errorCode?: string;
} {
  const code = stubParameters?.[0];
  return {
    reason: code === '463' ? MESSAGE_REJECTION_REASONS.ACCOUNT_RESTRICTED : MESSAGE_REJECTION_REASONS.REJECTED,
    ...(code && /^\d{3}$/.test(code) ? { errorCode: code } : {}),
  };
}

/**
 * Traduz a falha ao pedir o código de pareamento.
 *
 * Erro de sessão/conexão conhecido mantém o tipo; o resto vira PAIRING_FAILED — a
 * mensagem crua da lib não sobe.
 */
export function translatePairingError(err: unknown): AppError {
  const translated = translateEngineError(err);
  if (err instanceof AppError || !(translated instanceof EngineNotReadyError)) return translated;
  return new PairingFailedError('pairing_code_request_failed');
}

/** Códigos que o WhatsApp devolve no IQ `<invite/>` quando a conta não pode ver o link. */
const GROUP_INVITE_DENIED_CODES = new Set([401, 403]);

/**
 * Traduz a falha ao pedir o link de convite do grupo.
 *
 * O Boom do IQ leva o código do WhatsApp em `data` (o `statusCode` fica 500): 401/403 ou
 * texto `forbidden`/`not-authorized` vira GROUP_INVITE_NOT_ALLOWED. O resto segue o
 * tradutor padrão.
 */
export function translateGroupInviteError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const code = isBoomLike(err) ? Number((err as { data?: unknown }).data) : NaN;
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (GROUP_INVITE_DENIED_CODES.has(code) || /forbidden|not-authorized/.test(msg)) {
    return new GroupInviteNotAllowedError();
  }
  return translateEngineError(err);
}
