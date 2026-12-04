import { describe, expect, it } from 'vitest';
import { WarmerBreakerState, WarmerDialogueStatus, WarmerMessageStatus } from '../../domain/enums/WarmerEnums';
import { isWithinActiveWindow } from '../../domain/services/activeWindow';
import { RecordWarmerInboundUseCase } from './RecordWarmerInboundUseCase';
import { RecordWarmerReceiptUseCase } from './RecordWarmerReceiptUseCase';
import { addSeconds, engineDeps, NOON, WarmerWorld } from './warmerEngineFakes';

function setup(turns = 2) {
  const world = new WarmerWorld();
  world.addNumber('1');
  world.addNumber('2');
  const messages = world.openDialogue('1', '2', turns, { status: WarmerMessageStatus.SENT, externalMessageId: 'wa-1', sentAt: NOON });
  const deps = engineDeps(world);
  const inbound = new RecordWarmerInboundUseCase(deps);
  const receipt = new RecordWarmerReceiptUseCase(deps);
  const event = { sessionId: 's-2', from: world.number('1').phone, body: 'turno 0', externalMessageId: 'wa-1', now: NOON };
  return { world, messages, inbound, receipt, event };
}

describe('RecordWarmerInboundUseCase', () => {
  it('confirma o recebimento e agenda a resposta depois da leitura', async () => {
    const { world, messages, inbound, event } = setup();

    expect(await inbound.execute(event)).toBe('SCHEDULED');

    const [first, second] = messages;
    expect(first!.receivedAt).toEqual(NOON);
    expect(first!.readDueAt!.getTime()).toBeGreaterThan(NOON.getTime());
    expect(second!.status).toBe(WarmerMessageStatus.DUE);
    expect(second!.dueAt!.getTime()).toBeGreaterThan(first!.readDueAt!.getTime());
    expect(world.day('1').delivered).toBe(1);
    expect(world.day('2').received).toBe(1);
  });

  it('evento repetido não agenda de novo nem soma no diário', async () => {
    const { world, messages, inbound, event } = setup();
    await inbound.execute(event);
    const dueAt = messages[1]!.dueAt;

    expect(await inbound.execute({ ...event, now: addSeconds(NOON, 30) })).toBe('DUPLICATE');

    expect(messages[1]!.dueAt).toEqual(dueAt);
    expect(world.day('1').delivered).toBe(1);
    expect(world.day('2').received).toBe(1);
  });

  it('ignora quem está fora do conjunto, eco próprio e grupo', async () => {
    const { world, inbound, event } = setup();
    expect(await inbound.execute({ ...event, from: '5511888887777' })).toBe('IGNORED');
    expect(await inbound.execute({ ...event, fromMe: true })).toBe('IGNORED');
    expect(await inbound.execute({ ...event, isGroup: true })).toBe('IGNORED');
    expect(world.day('2').received).toBe(0);
  });

  it('último turno recebido conclui a conversa, dá descanso aos dois e fecha a meia-abertura', async () => {
    const { world, inbound, event } = setup(1);
    world.number('1').breakerState = WarmerBreakerState.HALF_OPEN;

    expect(await inbound.execute(event)).toBe('FINISHED');

    expect(world.dialogues[0]!.status).toBe(WarmerDialogueStatus.DONE);
    expect(world.number('1').breakerState).toBe(WarmerBreakerState.CLOSED);
    for (const id of ['1', '2']) expect(world.number(id).nextPlanAt!.getTime()).toBeGreaterThanOrEqual(addSeconds(NOON, 12 * 60).getTime());
  });

  it('resposta que cairia depois do fim da janela fica para a próxima abertura', async () => {
    const { world, messages, inbound, event } = setup();
    const almostClosing = new Date('2026-12-08T00:59:50.000Z'); // 21:59:50 em Brasília

    await inbound.execute({ ...event, now: almostClosing });

    expect(isWithinActiveWindow(messages[1]!.dueAt!, world.settings.activeHours)).toBe(true);
    expect(messages[1]!.dueAt!.getTime()).toBeGreaterThan(new Date('2026-12-08T11:00:00.000Z').getTime());
  });
});

describe('RecordWarmerReceiptUseCase', () => {
  const delivered = { sessionId: 's-1', messageId: 'wa-1', kind: 'DELIVERED', now: NOON } as const;

  it('recibo antes do recebimento: a entrega conta uma vez', async () => {
    const { world, inbound, receipt, event } = setup();
    expect(await receipt.execute(delivered)).toBe(true);
    await inbound.execute(event);
    expect(world.day('1').delivered).toBe(1);
  });

  it('recebimento antes do recibo: a entrega conta uma vez, e a leitura também', async () => {
    const { world, inbound, receipt, event } = setup();
    await inbound.execute(event);
    expect(await receipt.execute(delivered)).toBe(false);
    expect(await receipt.execute({ ...delivered, kind: 'READ' })).toBe(true);
    expect(await receipt.execute({ ...delivered, kind: 'READ' })).toBe(false);
    expect(world.day('1')).toMatchObject({ delivered: 1, read: 1 });
  });

  it('mensagem que não é do motor não muda nada', async () => {
    const { world, receipt } = setup();
    expect(await receipt.execute({ ...delivered, messageId: 'outra' })).toBe(false);
    expect(world.day('1').delivered).toBe(0);
  });
});
