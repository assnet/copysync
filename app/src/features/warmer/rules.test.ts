import { describe, expect, it } from 'vitest';
import { WARMER_TERM_VERSION } from '../../../../api/src/modules/warmer/domain/services/warmerTerm';
import { describeWarmerError } from './errors';
import { enablingNeedsSlot, isSwitchLocked, isWarmingOn, needsConnection, slotsFull, statusKeyOf } from './rules';
import { warmerStrings as s } from './strings';
import type { WarmerNumber, WarmerNumberState, WarmerPauseReason, WarmerSessionItem } from './types';

const number = (state: WarmerNumberState, pauseReason: WarmerPauseReason | null = null): WarmerNumber => ({ id: 'n1', state, pauseReason, day: 1, phase: 1 });
const item = (over: Partial<WarmerSessionItem> = {}): WarmerSessionItem => ({
  sessionId: 's1', name: 'Vendas', phone: '5511999990000', sessionStatus: 'CONNECTED', dedicated: false, number: null, unavailableReason: null, ...over,
});

describe('regras da linha', () => {
  it.each([
    [item(), 'OFF', false, false],
    [item({ unavailableReason: 'NOT_CONNECTED' }), 'NOT_CONNECTED', false, true],
    [item({ number: number('WARMING') }), 'WARMING', true, false],
    [item({ number: number('WAITING') }), 'WAITING', true, false],
    [item({ number: number('PROTECTED') }), 'PROTECTED', true, false],
    [item({ number: number('DISCONNECTED') }), 'DISCONNECTED', true, false],
    [item({ number: number('PHONE_CHANGED') }), 'PHONE_CHANGED', true, false],
    [item({ number: number('PAUSED', 'USER') }), 'PAUSED_USER', false, false],
    [item({ number: number('PAUSED', 'PROTECTION') }), 'PAUSED_PROTECTION', false, false],
    [item({ number: number('PAUSED', 'PLAN_LIMIT') }), 'PAUSED_PLAN_LIMIT', false, false],
    [item({ number: number('PAUSED', 'ADMIN') }), 'PAUSED_ADMIN', false, true],
    [item({ number: number('RESTRICTED', 'RESTRICTION') }), 'RESTRICTED', false, true],
  ])('estado, ligado e travado (%#)', (row, key, on, locked) => {
    expect(statusKeyOf(row)).toBe(key);
    expect(isWarmingOn(row.number)).toBe(on);
    expect(isSwitchLocked(row)).toBe(locked);
  });

  it('vagas: cheia no limite, acima dele e sem plano; a dedicada já ocupa a dela', () => {
    expect(slotsFull({ used: 4, limit: 5 })).toBe(false);
    expect(slotsFull({ used: 5, limit: 5 })).toBe(true);
    expect(slotsFull({ used: 6, limit: 5 })).toBe(true);
    expect(slotsFull({ used: 0, limit: 0 })).toBe(true);
    expect(enablingNeedsSlot(item())).toBe(true);
    expect(enablingNeedsSlot(item({ dedicated: true }))).toBe(false);
  });

  it('só sessão conectada dispensa o botão de conectar', () => {
    expect(needsConnection(item())).toBe(false);
    expect(needsConnection(item({ sessionStatus: 'LOGGED_OUT' }))).toBe(true);
  });
});

describe('erros', () => {
  it('limite leva o teto; termo leva a versão atual', () => {
    expect(describeWarmerError({ code: 'PLAN_LIMIT_REACHED', meta: { key: 'warmer_numbers', limit: 5 } })).toMatchObject({ kind: 'limitReached', limit: 5 });
    expect(describeWarmerError({ code: 'WARMER_TERM_REQUIRED', meta: { noticeVersion: '2027-01-01' } })).toMatchObject({ kind: 'termRequired', termVersion: '2027-01-01' });
  });

  it('motivo da API vira orientação; desconhecido e indisponível têm texto próprio', () => {
    expect(describeWarmerError({ code: 'WARMER_SESSION_NOT_ELIGIBLE', meta: { reason: 'NOT_CONNECTED' } }).message).toBe(s.errorReasons.NOT_CONNECTED);
    expect(describeWarmerError({ code: 'WARMER_ACTION_NOT_ALLOWED', meta: { reason: 'ADMIN' } }).message).toBe(s.errorReasons.ADMIN);
    expect(describeWarmerError({ serviceUnavailable: true }).kind).toBe('serviceUnavailable');
    expect(describeWarmerError(new Error('Not found')).message).toBe(s.errors.generic);
  });
});

describe('textos', () => {
  it('versão do termo igual à da API', () => {
    expect(s.term.version).toBe(WARMER_TERM_VERSION);
  });

  it('termo diz o que o cliente precisa saber', () => {
    const text = s.term.items.join(' ');
    for (const part of [/números de outros assinantes/, /veem o seu número e o nome/, /aparecem no WhatsApp do seu celular/, /não há garantia contra bloqueio/, /quando quiser/]) {
      expect(text).toMatch(part);
    }
  });

  it('sem marca, "instância" nem "banido"', () => {
    expect(JSON.stringify(s)).not.toMatch(/copysync|waio|inst[âa]ncia|banid|banimento/i);
  });
});
