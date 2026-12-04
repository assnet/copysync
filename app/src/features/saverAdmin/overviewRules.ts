import type { SaverAdminOverview, SaverExportDay, SaverExtractionDay } from './adminTypes';

export type SaverEngineBanner = 'running' | 'paused' | 'jobsDisabled';

/** Um motivo por vez: sem as tarefas no ambiente nada roda, com ou sem pausa. */
export function engineBanner(engine: SaverAdminOverview['engine']): SaverEngineBanner {
  if (!engine.workerEnabled) return 'jobsDisabled';
  if (engine.extractionPaused) return 'paused';
  return 'running';
}

export interface ExtractionSeries {
  day: string;
  done: number;
  partial: number;
  failed: number;
  /** Na fila, em andamento ou canceladas. */
  other: number;
  total: number;
}

export const toExtractionSeries = (days: readonly SaverExtractionDay[]): ExtractionSeries[] =>
  days.map(({ day, total, byStatus }) => ({
    day,
    total,
    done: byStatus.DONE,
    partial: byStatus.PARTIAL,
    failed: byStatus.FAILED,
    other: byStatus.QUEUED + byStatus.RUNNING + byStatus.CANCELLED,
  }));

export const isTrendEmpty = (days: readonly SaverExtractionDay[]) => days.every((d) => d.total === 0);

/** Só os dias com exportação, do mais recente para o mais antigo. */
export const exportDays = (days: readonly SaverExportDay[]): SaverExportDay[] =>
  days.filter((d) => d.tenant + d.platform > 0).reverse();

/** "2026-12-03" → "03/12", sem passar por `Date`: o dia já vem no fuso certo. */
export function shortDay(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}
