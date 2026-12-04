import { describe, expect, it } from 'vitest';
import { WarmerBreakerState } from '../enums/WarmerEnums';
import { CLOSED_BREAKER, nextBreaker, shouldTripGlobalBreaker, type BreakerSignal, type BreakerSnapshot } from './circuitBreaker';
import { DEFAULT_ENGINE_SETTINGS } from './engineSettings';

const { breaker, globalBreaker } = DEFAULT_ENGINE_SETTINGS;
const NOW = new Date('2026-12-03T12:00:00Z');
const after = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const step = (current: BreakerSnapshot, signal: BreakerSignal, now = NOW) => nextBreaker(current, signal, now, breaker);
const run = (...types: ('SEND_OK' | 'SEND_FAILED')[]) =>
  types.reduce<BreakerSnapshot>((s, type) => step(s, { type }), CLOSED_BREAKER);

const opened = step(CLOSED_BREAKER, { type: 'SESSION_LOGGED_OUT' });
const trial = step(opened, { type: 'TICK' }, after(360));

describe('nextBreaker', () => {
  it('três falhas seguidas abrem; um envio bom no meio zera a conta', () => {
    expect(run('SEND_FAILED', 'SEND_FAILED')).toMatchObject({ breakerState: WarmerBreakerState.CLOSED, consecutiveFailures: 2 });
    expect(run('SEND_FAILED', 'SEND_FAILED', 'SEND_OK', 'SEND_FAILED').breakerState).toBe(WarmerBreakerState.CLOSED);
    expect(run('SEND_FAILED', 'SEND_FAILED', 'SEND_FAILED')).toEqual({
      breakerState: WarmerBreakerState.OPEN,
      breakerUntil: after(360),
      breakerReason: 'SEND_FAILURES',
      consecutiveFailures: 3,
    });
  });

  it('limite de taxa abre na hora pelo prazo longo', () => {
    expect(step(CLOSED_BREAKER, { type: 'RATE_LIMITED' })).toMatchObject({ breakerUntil: after(720), breakerReason: 'RATE_LIMIT' });
  });

  it('sessão deslogada abre; aberto, um sinal de prazo menor não encurta e um maior estende', () => {
    expect(opened).toMatchObject({ breakerState: WarmerBreakerState.OPEN, breakerUntil: after(360) });
    const limited = step(opened, { type: 'RATE_LIMITED' });
    expect(limited.breakerUntil).toEqual(after(720));
    expect(step(limited, { type: 'SESSION_LOGGED_OUT' })).toBe(limited);
  });

  it('entrega abaixo do limiar abre só com amostra suficiente', () => {
    const measure = (sent: number, delivered: number) =>
      step(CLOSED_BREAKER, { type: 'DELIVERY_MEASURED', sent, delivered }).breakerReason;
    expect(measure(10, 5)).toBe('LOW_DELIVERY');
    expect(measure(10, 6)).toBeNull();
    expect(measure(4, 0)).toBeNull();
    expect(measure(0, 0)).toBeNull();
  });

  it('prazo vencido vira meia-abertura; antes disso nada muda', () => {
    expect(step(opened, { type: 'TICK' }, after(359))).toBe(opened);
    expect(trial).toMatchObject({ breakerState: WarmerBreakerState.HALF_OPEN, breakerUntil: null });
    expect(step(CLOSED_BREAKER, { type: 'TICK' })).toBe(CLOSED_BREAKER);
  });

  it('em meia-abertura, conversa concluída fecha; envio aceito sozinho não fecha', () => {
    expect(step(trial, { type: 'SEND_OK' }).breakerState).toBe(WarmerBreakerState.HALF_OPEN);
    expect(step(trial, { type: 'DIALOGUE_DONE' })).toEqual(CLOSED_BREAKER);
  });

  it.each(['SEND_FAILED', 'DIALOGUE_ABORTED'] as const)('em meia-abertura, %s reabre', (type) => {
    expect(step(trial, { type }, after(400))).toMatchObject({
      breakerState: WarmerBreakerState.OPEN,
      breakerUntil: after(760),
      breakerReason: 'TRIAL_FAILED',
    });
  });

  it('em meia-abertura, a medição antiga de entrega não reabre', () => {
    expect(step(trial, { type: 'DELIVERY_MEASURED', sent: 10, delivered: 0 })).toBe(trial);
  });

  it('fechado, conversa abortada não conta; aberto, resto de envio em andamento não muda nada', () => {
    expect(step(CLOSED_BREAKER, { type: 'DIALOGUE_ABORTED' })).toBe(CLOSED_BREAKER);
    for (const type of ['SEND_OK', 'SEND_FAILED', 'DIALOGUE_DONE', 'DIALOGUE_ABORTED'] as const) {
      expect(step(opened, { type })).toBe(opened);
    }
  });

  it('rearmar fecha; retomar após restrição vai para meia-abertura', () => {
    expect(step(opened, { type: 'REARMED' })).toEqual(CLOSED_BREAKER);
    expect(step(opened, { type: 'TRIAL_REQUESTED' })).toMatchObject({
      breakerState: WarmerBreakerState.HALF_OPEN,
      breakerUntil: null,
      consecutiveFailures: 0,
    });
  });
});

describe('shouldTripGlobalBreaker', () => {
  const trips = (activeNumbers: number, openedInLastHour: number) =>
    shouldTripGlobalBreaker({ activeNumbers, openedInLastHour }, globalBreaker);

  it('dispara só quando a parcela passa do limiar', () => {
    expect(trips(8, 2)).toBe(false);
    expect(trips(8, 3)).toBe(true);
  });

  it('conjunto pequeno ou vazio não dispara', () => {
    expect(trips(7, 7)).toBe(false);
    expect(shouldTripGlobalBreaker({ activeNumbers: 0, openedInLastHour: 0 }, { openSharePercent: 1, minNumbers: 0 })).toBe(false);
  });
});
