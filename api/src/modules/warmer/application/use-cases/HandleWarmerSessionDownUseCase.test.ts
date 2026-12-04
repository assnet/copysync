import { describe, expect, it } from 'vitest';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerNotificationKind,
  WarmerNumberStatus,
  WarmerPauseReason,
  WarmerRestrictionSignal,
} from '../../domain/enums/WarmerEnums';
import { HandleWarmerSessionDownUseCase } from './HandleWarmerSessionDownUseCase';
import { engineDeps, NOON, WarmerWorld } from './warmerEngineFakes';

const down = { event: 'SESSION_DISCONNECTED', sessionId: 's-1', tenantId: 't-1', now: NOON } as const;
const revoked = { ...down, reason: 'SESSION_EXPIRED' };

function setup() {
  const world = new WarmerWorld();
  world.addNumber('1');
  world.addNumber('2');
  world.openDialogue('1', '2');
  return { world, handle: new HandleWarmerSessionDownUseCase(engineDeps(world)) };
}

describe('HandleWarmerSessionDownUseCase', () => {
  it('queda comum encerra a conversa, conta a desconexão e não acusa o número', async () => {
    const { world, handle } = setup();
    await handle.execute({ ...down, reason: 'RECOVERABLE_CONNECTION_ERROR' });
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.SESSION_DOWN);
    expect(world.number('1')).toMatchObject({ status: WarmerNumberStatus.ACTIVE, breakerState: WarmerBreakerState.CLOSED });
    expect(world.day('1').disconnects).toBe(1);
    expect(world.notices).toEqual([]);
  });

  it('reconexões que falham depois da queda não contam de novo', async () => {
    const { world, handle } = setup();
    const lost = { ...down, reason: 'RECOVERABLE_CONNECTION_ERROR' };
    await handle.execute({ ...lost, wasConnected: true });
    await handle.execute({ ...lost, wasConnected: false });
    await handle.execute({ ...lost, wasConnected: false });
    expect(world.day('1').disconnects).toBe(1);
  });

  it('"deslogado" descoberto ao reconectar ainda é sinal de restrição', async () => {
    const { world, handle } = setup();
    world.sessionOf('1').status = 'DISCONNECTED';
    await handle.execute({ ...revoked, wasConnected: false });
    expect(world.number('1').pauseReason).toBe(WarmerPauseReason.RESTRICTION);
    expect(world.day('1').disconnects).toBe(0);
  });

  it('derrubada pelo WhatsApp com "deslogado" vira possível restrição, com um aviso', async () => {
    const { world, handle } = setup();
    await handle.execute(revoked);
    await handle.execute({ ...down, event: 'SESSION_LOGGED_OUT' });
    expect(world.number('1').pauseReason).toBe(WarmerPauseReason.RESTRICTION);
    expect(world.events[0]!.signal).toBe(WarmerRestrictionSignal.SESSION_FORBIDDEN);
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.RESTRICTION);
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.RESTRICTION]);
    expect(world.number('2').status).toBe(WarmerNumberStatus.ACTIVE);
  });

  it('logout pedido pelo usuário não acusa nem conta: o status já estava gravado antes do evento', async () => {
    const { world, handle } = setup();
    world.sessionOf('1').status = 'LOGGED_OUT';
    await handle.execute(revoked);
    expect(world.number('1')).toMatchObject({ status: WarmerNumberStatus.ACTIVE, breakerState: WarmerBreakerState.CLOSED });
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.SESSION_DOWN);
    expect(world.day('1').disconnects).toBe(0);
    expect(world.events).toEqual([]);
  });

  it('com o detector desligado, "deslogado" abre o disjuntor e avisa', async () => {
    const { world, handle } = setup();
    world.settings.restriction.enabled = false;
    await handle.execute(revoked);
    expect(world.number('1')).toMatchObject({ breakerState: WarmerBreakerState.OPEN, breakerReason: 'SESSION_LOGGED_OUT' });
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.PAUSED]);
  });

  it('sessão fora do aquecedor, de outra conta ou já pausada é ignorada', async () => {
    const { world, handle } = setup();
    await handle.execute({ ...revoked, sessionId: 'outra' });
    await handle.execute({ ...revoked, tenantId: 't-2' });
    world.number('1').status = WarmerNumberStatus.PAUSED;
    await handle.execute(revoked);
    expect(world.events).toEqual([]);
    expect(world.day('1').disconnects).toBe(0);
  });
});
