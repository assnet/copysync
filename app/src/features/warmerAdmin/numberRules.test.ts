import { describe, expect, it } from 'vitest';
import { evidenceText, numberActions } from './numberRules';
import { warmerAdminStrings } from './strings';
import { warmerExchangesStrings } from './strings/exchanges';
import { formatDuration } from './tabFormat';
import { adminNumber } from './testFixtures';

const open = { state: 'OPEN', reason: 'RATE_LIMIT', until: null, consecutiveFailures: 3 } as const;
const restricted = { signal: 'SEND_REJECTED', detectedAt: '2026-12-03T15:00:00.000Z' } as const;

describe('numberActions', () => {
  it.each([
    ['ativo', {}, ['PAUSE', 'REMOVE']],
    ['ativo em descanso', { breaker: open }, ['PAUSE', 'REARM', 'REMOVE']],
    ['pausado pelo suporte', { status: 'PAUSED', pauseReason: 'ADMIN' }, ['RESUME', 'REMOVE']],
    ['pausado pelo cliente ainda pode ser travado', { status: 'PAUSED', pauseReason: 'USER' }, ['RESUME', 'PAUSE', 'REMOVE']],
    ['pausado pelo plano ainda pode ser travado', { status: 'PAUSED', pauseReason: 'PLAN_LIMIT' }, ['RESUME', 'PAUSE', 'REMOVE']],
    ['pausado por restrição não oferece retomar comum', { status: 'PAUSED', pauseReason: 'RESTRICTION', openRestriction: restricted }, ['RESUME_AFTER_RESTRICTION', 'REMOVE']],
    ['removido', { status: 'REMOVED' }, []],
  ] as const)('%s', (_, over, expected) => {
    expect(numberActions(adminNumber(over))).toEqual(expected);
  });
});

describe('evidenceText', () => {
  it('traduz contagens em frase e explica cada código de recusa', () => {
    expect(evidenceText({ signal: 'UNDELIVERED_OUTBOUND', evidence: { windowMinutes: 180, peers: 3, undelivered: 5, messageIds: ['m1'] } }))
      .toBe('Em 3 h, 5 mensagens dele não chegaram a 3 números que recebem bem dos outros.');
    expect(evidenceText({ signal: 'SEND_REJECTED', evidence: { rejections: 3, errorCodes: ['ACCOUNT_RESTRICTED', 'SEND_REJECTED_403', 'NOVO_1'] } }))
      .toBe([
        'O WhatsApp recusou 3 envios seguidos.',
        warmerExchangesStrings.errors.ACCOUNT_RESTRICTED,
        warmerExchangesStrings.errorRejected('403'),
        warmerExchangesStrings.errorOther('NOVO_1'),
      ].join(' '));
  });

  it('evidência fora do formato cai na explicação do sinal', () => {
    expect(evidenceText({ signal: 'UNREACHABLE_INBOUND', evidence: {} })).toBe(warmerAdminStrings.signals.UNREACHABLE_INBOUND.help);
  });
});

it('formatDuration usa no máximo duas unidades', () => {
  expect([0, 45, 600, 5400, 21_600, 90_000, 172_800].map(formatDuration))
    .toEqual(['0 s', '45 s', '10 min', '1 h 30 min', '6 h', '1 dia 1 h', '2 dias']);
});
