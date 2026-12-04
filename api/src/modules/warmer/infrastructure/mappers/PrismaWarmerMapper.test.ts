import { describe, expect, it } from 'vitest';
import { PrismaWarmerMapper } from './PrismaWarmerMapper';

const now = new Date('2026-12-03T12:00:00.000Z');

const numberRow: Parameters<typeof PrismaWarmerMapper.number>[0] = {
  id: 'n1', tenantId: 't1', sessionId: 's1', phone: '5511999990001', dedicated: false, status: 'ACTIVE', pauseReason: null,
  enrolledAt: now, activeDays: 2, lastActiveDayKey: '2026-12-03', nextPlanAt: null, dialoguesInitiated: 3,
  breakerState: 'CLOSED', breakerUntil: null, breakerReason: null, breakerOpenedAt: null, consecutiveFailures: 0,
  healthScore: 90, healthAt: now, removedAt: null, createdAt: now, updatedAt: now,
};

describe('PrismaWarmerMapper', () => {
  it('número vira entidade sem as colunas internas', () => {
    const { createdAt: _c, updatedAt: _u, ...expected } = numberRow;
    expect(PrismaWarmerMapper.number(numberRow)).toEqual(expected);
  });

  it('estado desconhecido cai no que não envia', () => {
    expect(PrismaWarmerMapper.number({ ...numberRow, status: 'X', pauseReason: 'X', breakerState: 'X' })).toMatchObject({
      status: 'PAUSED', pauseReason: null, breakerState: 'OPEN',
    });
  });

  it('roteiro com formato quebrado fica sem turnos', () => {
    const row = { id: 'r', title: 'x', enabled: true, updatedById: null, createdAt: now, updatedAt: now };
    expect(PrismaWarmerMapper.script({ ...row, turns: [['oi', 'olá'], ['tudo bem?']] }).turns).toHaveLength(2);
    for (const turns of [null, {}, ['oi'], [[]], [[1]]]) {
      expect(PrismaWarmerMapper.script({ ...row, turns: turns as never }).turns).toEqual([]);
    }
  });
});
