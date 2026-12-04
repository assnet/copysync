import { WarmerStrategy } from '../enums/WarmerEnums';
import type { WarmerEngineSettings } from './engineSettings';
import type { Rng } from './humanTiming';

/** Número que pode entrar em conversa agora. */
export interface PairingNumber {
  id: string;
  tenantId: string;
  /** Contatos novos que ainda cabem hoje na fase dele (`newPartnersPerDay` − feitos). */
  newPartnersLeft: number;
}

/**
 * Histórico de quem inicia com um parceiro; sem linha = par novo. Conta conversas iniciadas pelos dois lados,
 * inclusive as abortadas: senão um parceiro que nunca responde seria sempre "par novo" e escolhido de novo.
 */
export interface PairingHistory {
  partnerId: string;
  dialogues: number;
  dialoguesToday: number;
  lastDialogueAt: Date | null;
}

export interface PickPartnerInput {
  strategy: WarmerStrategy;
  selfId: string;
  /** Todos os elegíveis agora, incluindo `selfId`. */
  eligible: readonly PairingNumber[];
  history: readonly PairingHistory[];
  limits: Pick<WarmerEngineSettings, 'allowSameTenantPairs' | 'maxDialoguesPerPairPerDay'>;
  /** Obrigatório em `RING`; as outras estratégias ignoram. */
  ring: RingPosition | null;
  rng: Rng;
}

export interface RingPosition {
  /**
   * Todos os números ativos, e não só os elegíveis: a elegibilidade muda a cada ciclo (conversa em andamento,
   * teto do dia) e embaralharia o anel. A ordem recebida não importa.
   */
  memberIds: readonly string[];
  /**
   * Conversas que `selfId` já iniciou na vida (`WarmerNumber.dialoguesInitiated`). Cada conversa anda uma posição,
   * então N−1 conversas seguidas passam por todos os outros; entrada ou saída de número só muda o ponto de
   * partida da volta seguinte.
   */
  round: number;
}

const AFFINITY_CIRCLE = 5;
const AFFINITY_NEW_PARTNER_CHANCE = 0.2;

const pickOne = <T>(items: readonly T[], rng: Rng): T | null => items[Math.floor(rng() * items.length)] ?? null;

/**
 * Ordem de tentativa no anel: o alvo da rodada primeiro (A→B→C→…→A, com deslocamento 1 a N−1) e depois os
 * deslocamentos seguintes, para quando o alvo não pode conversar agora.
 */
export function ringOrder(selfId: string, ring: RingPosition): string[] {
  const ids = [...new Set([...ring.memberIds, selfId])].sort();
  const position = ids.indexOf(selfId);
  const others = ids.length - 1;
  return Array.from({ length: others }, (_, i) => {
    const offset = 1 + ((ring.round + i) % others);
    return ids[(position + offset) % ids.length]!;
  });
}

/** Par nunca feito primeiro; depois o que está há mais tempo sem conversar. */
function pickCoverage(allowed: readonly PairingNumber[], known: ReadonlyMap<string, PairingHistory>, rng: Rng) {
  const lastAt = (n: PairingNumber) => known.get(n.id)?.lastDialogueAt?.getTime() ?? Number.NEGATIVE_INFINITY;
  const oldest = Math.min(...allowed.map(lastAt));
  return pickOne(allowed.filter((n) => lastAt(n) === oldest), rng);
}

/** Poucos contatos frequentes, com peso pelo histórico, e um contato novo de vez em quando. */
function pickAffinity(allowed: readonly PairingNumber[], known: ReadonlyMap<string, PairingHistory>, rng: Rng) {
  const strangers = allowed.filter((n) => !known.has(n.id));
  const circle = allowed
    .filter((n) => known.has(n.id))
    .sort((a, b) => known.get(b.id)!.dialogues - known.get(a.id)!.dialogues || (a.id < b.id ? -1 : 1))
    .slice(0, AFFINITY_CIRCLE);

  if (circle.length === 0 || (strangers.length > 0 && rng() < AFFINITY_NEW_PARTNER_CHANCE)) return pickOne(strangers, rng);

  const weight = (n: PairingNumber) => Math.max(1, known.get(n.id)!.dialogues);
  let ticket = rng() * circle.reduce((sum, n) => sum + weight(n), 0);
  for (const n of circle) {
    ticket -= weight(n);
    if (ticket < 0) return n;
  }
  return circle[0]!;
}

/** Parceiro de `selfId` para a próxima conversa, ou `null` quando ninguém pode conversar com ele agora. */
export function pickPartner(input: PickPartnerInput): string | null {
  const { eligible, selfId, limits, rng } = input;
  const self = eligible.find((n) => n.id === selfId);
  if (!self) return null;

  const known = new Map(input.history.map((h) => [h.partnerId, h]));
  const allowed = eligible.filter((n) => {
    if (n.id === selfId) return false;
    if (!limits.allowSameTenantPairs && n.tenantId === self.tenantId) return false;
    const pair = known.get(n.id);
    if (pair) return pair.dialoguesToday < limits.maxDialoguesPerPairPerDay;
    // Par novo gasta a cota dos dois lados.
    return self.newPartnersLeft > 0 && n.newPartnersLeft > 0;
  });
  if (allowed.length === 0) return null;

  switch (input.strategy) {
    case WarmerStrategy.RING: {
      if (!input.ring) throw new Error('RING exige a posição no anel');
      const allowedIds = new Set(allowed.map((n) => n.id));
      return ringOrder(selfId, input.ring).find((id) => allowedIds.has(id)) ?? null;
    }
    case WarmerStrategy.COVERAGE:
      return pickCoverage(allowed, known, rng)?.id ?? null;
    case WarmerStrategy.AFFINITY:
      return pickAffinity(allowed, known, rng)?.id ?? null;
  }
}
