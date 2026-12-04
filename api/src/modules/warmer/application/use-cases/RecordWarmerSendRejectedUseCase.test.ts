import { describe, expect, it } from 'vitest';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerMessageStatus,
  WarmerNotificationKind,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionSignal,
} from '../../domain/enums/WarmerEnums';
import { RecordWarmerSendRejectedUseCase, REJECTION_RETRY_MS } from './RecordWarmerSendRejectedUseCase';
import { DAY, engineDeps, NOON, WarmerWorld } from './warmerEngineFakes';

const restricted = { sessionId: 's-1', messageId: 'wa-1', reason: 'ACCOUNT_RESTRICTED', errorCode: '463', now: NOON };

function setup(onSleep: (world: WarmerWorld) => void = () => undefined) {
  const world = new WarmerWorld();
  world.addNumber('1');
  world.addNumber('2');
  const slept: number[] = [];
  const sleep = async (ms: number) => {
    slept.push(ms);
    onSleep(world);
  };
  /** Turno aceito pelo canal: como no envio de verdade, zera a sequência de falhas do disjuntor. */
  const sent = (externalMessageId = 'wa-1') => {
    const [turn, next] = world.openDialogue('1', '2', 2, { status: WarmerMessageStatus.SENT, sentAt: NOON, externalMessageId });
    world.bump('1', DAY, { sent: 1 });
    world.number('1').consecutiveFailures = 0;
    return { turn: turn!, next: next! };
  };
  return { world, sent, slept, record: new RecordWarmerSendRejectedUseCase({ ...engineDeps(world), sleep }) };
}

describe('RecordWarmerSendRejectedUseCase', () => {
  it('turno vira falha, a conversa termina e só o disjuntor de quem enviou conta', async () => {
    const { world, sent, record } = setup();
    const { turn, next } = sent();
    expect(await record.execute(restricted)).toBe(true);
    expect(turn).toMatchObject({ status: WarmerMessageStatus.FAILED, errorCode: 'ACCOUNT_RESTRICTED' });
    expect(next.status).toBe(WarmerMessageStatus.SKIPPED);
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.SEND_FAILED);
    expect(world.number('1').consecutiveFailures).toBe(1);
    expect(world.number('2').consecutiveFailures).toBe(0);
    expect(world.number('1').status).toBe(WarmerNumberStatus.ACTIVE);
    expect(world.notices).toEqual([]);
  });

  it('recusas seguidas que apontam para a conta viram possível restrição, com um aviso só', async () => {
    const { world, sent, record } = setup();
    for (const id of ['a', 'b', 'c']) {
      sent(id);
      await record.execute({ ...restricted, messageId: id });
    }
    expect(world.number('1')).toMatchObject({ status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.RESTRICTION });
    expect(world.events[0]).toMatchObject({
      signal: WarmerRestrictionSignal.SEND_REJECTED,
      evidence: { rejections: 3, errorCodes: ['ACCOUNT_RESTRICTED'] },
    });
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.RESTRICTION]);
  });

  it('código sem significado confirmado abre o disjuntor, mas nunca acusa o número', async () => {
    const { world, sent, record } = setup();
    for (const id of ['a', 'b', 'c']) {
      const { turn } = sent(id);
      await record.execute({ ...restricted, messageId: id, reason: 'REJECTED', errorCode: '403' });
      expect(turn.errorCode).toBe('SEND_REJECTED_403');
    }
    expect(world.number('1')).toMatchObject({
      status: WarmerNumberStatus.ACTIVE, breakerState: WarmerBreakerState.OPEN, breakerReason: 'SEND_FAILURES',
    });
    expect(world.events).toEqual([]);
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.PAUSED]);
  });

  it('recusa que chega antes de o id ser gravado espera e tenta de novo', async () => {
    const { world, sent, slept, record } = setup((w) => {
      w.messages[0]!.externalMessageId = 'wa-1';
    });
    const { turn } = sent();
    turn.externalMessageId = null;
    expect(await record.execute(restricted)).toBe(true);
    expect(slept).toEqual([REJECTION_RETRY_MS[0]]);
    expect(world.day('1')).toMatchObject({ sent: 0, failed: 1 });
  });

  it('mensagem que não é do motor, falha comum de envio e sessão fora do aquecedor não mudam nada', async () => {
    const { world, sent, slept, record } = setup();
    sent();
    expect(await record.execute({ ...restricted, reason: 'send_failed' })).toBe(false);
    expect(await record.execute({ ...restricted, messageId: undefined })).toBe(false);
    expect(await record.execute({ ...restricted, sessionId: 'outra' })).toBe(false);
    expect(slept).toEqual([]);
    expect(await record.execute({ ...restricted, messageId: 'do-chat' })).toBe(false);
    expect(world.messages[0]!.status).toBe(WarmerMessageStatus.SENT);
    expect(world.number('1').consecutiveFailures).toBe(0);
  });
});
