import { logger } from '../../../../shared/logger/logger';
import type { IProductAccessReader } from '../../../tenants/domain/contracts/IProductAccessReader';
import type { IWarmerDialogueRepository } from '../../domain/contracts/IWarmerDialogueRepository';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerNumberRepository, WarmerPlannableNumber } from '../../domain/contracts/IWarmerNumberRepository';
import type { IWarmerPairRepository, WarmerPairHistory } from '../../domain/contracts/IWarmerPairRepository';
import { WarmerBreakerState, WarmerStrategy } from '../../domain/enums/WarmerEnums';
import { isWithinActiveWindow, warmerDayKey, warmerDayStart } from '../../domain/services/activeWindow';
import { nextBreaker } from '../../domain/services/circuitBreaker';
import type { WarmerEngineSettings, WarmerPhaseSettings } from '../../domain/services/engineSettings';
import { drawReplyDelayMs, drawTurns, drawTypingMs, type Rng } from '../../domain/services/humanTiming';
import { pickPartner, type PairingHistory } from '../../domain/services/pairingStrategies';
import { dailyMessageCap, rampDay, resolveRampPhase } from '../../domain/services/rampPolicy';
import type { IWarmerDialogueContent } from '../ports/IWarmerDialogueContent';
import { intoActiveWindow } from './warmerSchedule';

/** Teto por ciclo: o resto fica para o próximo e as conversas não começam todas juntas. */
export const MAX_DIALOGUES_PER_CYCLE = 10;

/** Roteiro usado por um dos dois há pouco, ou nas últimas conversas do par, não se repete. */
const SCRIPT_REPEAT_WINDOW_MS = 24 * 60 * 60_000;
const SCRIPT_REPEAT_PAIR_DIALOGUES = 5;

export interface PlanWarmerDialoguesDeps {
  numbers: Pick<IWarmerNumberRepository, 'listPlannable' | 'listActive' | 'updateBreaker'>;
  pairs: Pick<IWarmerPairRepository, 'listHistory'>;
  dialogues: Pick<IWarmerDialogueRepository, 'create' | 'recentScriptIds'>;
  content: IWarmerDialogueContent;
  /** Leitor que lança em falha (nunca o fail-open). */
  products: Pick<IProductAccessReader, 'has'>;
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  rng?: Rng;
  log?: Pick<typeof logger, 'warn'>;
}

/** `OFF` motor desligado · `OUT_OF_WINDOW` · `IDLE` menos de 2 aptos · `NO_CONTENT` nada a dizer · `PLANNED` ciclo completo. */
export interface PlanWarmerDialoguesResult {
  status: 'OFF' | 'OUT_OF_WINDOW' | 'IDLE' | 'NO_CONTENT' | 'PLANNED';
  created: number;
}

interface Candidate {
  id: string;
  tenantId: string;
  newPartnersLeft: number;
  messagesLeft: number;
  phase: WarmerPhaseSettings;
  dialoguesInitiated: number;
}

/** Um passo do planejador: forma pares entre números de todos os workers e grava as conversas, uma por vez. */
export class PlanWarmerDialoguesUseCase {
  private readonly rng: Rng;
  private readonly log: Pick<typeof logger, 'warn'>;

  constructor(private readonly deps: PlanWarmerDialoguesDeps) {
    this.rng = deps.rng ?? Math.random;
    this.log = deps.log ?? logger;
  }

  async execute({ now }: { now: Date }): Promise<PlanWarmerDialoguesResult> {
    const settings = this.deps.settings.current();
    if (!settings.enabled) return { status: 'OFF', created: 0 };
    if (!isWithinActiveWindow(now, settings.activeHours)) return { status: 'OUT_OF_WINDOW', created: 0 };

    const available = new Map((await this.candidates(settings, now)).map((c) => [c.id, c]));
    if (available.size < 2) return { status: 'IDLE', created: 0 };

    const history = byNumber(await this.deps.pairs.listHistory([...available.keys()], warmerDayStart(now)));
    const memberIds =
      settings.strategy === WarmerStrategy.RING ? (await this.deps.numbers.listActive()).map((n) => n.id) : [];

    let created = 0;
    for (const initiator of shuffle([...available.values()], this.rng)) {
      if (created >= MAX_DIALOGUES_PER_CYCLE) break;
      if (!available.has(initiator.id)) continue;
      const partnerId = pickPartner({
        strategy: settings.strategy,
        selfId: initiator.id,
        eligible: [...available.values()],
        history: history.get(initiator.id) ?? [],
        limits: settings,
        ring: { memberIds, round: initiator.dialoguesInitiated },
        rng: this.rng,
      });
      const responder = partnerId ? available.get(partnerId) : undefined;
      if (!responder) continue;

      const outcome = await this.open(initiator, responder, settings, now);
      if (outcome === 'NO_CONTENT') {
        this.log.warn({ created }, 'warmer: nenhum conteúdo disponível, nada planejado');
        return { status: 'NO_CONTENT', created };
      }
      // Recusada na gravação: um dos dois mudou no meio do ciclo e não dá para saber qual.
      available.delete(initiator.id);
      available.delete(responder.id);
      if (outcome === 'CREATED') created += 1;
    }
    return { status: 'PLANNED', created };
  }

