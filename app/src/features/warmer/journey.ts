import { isWarmingOn, statusKeyOf, type WarmerStatusKey } from './rules';
import { warmerStrings } from './strings';
import type { WarmerPlan, WarmerPlanPhase, WarmerSessionItem, WarmerSlots } from './types';

const t = warmerStrings.journey;

export interface JourneySegment {
  phase: number;
  fromDay: number;
  untilDay: number;
  /** Peso do trecho na trilha. */
  days: number;
  /** 0 a 1: quanto do trecho já foi percorrido, contando o dia de hoje. */
  fill: number;
  current: boolean;
}

export interface WarmerJourney {
  day: number;
  /** Fase calculada pelo dia, na mesma régua da API. */
  phase: number;
  phaseCount: number;
  /** Dias das fases de subida; a manutenção começa no dia seguinte. 0 = o plano só tem manutenção. */
  rampDays: number;
  inMaintenance: boolean;
  /** Fases de subida; a manutenção é o marco final, fora da lista. */
  segments: JourneySegment[];
  /** null na manutenção. */
  daysToNextPhase: number | null;
  nextIsMaintenance: boolean;
  /** 0 a 100 do caminho até a manutenção. */
  percent: number;
}

/** O plano precisa ser contínuo desde o dia 1 e terminar na fase sem fim; senão a tela mostra só dia e fase. */
export function isValidPlan(plan: WarmerPlan | null | undefined): plan is WarmerPlan {
  const phases = plan?.phases;
  if (!Array.isArray(phases) || phases.length === 0) return false;
  let expected = 1;
  return phases.every((p: WarmerPlanPhase, i) => {
    const last = i === phases.length - 1;
    if (!Number.isInteger(p.fromDay) || p.fromDay !== expected) return false;
    if (last) return p.untilDay === null;
    if (typeof p.untilDay !== 'number' || !Number.isInteger(p.untilDay) || p.untilDay < p.fromDay) return false;
    expected = p.untilDay + 1;
    return true;
  });
}

export function buildJourney(plan: WarmerPlan | null | undefined, rawDay: number): WarmerJourney | null {
  if (!isValidPlan(plan)) return null;
  const day = Math.max(1, Math.floor(rawDay) || 1);
  const { phases } = plan;
  const maintenance = phases[phases.length - 1]!;
  const rampDays = maintenance.fromDay - 1;
  const inMaintenance = day >= maintenance.fromDay;
  const segments = phases.slice(0, -1).map((p): JourneySegment => {
    const untilDay = p.untilDay as number;
    const days = untilDay - p.fromDay + 1;
    const done = Math.min(Math.max(day - p.fromDay + 1, 0), days);
    return { phase: p.phase, fromDay: p.fromDay, untilDay, days, fill: done / days, current: day >= p.fromDay && day <= untilDay };
  });
  const current = segments.find((s) => s.current);
  return {
    day,
    phase: current?.phase ?? maintenance.phase,
    phaseCount: phases.length,
    rampDays,
    inMaintenance,
    segments,
    daysToNextPhase: current ? current.untilDay - day + 1 : null,
    nextIsMaintenance: current ? current.phase === segments[segments.length - 1]!.phase : false,
    percent: inMaintenance || rampDays === 0 ? 100 : Math.round((day / rampDays) * 100),
  };
}

export interface JourneyTexts {
  headline: string;
  /** Complemento do título ("até a manutenção"); vazio na manutenção. */
  headlineSuffix: string;
  phase: string;
  /** O que vem a seguir, ou por que a contagem está parada. */
  next: string;
  /** Dia e fase para o leitor de tela (`aria-valuetext`); `next` já é um parágrafo na tela. */
  spoken: string;
}

