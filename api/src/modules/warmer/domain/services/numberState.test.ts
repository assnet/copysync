import { describe, expect, it } from 'vitest';
import { WarmerBreakerState, WarmerNumberStatus, WarmerPauseReason } from '../enums/WarmerEnums';
import { warmerNumberState } from './numberState';

const active = { status: WarmerNumberStatus.ACTIVE, pauseReason: null, phone: '55111', breakerState: WarmerBreakerState.CLOSED };
const up = { status: 'CONNECTED', phone: '55111' };

describe('warmerNumberState', () => {
  it.each([
    ['aquecendo', active, up, true, 'WARMING'],
    ['motor desligado espera', active, up, false, 'WAITING'],
    ['meia-abertura já conversa', { ...active, breakerState: WarmerBreakerState.HALF_OPEN }, up, true, 'WARMING'],
    ['disjuntor aberto', { ...active, breakerState: WarmerBreakerState.OPEN }, up, true, 'PROTECTED'],
    ['sessão caída vence o disjuntor', { ...active, breakerState: WarmerBreakerState.OPEN }, { ...up, status: 'DISCONNECTED' }, true, 'DISCONNECTED'],
    ['pareada com outro telefone', active, { ...up, phone: '55222' }, true, 'PHONE_CHANGED'],
    ['telefone da sessão desconhecido não acusa troca', active, { status: 'LOGGED_OUT', phone: null }, true, 'DISCONNECTED'],
    ['pausado vence a queda', { ...active, status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.USER }, { ...up, status: 'DISCONNECTED' }, true, 'PAUSED'],
    ['restrição', { ...active, status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION }, up, true, 'RESTRICTED'],
    ['removido guarda o motivo antigo mas é removido', { ...active, status: WarmerNumberStatus.REMOVED, pauseReason: WarmerPauseReason.RESTRICTION }, up, true, 'REMOVED'],
  ] as const)('%s', (_name, number, session, engineEnabled, expected) => {
    expect(warmerNumberState(number, session, engineEnabled)).toBe(expected);
  });
});
