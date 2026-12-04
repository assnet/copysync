import { serverToLocal } from '@/services/serverClock';

/** Formatos das abas Números, Trocas, Configurações e Conteúdo. */
const DATE_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const DAY = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

/** Horário do servidor no relógio de quem olha; ausente ou inválido = `null`. */
function format(formatter: Intl.DateTimeFormat, iso: string | null): string | null {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? null : formatter.format(serverToLocal(ms));
}

export const formatDateTime = (iso: string | null) => format(DATE_TIME, iso);
/** Com segundos: numa conversa as mensagens ficam a segundos uma da outra. */
export const formatTime = (iso: string | null) => format(TIME, iso);
export const formatDay = (iso: string | null) => format(DAY, iso);

export const formatCount = (n: number): string => n.toLocaleString('pt-BR');

const UNITS: [number, (n: number) => string][] = [
  [86_400, (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`],
  [3600, (n) => `${n} h`],
  [60, (n) => `${n} min`],
  [1, (n) => `${n} s`],
];

/** "45 s", "10 min", "1 h 30 min", "2 dias": a maior unidade e a seguinte. */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const first = UNITS.findIndex(([size]) => seconds >= size);
  if (first < 0) return '0 s';
  const [size, label] = UNITS[first]!;
  const next = UNITS[first + 1];
  const rest = next ? Math.floor((seconds % size) / next[0]) : 0;
  return [label(Math.floor(seconds / size)), ...(next && rest > 0 ? [next[1](rest)] : [])].join(' ');
}
