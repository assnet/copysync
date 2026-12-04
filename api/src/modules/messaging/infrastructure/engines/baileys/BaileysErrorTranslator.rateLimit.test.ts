import { describe, it, expect } from 'vitest';
import {
  translateGroupReadError,
  translateMediaSendError,
  translatePairingError,
  translateSendError,
  translateTextSendError,
} from './BaileysErrorTranslator';
import { EngineTemporarilyUnavailableError } from '../../../../../shared/errors/internal/MessagingErrors';
import { EngineRateLimitedError } from '../../../../../shared/errors/internal/MessagingErrors';
import { SessionNotConnectedError } from '../../../../../shared/errors/internal/SessionErrors';
import { fromWireError, toWireError } from '../../remote/engineErrorWire';

// Formato do erro de IQ da lib (`assertNodeErrorFree`): Boom 500 com o código do WhatsApp em `data`.
const iqError = (text: string, code: number) =>
  Object.assign(new Error(text), { isBoom: true, output: { statusCode: 500 }, data: code });

describe('leitura de grupo — limite de taxa', () => {
  it('rate-overlimit (429 em data) vira EngineRateLimitedError 429', () => {
    const err = translateGroupReadError(iqError('rate-overlimit', 429));
    expect(err).toBeInstanceOf(EngineRateLimitedError);
    expect(err.code).toBe('ENGINE_RATE_LIMITED');
    expect(err.statusCode).toBe(429);
  });

  it('reconhece só pelo código ou só pelo texto', () => {
    expect(translateGroupReadError(iqError('Unknown error', 429))).toBeInstanceOf(EngineRateLimitedError);
    expect(translateGroupReadError(iqError('rate-overlimit', Number.NaN))).toBeInstanceOf(EngineRateLimitedError);
  });

  it('outro erro de IQ segue indisponível temporário', () => {
    expect(translateGroupReadError(iqError('item-not-found', 404)).code).toBe('ENGINE_TEMPORARILY_UNAVAILABLE');
  });

  it('atravessa o fio entre processos com a mesma classe', () => {
    const back = fromWireError(toWireError(new EngineRateLimitedError()));
    expect(back).toBeInstanceOf(EngineRateLimitedError);
    expect(back.statusCode).toBe(429);
  });
});

describe('limite de taxa no envio de mensagem', () => {
  it('texto e mídia viram EngineRateLimitedError; outra falha segue com o código de antes', () => {
    expect(translateTextSendError(iqError('rate-overlimit', 429))).toBeInstanceOf(EngineRateLimitedError);
    expect(translateMediaSendError(iqError('rate-overlimit', 429))).toBeInstanceOf(EngineRateLimitedError);
    expect(translateTextSendError(iqError('item-not-found', 404)).code).toBe('ENGINE_TEMPORARILY_UNAVAILABLE');
    expect(translateMediaSendError(iqError('item-not-found', 404)).code).toBe('MESSAGE_SEND_FAILED');
    expect(translateMediaSendError(new SessionNotConnectedError('s')).code).toBe('SESSION_NOT_CONNECTED');
  });

  it('pareamento e reação seguem como antes', () => {
    expect(translatePairingError(iqError('rate-overlimit', 429))).toBeInstanceOf(EngineTemporarilyUnavailableError);
    expect(translateSendError(iqError('rate-overlimit', 429), 'x').code).toBe('MESSAGE_SEND_FAILED');
  });
});
