import { describe, expect, it, vi } from 'vitest';
import {
  WarmerBreakerState,
  WarmerDialogueSource,
  WarmerDialogueStatus,
  WarmerMessageKind,
  WarmerMessageStatus,
  WarmerNumberStatus,
  WarmerStrategy,
} from '../../domain/enums/WarmerEnums';
import { dailyMessageCap, seededRng } from '../../domain/services/rampPolicy';
import { MAX_DIALOGUES_PER_CYCLE, PlanWarmerDialoguesUseCase } from './PlanWarmerDialoguesUseCase';
import { addSeconds, DAY, engineDeps, NIGHT, NOON, WarmerWorld } from './warmerEngineFakes';

function setup(count: number) {
  const world = new WarmerWorld();
  for (let i = 1; i <= count; i += 1) world.addNumber(String(i));
  const deps = { ...engineDeps(world, seededRng('planejador')) };
  return { world, deps, plan: (now = world.now) => new PlanWarmerDialoguesUseCase(deps).execute({ now }) };
}

const capOf = (world: WarmerWorld, id: string) =>
  dailyMessageCap({ numberId: id, dayKey: DAY, phase: world.settings.phases[0]!, healthScore: null }, world.settings.health);

describe('PlanWarmerDialoguesUseCase', () => {
  it('cria conversa com só o primeiro turno vencendo e cada número em uma por vez', async () => {
    const { world, plan } = setup(5);
    expect(await plan()).toEqual({ status: 'PLANNED', created: 2 });
    const busy = world.dialogues.flatMap((d) => [d.initiatorId, d.responderId]);
    expect(new Set(busy).size).toBe(4);
    for (const d of world.dialogues) {
      const turns = world.messages.filter((m) => m.dialogueId === d.id);
      expect(turns.map((m) => m.status)).toEqual([WarmerMessageStatus.DUE, ...turns.slice(1).map(() => WarmerMessageStatus.PLANNED)]);
      expect(turns[0]!.dueAt!.getTime()).toBeGreaterThan(NOON.getTime());
      expect(turns.every((m) => m.typingMs >= 1_000)).toBe(true);
    }
    expect(await plan()).toEqual({ status: 'IDLE', created: 0 });
  });

  it('motor desligado, fora da janela ou menos de 2 aptos não cria nada', async () => {
    const off = setup(3);
    off.world.settings.enabled = false;
    expect(await off.plan()).toEqual({ status: 'OFF', created: 0 });
    const night = setup(3);
    expect(await night.plan(NIGHT)).toEqual({ status: 'OUT_OF_WINDOW', created: 0 });
    expect(await setup(1).plan()).toEqual({ status: 'IDLE', created: 0 });
    expect(off.world.dialogues).toHaveLength(0);
  });

  it('conta sem produto, ou com falha ao ler o produto, fica fora do ciclo', async () => {
    const { world, deps, plan } = setup(4);
    world.withoutProduct.add('t-1');
    const has = deps.products.has;
    deps.products.has = async (tenantId) => {
      if (tenantId === 't-2') throw new Error('banco');
      return has(tenantId);
    };
    expect(await plan()).toMatchObject({ created: 1 });
    expect([world.dialogues[0]!.initiatorId, world.dialogues[0]!.responderId].sort()).toEqual(['3', '4']);
  });

  it('quem atingiu o teto do dia não entra e a conversa cabe no que resta dos dois', async () => {
    const { world, plan } = setup(3);
    world.settings.turnsPerDialogue = [8, 8];
    world.bump('1', DAY, { sent: capOf(world, '1') });
    world.bump('2', DAY, { sent: capOf(world, '2') - 1 });
    expect(await plan()).toMatchObject({ created: 1 });
    const perSender = (id: string) => world.messages.filter((m) => m.senderId === id).length;
    expect(perSender('1')).toBe(0);
    expect(perSender('2')).toBe(1);
    expect(perSender('3')).toBeGreaterThanOrEqual(1);
  });

  it('cota de contatos novos do dia esgotada não abre par novo', async () => {
    const { world, plan } = setup(2);
    world.bump('1', DAY, { newPartners: world.settings.phases[0]!.newPartnersPerDay });
    expect(await plan()).toEqual({ status: 'PLANNED', created: 0 });
  });

  it('disjuntor vencido vira meia-abertura com uma conversa só', async () => {
    const { world, plan } = setup(3);
    Object.assign(world.number('1'), { breakerState: WarmerBreakerState.OPEN, breakerUntil: addSeconds(NOON, -1) });
    Object.assign(world.number('2'), { breakerState: WarmerBreakerState.OPEN, breakerUntil: addSeconds(NOON, 60) });
    await plan();
    expect(world.number('1').breakerState).toBe(WarmerBreakerState.HALF_OPEN);
    await plan();
    expect(world.runningOf('1')).toHaveLength(1);
    expect(world.runningOf('2')).toHaveLength(0);
  });

  it('sem conteúdo não planeja e para o ciclo', async () => {
    const { world, deps, plan } = setup(6);
    const compose = vi.spyOn(deps.content, 'compose').mockResolvedValue(null);
    expect(await plan()).toEqual({ status: 'NO_CONTENT', created: 0 });
    expect(compose).toHaveBeenCalledOnce();
    expect(world.dialogues).toHaveLength(0);
  });

  it('roteiro maior que o sorteado sai inteiro até o máximo, e os recentes são evitados', async () => {
    const { world, deps, plan } = setup(2);
    world.settings.turnsPerDialogue = [2, 6];
    deps.dialogues.recentScriptIds = async () => ['usado'];
    const compose = vi.spyOn(deps.content, 'compose').mockImplementation(async ({ maxTurns }) => ({
      source: WarmerDialogueSource.SCRIPT,
      scriptId: 'novo',
      turns: Array.from({ length: maxTurns! }, () => ({ kind: WarmerMessageKind.TEXT, body: 'oi', mediaAssetId: null })),
    }));
    await plan();
    expect(compose.mock.calls[0]![0]).toMatchObject({ maxTurns: 6, avoidScriptIds: ['usado'] });
    expect(world.messages).toHaveLength(6);
  });

  it('falha ao ler roteiros recentes não impede a conversa', async () => {
    const { deps, plan } = setup(2);
    deps.dialogues.recentScriptIds = async () => {
      throw new Error('banco');
    };
    expect(await plan()).toMatchObject({ created: 1 });
  });

  it('número que mudou no meio do ciclo é recusado na gravação e o ciclo segue', async () => {
    const { world, deps, plan } = setup(4);
    const compose = deps.content.compose;
    let first = true;
    deps.content.compose = async (input) => {
      if (first) world.number('1').status = WarmerNumberStatus.PAUSED;
      first = false;
      return compose(input);
    };
    const { created } = await plan();
    expect(created).toBeGreaterThanOrEqual(1);
    expect(world.runningOf('1')).toHaveLength(0);
    expect(world.dialogues.every((d) => d.status === WarmerDialogueStatus.RUNNING)).toBe(true);
  });

  it('limita as conversas criadas por ciclo', async () => {
    const { plan } = setup(2 * MAX_DIALOGUES_PER_CYCLE + 6);
    expect(await plan()).toMatchObject({ created: MAX_DIALOGUES_PER_CYCLE });
    expect(await plan()).toMatchObject({ created: 3 });
  });

  it('pares da mesma conta só se a configuração permitir', async () => {
    const { world, plan } = setup(2);
    world.settings.strategy = WarmerStrategy.RING;
    for (const id of ['1', '2']) world.number(id).tenantId = 't';
    world.settings.allowSameTenantPairs = false;
    expect(await plan()).toMatchObject({ created: 0 });
    world.settings.allowSameTenantPairs = true;
    expect(await plan()).toMatchObject({ created: 1 });
  });
});