/** `moving` = o número está conversando; parado, a contagem dos dias não anda. */
export function describeJourney(j: WarmerJourney, moving: boolean): JourneyTexts {
  const headline = j.inMaintenance ? t.maintenanceHeadline : t.dayOf(j.day, j.rampDays);
  const headlineSuffix = j.inMaintenance ? '' : t.untilMaintenance;
  const phase = j.inMaintenance ? t.maintenanceDay(j.day) : t.phaseOf(j.phase, j.phaseCount);
  let next: string;
  if (!moving) next = t.stopped;
  else if (j.inMaintenance) next = t.maintenanceNext;
  else if (j.nextIsMaintenance) next = t.maintenanceIn(j.daysToNextPhase ?? 0);
  else next = t.nextPhaseIn(j.phase + 1, j.daysToNextPhase ?? 0);
  return { headline, headlineSuffix, phase, next, spoken: `${`${headline} ${headlineSuffix}`.trim()}. ${phase}.` };
}

/** Faixa de dias de uma fase, para a legenda. */
export function phaseRangeText(phase: Pick<WarmerPlanPhase, 'phase' | 'fromDay' | 'untilDay'>): string {
  if (phase.untilDay === null) return t.maintenanceRange(phase.fromDay);
  return phase.fromDay === phase.untilDay ? t.phaseRangeSingle(phase.phase, phase.fromDay) : t.phaseRange(phase.phase, phase.fromDay, phase.untilDay);
}

const NEEDS_ATTENTION: readonly WarmerStatusKey[] = [
  'DISCONNECTED', 'PHONE_CHANGED', 'RESTRICTED', 'PAUSED_PROTECTION', 'PAUSED_PLAN_LIMIT', 'PAUSED_ADMIN',
];

export interface AccountProgress {
  /** Números no aquecimento, ligados ou não. */
  enrolled: number;
  warming: number;
  /** Dos que estão aquecendo, quantos já chegaram à manutenção. */
  inMaintenance: number;
  /** Ligados, mas à espera (janela, descanso): voltam sozinhos. */
  resting: number;
  attention: number;
}

export function accountProgress(sessions: readonly WarmerSessionItem[], plan: WarmerPlan | null | undefined): AccountProgress {
  const out: AccountProgress = { enrolled: 0, warming: 0, inMaintenance: 0, resting: 0, attention: 0 };
  for (const item of sessions) {
    if (!item.number) continue;
    out.enrolled += 1;
    const status = statusKeyOf(item);
    if (status === 'WARMING') {
      out.warming += 1;
      if (buildJourney(plan, item.number.day)?.inMaintenance) out.inMaintenance += 1;
    } else if (status === 'WAITING' || status === 'PROTECTED') out.resting += 1;
    if (NEEDS_ATTENTION.includes(status)) out.attention += 1;
  }
  return out;
}

/** Uma ou duas frases sobre o andamento da conta. Só estado dos números: nunca volume (WARM-16). */
export function accountSummaryText(p: AccountProgress): string {
  const s = warmerStrings.summary;
  let main: string;
  if (p.enrolled === 0) main = s.none;
  else if (p.warming > 0) {
    main = p.inMaintenance === p.warming ? s.allMaintenance(p.warming) : s.warming(p.warming);
    if (p.inMaintenance > 0 && p.inMaintenance < p.warming) main += ` ${s.someMaintenance(p.inMaintenance)}`;
  } else if (p.resting > 0) main = s.resting;
  else main = s.allStopped;
  return p.attention > 0 ? `${main} ${s.attention(p.attention)}` : main;
}

export type SlotCell = 'hot' | 'held' | 'free';

/** Acima disso os marcadores não cabem numa linha legível: a tela usa só o texto. */
export const MAX_SLOT_CELLS = 20;

/** Uma célula por vaga: aquecendo, ocupada sem aquecer e livre. Acima do limite, só as do plano. */
export function slotCells({ used, limit }: WarmerSlots, sessions: readonly WarmerSessionItem[]): SlotCell[] {
  const total = Math.max(0, Math.min(limit, MAX_SLOT_CELLS));
  const taken = Math.min(Math.max(0, used), total);
  const hot = Math.min(taken, sessions.filter((s) => isWarmingOn(s.number) && s.number?.state === 'WARMING').length);
  return Array.from({ length: total }, (_, i): SlotCell => (i < hot ? 'hot' : i < taken ? 'held' : 'free'));
}