  private async open(
    initiator: Candidate,
    responder: Candidate,
    settings: WarmerEngineSettings,
    now: Date,
  ): Promise<'CREATED' | 'REFUSED' | 'NO_CONTENT'> {
    const maxTurns = Math.min(settings.turnsPerDialogue[1], turnsThatFit(initiator.messagesLeft, responder.messagesLeft));
    const content = await this.deps.content.compose({
      turns: Math.min(drawTurns(settings, this.rng), maxTurns),
      maxTurns,
      avoidScriptIds: await this.recentScripts([initiator.id, responder.id], now),
      mediaPercent: { initiator: initiator.phase.mediaPercent, responder: responder.phase.mediaPercent },
      settings,
      now,
    });
    if (!content || content.turns.length === 0) return 'NO_CONTENT';

    const dialogue = await this.deps.dialogues.create({
      initiatorId: initiator.id,
      responderId: responder.id,
      strategy: settings.strategy,
      source: content.source,
      scriptId: content.scriptId,
      // O teto do dia vale mesmo se o conteúdo vier mais longo.
      turns: content.turns.slice(0, maxTurns).map((turn) => ({
        ...turn,
        typingMs: drawTypingMs(turn.body?.length ?? 0, settings.delays, this.rng),
      })),
      firstDueAt: intoActiveWindow(new Date(now.getTime() + drawReplyDelayMs(settings.delays, this.rng)), settings, this.rng),
      now,
      dayKey: warmerDayKey(now),
    });
    return dialogue ? 'CREATED' : 'REFUSED';
  }

  /** Só evita repetição: falha de leitura não impede a conversa. */
  private async recentScripts(numberIds: [string, string], now: Date): Promise<string[]> {
    try {
      const since = new Date(now.getTime() - SCRIPT_REPEAT_WINDOW_MS);
      return await this.deps.dialogues.recentScriptIds({ numberIds, since, lastOfPair: SCRIPT_REPEAT_PAIR_DIALOGUES });
    } catch (err) {
      this.log.warn({ err }, 'warmer: roteiros recentes não lidos, pode repetir');
      return [];
    }
  }

  /** Aptos com produto ativo, disjuntor não aberto e espaço no teto do dia. */
  private async candidates(settings: WarmerEngineSettings, now: Date): Promise<Candidate[]> {
    const dayKey = warmerDayKey(now);
    const access = new Map<string, boolean>();
    const out: Candidate[] = [];
    for (const number of await this.deps.numbers.listPlannable(now, dayKey)) {
      let allowed = access.get(number.tenantId);
      if (allowed === undefined) {
        allowed = await this.hasProduct(number.tenantId);
        access.set(number.tenantId, allowed);
      }
      if (!allowed) continue;

      const phase = resolveRampPhase(rampDay(number, dayKey), settings.phases).settings;
      const cap = dailyMessageCap({ numberId: number.id, dayKey, phase, healthScore: number.healthScore }, settings.health);
      const messagesLeft = cap - number.today.sent;
      if (messagesLeft < 1 || !(await this.breakerAllows(number, settings, now))) continue;
      out.push({
        id: number.id,
        tenantId: number.tenantId,
        newPartnersLeft: phase.newPartnersPerDay - number.today.newPartners,
        messagesLeft,
        phase,
        dialoguesInitiated: number.dialoguesInitiated,
      });
    }
    return out;
  }

  /** Falha de leitura = conta fora do ciclo. */
  private async hasProduct(tenantId: string): Promise<boolean> {
    try {
      return await this.deps.products.has(tenantId, 'WARMER');
    } catch (err) {
      this.log.warn({ err, tenantId }, 'warmer: acesso ao produto não lido, conta fora do ciclo');
      return false;
    }
  }

  /** Prazo vencido vira meia-abertura aqui; a conversa de teste é a única porque o número só entra em uma por vez. */
  private async breakerAllows(number: WarmerPlannableNumber, settings: WarmerEngineSettings, now: Date): Promise<boolean> {
    if (number.breakerState !== WarmerBreakerState.OPEN) return true;
    const outcome = await this.deps.numbers.updateBreaker(number.id, now, (b) => nextBreaker(b, { type: 'TICK' }, now, settings.breaker));
    return outcome !== null && outcome.number.breakerState !== WarmerBreakerState.OPEN;
  }
}

/** O iniciador envia os turnos pares (metade para cima) e o outro lado a metade para baixo. */
function turnsThatFit(initiatorLeft: number, responderLeft: number): number {
  return Math.min(2 * initiatorLeft, 2 * responderLeft + 1);
}

function byNumber(pairs: readonly WarmerPairHistory[]): Map<string, PairingHistory[]> {
  const out = new Map<string, PairingHistory[]>();
  const add = (selfId: string, partnerId: string, { dialogues, dialoguesToday, lastDialogueAt }: WarmerPairHistory) => {
    out.set(selfId, [...(out.get(selfId) ?? []), { partnerId, dialogues, dialoguesToday, lastDialogueAt }]);
  };
  for (const pair of pairs) {
    add(pair.lowNumberId, pair.highNumberId, pair);
    add(pair.highNumberId, pair.lowNumberId, pair);
  }
  return out;
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}
