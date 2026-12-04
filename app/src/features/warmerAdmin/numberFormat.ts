import { serverToLocal } from '@/services/serverClock';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const formatInteger = (n: number) => integer.format(n);

/** Espaço que não quebra: "82,1 %" nunca se separa no fim da linha. */
export const formatPercent = (n: number) => `${oneDecimal.format(n)} %`;

/** Até 999 inteiro; daí em diante "1,2 mil" (célula de matriz e rótulo de legenda). */
export const formatCompact = (n: number) => (n < 1000 ? integer.format(n) : `${oneDecimal.format(n / 1000)} mil`);

/** Horário do servidor no relógio de quem olha. */
export const formatServerTime = (iso: string) => time.format(serverToLocal(Date.parse(iso)));
export const formatServerDateTime = (iso: string) => dateTime.format(serverToLocal(Date.parse(iso)));

/** "1 número", "8 números": recebe o número já contado e formata. */
export const plural = (n: number, one: string, many: string) => `${formatInteger(n)} ${n === 1 ? one : many}`;
