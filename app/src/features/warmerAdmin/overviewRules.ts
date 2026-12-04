import type { WarmerAdminOverview, WarmerEngineState, WarmerTrendDay } from './types';

export type EngineBanner = 'running' | 'disabled' | 'jobsDisabled' | 'outsideHours';

/** Um motivo por vez, do que mais impede para o que menos impede. */
export function engineBanner(engine: WarmerEngineState): EngineBanner {
  if (!engine.enabled) return 'disabled';
  if (!engine.jobsEnabled) return 'jobsDisabled';
  if (!engine.withinActiveHours) return 'outsideHours';
  return 'running';
}

export const attentionCount = ({ numbers }: WarmerAdminOverview) => numbers.restrictionsOpen + numbers.breakersOpen;

export const isTrendEmpty = (trend: readonly WarmerTrendDay[]) => trend.every((d) => d.sent === 0 && d.failed === 0);

/** "2026-12-03" → "03/12", sem passar por `Date`: o dia já vem no fuso certo. */
export function shortDay(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}
