import type { WarmerDailyCounters, WarmerNumberDaily } from '../entities/WarmerEntities';

/** Faixa inclusiva de dias (`AAAA-MM-DD`). */
export interface WarmerDayRange {
  from: string;
  to: string;
}

export interface IWarmerDailyRepository {
  /** Soma atômica; cria a linha do dia se não existir. */
  increment(numberId: string, dayKey: string, delta: Partial<WarmerDailyCounters>): Promise<void>;
  find(numberId: string, dayKey: string): Promise<WarmerNumberDaily | null>;
  /** Totais por número na faixa (nota de saúde). Número sem linha não aparece. */
  sumByNumber(range: WarmerDayRange, numberIds: readonly string[]): Promise<Map<string, WarmerDailyCounters>>;
  /** Totais da plataforma por dia, em ordem crescente (tendência). Dia sem linha não aparece. */
  totalsByDay(range: WarmerDayRange): Promise<({ dayKey: string } & WarmerDailyCounters)[]>;
}
