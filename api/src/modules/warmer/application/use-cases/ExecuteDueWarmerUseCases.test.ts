import { afterEach, describe, expect, it, vi } from 'vitest';
import { EngineRateLimitedError, MessageSendFailedError } from '../../../../shared/errors/internal/MessagingErrors';
import {
  WarmerAbortReason,
  WarmerBreakerState,
  WarmerDialogueStatus,
  WarmerMessageKind,
  WarmerMessageStatus,
  WarmerNotificationKind,
  WarmerNumberStatus,
  WarmerPauseReason,
} from '../../domain/enums/WarmerEnums';
import type { WarmerMediaAsset } from '../../domain/entities/WarmerEntities';
import { isWithinActiveWindow } from '../../domain/services/activeWindow';
import { ExecuteDueWarmerReadUseCase } from './ExecuteDueWarmerReadUseCase';
import { ExecuteDueWarmerSendUseCase, SEND_TIMEOUT_MS } from './ExecuteDueWarmerSendUseCase';
import { addSeconds, engineDeps, engineFake, NIGHT, NOON, WarmerWorld, type FakeSend } from './warmerEngineFakes';

const W1 = { workerId: 'w1' };

function setup(onSend?: (send: FakeSend) => void | Promise<void>) {
  const world = new WarmerWorld();
  world.addNumber('1');
  world.addNumber('2', { worker: 'w2' });
  const fake = engineFake(world, onSend);
  const sleep = vi.fn(async (ms: number) => void fake.calls.push(`sleep:${ms}`));
  const dispose = vi.fn(async () => undefined);
  const resolve = vi.fn(async () => ({
    media: { kind: 'sticker' as const, filePath: '/tmp/a.webp', mimeType: 'image/webp', sizeBytes: 10 },
    dispose,
  }));
  const deps = { ...engineDeps(world), engine: fake.engine, media: { resolve }, sleep, clock: () => world.now };
  return { world, deps, ...fake, sleep, resolve, dispose, send: new ExecuteDueWarmerSendUseCase(deps), read: new ExecuteDueWarmerReadUseCase(deps) };
}

function asMedia(world: WarmerWorld) {
  world.assets.set('a1', { id: 'a1', kind: WarmerMessageKind.STICKER } as WarmerMediaAsset);
  return world.openDialogue('1', '2', 2, { kind: WarmerMessageKind.STICKER, body: null, mediaAssetId: 'a1' });
}

afterEach(() => vi.useRealTimers());

