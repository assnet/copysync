import { WarmerRestrictionSignal } from '../enums/WarmerEnums';
import type { WarmerEngineSettings } from './engineSettings';

/**
 * Mensagens que não chegaram entre o número avaliado e um parceiro, na janela `windowMinutes`. "Chegou" = recebida
 * pela sessão do destinatário OU com recibo de entregue/lido (o recibo sozinho depende do aparelho estar ativo).
 * Só entra envio com o prazo (`timeouts.deliverySeconds`) vencido e cujo destinatário estava com a sessão
 * conectada: quem consulta filtra, aqui não há como distinguir.
 */
export interface UndeliveredPeer {
  peerId: string;
  undelivered: number;
  /**
   * Prova de que o problema não é do parceiro, na mesma janela e só com OUTROS números:
   * em `outbound`, mensagens que ele recebeu de outros; em `inbound`, mensagens dele entregues a outros.
   */
  deliveredWithOthers: number;
  /** Ids internos de `warmer_messages`. */
  messageIds?: readonly string[];
}

/** Um sentido na janela, com as mesmas regras de "chegou" e de filtro de `UndeliveredPeer`. */
export interface DirectionDelivery {
  senderId: string;
  recipientId: string;
  delivered: number;
  undelivered: number;
  undeliveredMessageIds: readonly string[];
}

/** O que cada chamador não mede fica de fora: a queda de sessão só informa `sessionForbidden`, por exemplo. */
export interface RestrictionObservation {
  /** A sessão caiu com "deslogado"/"proibido" enquanto o número aquecia. */
  sessionForbidden?: boolean;
  /** Recusas seguidas com código não transitório. */
  consecutiveRejections?: number;
  rejectionCodes?: readonly string[];
  rateLimitsToday?: number;
  /** Enviadas pelo número que não chegaram, por destinatário. */
  outbound?: readonly UndeliveredPeer[];
  /** Enviadas ao número que não chegaram, por remetente. */
  inbound?: readonly UndeliveredPeer[];
  /** Sem sessão conectada, não receber é esperado: `inbound` só vale com `true`. */
  sessionConnected?: boolean;
}

/** Gravada no evento: só contagens, ids de mensagem e códigos (nunca texto nem telefone). */
export type RestrictionEvidence = {
  windowMinutes?: number;
  peers?: number;
  undelivered?: number;
  messageIds?: string[];
  rateLimits?: number;
  rejections?: number;
  errorCodes?: string[];
};

export interface DetectedRestriction {
  signal: WarmerRestrictionSignal;
  evidence: RestrictionEvidence;
}

/**
 * Recorta a entrega da plataforma inteira para um número: com quem ele falha e como cada parceiro vai com os
 * demais. `stats` precisa ter todos os sentidos, não só os dele.
 */
export function deliveryPeersOf(
  numberId: string,
  stats: readonly DirectionDelivery[],
): { outbound: UndeliveredPeer[]; inbound: UndeliveredPeer[] } {
  const deliveredTo = new Map<string, number>();
  const deliveredFrom = new Map<string, number>();
  for (const s of stats) {
    if (s.senderId !== numberId) deliveredTo.set(s.recipientId, (deliveredTo.get(s.recipientId) ?? 0) + s.delivered);
    if (s.recipientId !== numberId) deliveredFrom.set(s.senderId, (deliveredFrom.get(s.senderId) ?? 0) + s.delivered);
  }
  const toPeer = (s: DirectionDelivery, peerId: string, others: ReadonlyMap<string, number>): UndeliveredPeer => ({
    peerId,
    undelivered: s.undelivered,
    deliveredWithOthers: others.get(peerId) ?? 0,
    messageIds: s.undeliveredMessageIds,
  });
  const failing = stats.filter((s) => s.undelivered > 0);
  return {
    outbound: failing.filter((s) => s.senderId === numberId).map((s) => toPeer(s, s.recipientId, deliveredTo)),
    inbound: failing.filter((s) => s.recipientId === numberId).map((s) => toPeer(s, s.senderId, deliveredFrom)),
  };
}

const MAX_EVIDENCE_ITEMS = 20;
/** Código interno ou status HTTP: descarta mensagem de erro solta, que pode trazer telefone. */
const ERROR_CODE = /^(?:[A-Z][A-Z0-9_]{0,63}|\d{3})$/;

/**
 * Parceiros que sustentam a acusação: têm falha com o número e vão bem com os demais. Um parceiro que também
 * falha com os outros é ele mesmo o suspeito e não conta.
 */
function deliveryEvidence(peers: readonly UndeliveredPeer[], windowMinutes: number) {
  const healthy = peers.filter((p) => p.undelivered > 0 && p.deliveredWithOthers > 0);
  return {
    windowMinutes,
    peers: new Set(healthy.map((p) => p.peerId)).size,
    undelivered: healthy.reduce((sum, p) => sum + p.undelivered, 0),
    messageIds: healthy.flatMap((p) => p.messageIds ?? []).slice(0, MAX_EVIDENCE_ITEMS),
  };
}

/**
 * Suspeita de restrição do número, ou `null`. Falta de entrega só acusa quem falha com vários parceiros
 * saudáveis; par isolado não acusa nenhum dos dois (fica com o disjuntor). Havendo mais de um sinal,
 * devolve o mais direto.
 */
export function detectRestriction(
  seen: RestrictionObservation,
  settings: WarmerEngineSettings['restriction'],
): DetectedRestriction | null {
  if (!settings.enabled) return null;

  if (seen.sessionForbidden) return { signal: WarmerRestrictionSignal.SESSION_FORBIDDEN, evidence: {} };

  const rejections = seen.consecutiveRejections ?? 0;
  if (rejections >= settings.sendRejections) {
    const errorCodes = [...new Set(seen.rejectionCodes)].filter((c) => ERROR_CODE.test(c)).slice(0, MAX_EVIDENCE_ITEMS);
    return { signal: WarmerRestrictionSignal.SEND_REJECTED, evidence: { rejections, errorCodes } };
  }

  const rateLimits = seen.rateLimitsToday ?? 0;
  if (rateLimits >= settings.rateLimitsPerDay) {
    return { signal: WarmerRestrictionSignal.RATE_LIMIT_REPEATED, evidence: { rateLimits } };
  }

  const outbound = deliveryEvidence(seen.outbound ?? [], settings.windowMinutes);
  if (outbound.peers >= settings.minDistinctPeers && outbound.undelivered >= settings.minUndelivered) {
    return { signal: WarmerRestrictionSignal.UNDELIVERED_OUTBOUND, evidence: outbound };
  }

  const inbound = deliveryEvidence(seen.inbound ?? [], settings.windowMinutes);
  if (seen.sessionConnected && inbound.peers >= settings.minDistinctPeers) {
    return { signal: WarmerRestrictionSignal.UNREACHABLE_INBOUND, evidence: inbound };
  }
  return null;
}