describe('ExecuteDueWarmerSendUseCase', () => {
  it('lê a anterior, digita repetindo a presença e só então envia', async () => {
    const { world, send, calls } = setup();
    const [first, second] = world.openDialogue('2', '1', 2);
    Object.assign(first!, { status: WarmerMessageStatus.SENT, readDueAt: addSeconds(NOON, 60), inboundExternalId: 'wa-0' });
    Object.assign(second!, { status: WarmerMessageStatus.DUE, dueAt: NOON, typingMs: 10_000 });

    expect(await send.execute(W1)).toBe('SENT');

    expect(calls).toEqual(['read:wa-0', 'sleep:2500', 'composing', 'sleep:8000', 'composing', 'sleep:2000', 'paused', 'text']);
    expect(second).toMatchObject({ status: WarmerMessageStatus.SENT, sentAt: NOON });
    expect(world.day('1').sent).toBe(1);
    expect(world.number('1').activeDays).toBe(1);
  });

  it('só o worker dono envia, uma vez', async () => {
    const { world, send, sends } = setup();
    world.openDialogue('1', '2');
    expect(await send.execute({ workerId: 'w2' })).toBe('IDLE');
    expect(await Promise.all([send.execute(W1), send.execute(W1)])).toEqual(['SENT', 'IDLE']);
    expect(sends).toHaveLength(1);
  });

  it.each([
    ['motor desligado', (w: WarmerWorld) => (w.settings.enabled = false)],
    ['fora da janela', (w: WarmerWorld) => (w.now = NIGHT)],
  ])('%s: não pega turno nenhum', async (_name, change) => {
    const { world, send, read, sends } = setup();
    const [m] = world.openDialogue('1', '2');
    Object.assign(m!, { readDueAt: NOON });
    change(world);
    expect(await send.execute(W1)).toBe('IDLE');
    expect(await read.execute({ ...W1, now: world.now })).toBe(0);
    expect(m!.status).toBe(WarmerMessageStatus.DUE);
    expect(sends).toHaveLength(0);
  });

  it('janela fecha durante o "digitando": o turno volta para a próxima abertura sem falhar', async () => {
    const { world, deps, sends } = setup();
    world.now = new Date('2026-12-08T00:59:59.000Z');
    const [m] = world.openDialogue('1', '2');
    const send = new ExecuteDueWarmerSendUseCase({ ...deps, sleep: async () => void (world.now = NIGHT) });

    expect(await send.execute(W1)).toBe('RELEASED');

    expect(m!.status).toBe(WarmerMessageStatus.DUE);
    expect(m!.dueAt!.getTime()).toBeGreaterThan(NIGHT.getTime());
    expect(isWithinActiveWindow(m!.dueAt!, world.settings.activeHours)).toBe(true);
    expect(world.dialogues[0]!.status).toBe(WarmerDialogueStatus.RUNNING);
    expect(world.day('1').failed).toBe(0);
    expect(sends).toHaveLength(0);
  });

  it('motor desligado durante o "digitando" também devolve o turno', async () => {
    const { world, deps, sends } = setup();
    world.openDialogue('1', '2');
    const send = new ExecuteDueWarmerSendUseCase({ ...deps, sleep: async () => void (world.settings.enabled = false) });
    expect(await send.execute(W1)).toBe('RELEASED');
    expect(sends).toHaveLength(0);
  });

  it('processo parando: turno ainda não enviado volta vencido para o próximo dono e nada novo é pego', async () => {
    const { world, deps, sends } = setup();
    const [m] = world.openDialogue('1', '2', 2, { typingMs: 20_000 });
    let stopping = false;
    const sleep = vi.fn(async () => void (stopping = true));
    const send = new ExecuteDueWarmerSendUseCase({ ...deps, sleep, stopping: () => stopping });
    expect(await send.execute(W1)).toBe('RELEASED');
    expect(m).toMatchObject({ status: WarmerMessageStatus.DUE, dueAt: NOON });
    expect(await send.execute(W1)).toBe('IDLE');
    expect(sleep).toHaveBeenCalledOnce();
    expect(sends).toHaveLength(0);
  });

  it.each(['1', '2'])('número %s pausado durante o "digitando" não envia nem conta falha', async (paused) => {
    const { world, deps, sends } = setup();
    const [m] = world.openDialogue('1', '2');
    const send = new ExecuteDueWarmerSendUseCase({
      ...deps,
      sleep: async () => void Object.assign(world.number(paused), { status: WarmerNumberStatus.PAUSED, pauseReason: WarmerPauseReason.USER }),
    });
    expect(await send.execute(W1)).toBe('SKIPPED');
    expect(m!.status).toBe(WarmerMessageStatus.SKIPPED);
    expect(world.dialogues[0]).toMatchObject({ status: WarmerDialogueStatus.ABORTED, abortReason: WarmerAbortReason.NUMBER_UNAVAILABLE });
    expect(world.day('1').failed).toBe(0);
    expect(sends).toHaveLength(0);
  });

  it('disjuntor aberto em um dos lados encerra sem enviar', async () => {
    const { world, send, sends } = setup();
    world.openDialogue('1', '2');
    world.number('2').breakerState = WarmerBreakerState.OPEN;
    expect(await send.execute(W1)).toBe('SKIPPED');
    expect(sends).toHaveLength(0);
  });

  it('falha não reenvia, aborta a conversa e conta no disjuntor', async () => {
    const { world, send, sends } = setup(() => {
      throw new Error('socket');
    });
    const [m, next] = world.openDialogue('1', '2');

    expect(await send.execute(W1)).toBe('FAILED');
    expect(await send.execute(W1)).toBe('IDLE');

    expect(sends).toHaveLength(1);
    expect(m).toMatchObject({ status: WarmerMessageStatus.FAILED, errorCode: 'SEND_FAILED' });
    expect(next!.status).toBe(WarmerMessageStatus.SKIPPED);
    expect(world.number('1').consecutiveFailures).toBe(1);
    expect(world.number('2').consecutiveFailures).toBe(0);
    expect(world.notices).toEqual([]);
  });

  it('terceira falha seguida abre o disjuntor e avisa uma vez', async () => {
    const { world, send } = setup(() => {
      throw new Error('socket');
    });
    world.number('1').consecutiveFailures = 2;
    world.openDialogue('1', '2');
    await send.execute(W1);
    expect(world.number('1').breakerState).toBe(WarmerBreakerState.OPEN);
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.PAUSED]);
  });

  it('limite de taxa abre o disjuntor pelo prazo longo; repetido no dia vira restrição com um aviso só', async () => {
    const { world, send } = setup(() => {
      throw new EngineRateLimitedError();
    });
    world.openDialogue('1', '2');
    await send.execute(W1);
    expect(world.number('1').breakerUntil).toEqual(addSeconds(NOON, world.settings.breaker.rateLimitOpenMinutes * 60));

    world.number('1').breakerState = WarmerBreakerState.HALF_OPEN;
    world.notices = [];
    world.openDialogue('1', '2');
    await send.execute(W1);
    expect(world.number('1').pauseReason).toBe(WarmerPauseReason.RESTRICTION);
    expect(world.notices.map((n) => n.kind)).toEqual([WarmerNotificationKind.RESTRICTION]);
  });

  it('sessão sumiu: turno pulado, sem falha nem disjuntor', async () => {
    const { world, deps } = setup();
    const [m] = world.openDialogue('1', '2');
    deps.queue.canStillSend = async () => {
      world.sessionOf('1').status = 'DISCONNECTED';
      return true;
    };
    expect(await new ExecuteDueWarmerSendUseCase(deps).execute(W1)).toBe('SKIPPED');
    expect(m!.errorCode).toBe('SESSION_NOT_CONNECTED');
    expect(world.dialogues[0]!.abortReason).toBe(WarmerAbortReason.SESSION_DOWN);
    expect(world.day('1').failed).toBe(0);
  });

  it('tempo esgotado é falha comum e nunca repete', async () => {
    vi.useFakeTimers();
    const { world, send, sends } = setup(() => new Promise(() => undefined));
    const [m] = world.openDialogue('1', '2');
    const running = send.execute(W1);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS);
    expect(await running).toBe('FAILED');
    expect(m!.errorCode).toBe('SEND_TIMEOUT');
    expect(await send.execute(W1)).toBe('IDLE');
    expect(sends).toHaveLength(1);
  });

  it('envio aceito com falha ao gravar não vira falha nem reenvio', async () => {
    const { world, deps, sends } = setup();
    const [m] = world.openDialogue('1', '2');
    deps.queue.confirmSent = async () => {
      throw new Error('banco');
    };
    const send = new ExecuteDueWarmerSendUseCase(deps);
    await expect(send.execute(W1)).rejects.toThrow('banco');
    expect(m!.status).toBe(WarmerMessageStatus.SENDING);
    expect(await send.execute(W1)).toBe('IDLE');
    expect(sends).toHaveLength(1);
  });

  it('claim fechado pela manutenção durante o envio: LOST, sem alterar o turno', async () => {
    const { world, send } = setup(() => void Object.assign(world0().messages[0]!, { status: WarmerMessageStatus.FAILED }));
    const world0 = () => world;
    const [m] = world.openDialogue('1', '2');
    expect(await send.execute(W1)).toBe('LOST');
    expect(m!.status).toBe(WarmerMessageStatus.FAILED);
  });

  it('presença com erro não derruba o turno', async () => {
    const { world, deps } = setup();
    world.openDialogue('1', '2');
    deps.engine.sendPresence = async () => {
      throw new Error('presença');
    };
    expect(await new ExecuteDueWarmerSendUseCase(deps).execute(W1)).toBe('SENT');
  });

  it('mídia sai com o id gravado antes do envio e apaga o temporário', async () => {
    const { world, deps, calls, dispose } = setup();
    const [m] = asMedia(world);
    let savedBeforeSend: string | null = null;
    const original = deps.engine.sendMediaMessage;
    deps.engine.sendMediaMessage = async (input) => {
      savedBeforeSend = m!.externalMessageId;
      return original(input);
    };
    expect(await new ExecuteDueWarmerSendUseCase(deps).execute(W1)).toBe('SENT');
    expect(savedBeforeSend).toBe(m!.externalMessageId);
    expect(calls.at(-1)).toBe(`media:sticker:${m!.externalMessageId}`);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('arquivo do acervo sumiu: pula sem culpar o número', async () => {
    const { world, resolve, send, sends } = setup();
    const [m] = asMedia(world);
    resolve.mockResolvedValueOnce(null as never);
    expect(await send.execute(W1)).toBe('SKIPPED');
    expect(m!.errorCode).toBe('MEDIA_UNAVAILABLE');
    expect(world.number('1').consecutiveFailures).toBe(0);
    expect(sends).toHaveLength(0);
  });

  it('mídia que a engine não aceitou não é prova de recusa do número', async () => {
    const { world, send, dispose } = setup(() => {
      throw new MessageSendFailedError('media');
    });
    const [m] = asMedia(world);
    expect(await send.execute(W1)).toBe('FAILED');
    expect(m!.errorCode).toBe('MEDIA_SEND_FAILED');
    expect(dispose).toHaveBeenCalledOnce();
  });
});

describe('ExecuteDueWarmerReadUseCase', () => {
  it('marca as vencidas das próprias sessões, uma vez, e segue após erro', async () => {
    const { world, deps, calls } = setup();
    world.addNumber('3', { worker: 'w2' });
    for (const [from, to, id] of [['1', '2', 'wa-a'], ['1', '3', 'wa-b'], ['2', '1', 'wa-c']] as const) {
      const [m] = world.openDialogue(from, to, 1);
      Object.assign(m!, { status: WarmerMessageStatus.SENT, readDueAt: NOON, inboundExternalId: id });
      world.dialogues.at(-1)!.status = WarmerDialogueStatus.DONE;
    }
    const original = deps.engine.markMessagesRead;
    deps.engine.markMessagesRead = async (input) => {
      if (input.messageIds[0] === 'wa-a') throw new Error('socket');
      return original(input);
    };
    const read = new ExecuteDueWarmerReadUseCase(deps);
    expect(await read.execute({ workerId: 'w2', now: NOON })).toBe(1);
    expect(calls).toEqual(['read:wa-b']);
    expect(await read.execute({ workerId: 'w2', now: NOON })).toBe(0);
  });
});
