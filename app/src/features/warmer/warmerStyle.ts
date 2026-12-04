import { alpha, keyframes, type Theme } from '@mui/material';

/**
 * Linguagem visual do Aquecedor ("frio → quente"). Trilha percorrida em âmbar → laranja → vermelho;
 * o que falta e o que está parado ficam em tom frio do tema. Cor nunca é o único sinal: sempre há
 * ícone e texto ao lado. Só `transform`/`opacity` animam.
 */
export const REDUCED_MOTION = '@media (prefers-reduced-motion: reduce)';

/** Paradas com contraste ≥ 3:1 contra o papel em cada modo (elemento gráfico, WCAG 1.4.11). */
const HEAT_STOPS = {
  light: ['#c2700a', '#e2570c', '#d12f2f'],
  dark: ['#fbbf24', '#fb923c', '#f87171'],
} as const;

function lerpHex(a: string, b: string, k: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** Cor do calor em `at` (0 = começo da trilha, 1 = manutenção). */
export function heatAt(theme: Theme, at: number): string {
  const stops = HEAT_STOPS[theme.palette.mode];
  const x = Math.min(1, Math.max(0, at)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return lerpHex(stops[i]!, stops[i + 1]!, x - i);
}

export function heatGradient(theme: Theme, from: number, to: number): string {
  return `linear-gradient(90deg, ${heatAt(theme, from)}, ${heatAt(theme, to)})`;
}

/** Ícone sobre a cor quente: claro no modo claro, escuro no modo escuro (paradas claras). */
export function onHeat(theme: Theme): string {
  return theme.palette.mode === 'dark' ? '#1c1206' : '#ffffff';
}

/** Fundo de ação em destaque (botão, opção selecionada): só paradas com 4,5:1 contra o texto de `onHeat`. */
export function heatCta(theme: Theme): string {
  const [from, to] = theme.palette.mode === 'dark' ? [0, 0.6] : [0.5, 1];
  return `linear-gradient(135deg, ${heatAt(theme, from)} 0%, ${heatAt(theme, to)} 100%)`;
}

/** Texto e ícone na cor do calor sobre o papel (4,5:1 nos dois modos). */
export function heatText(theme: Theme): string {
  return theme.palette.mode === 'dark' ? '#fbbf24' : '#b0440a';
}

/** Trecho ainda não percorrido. */
export function trackColor(theme: Theme): string {
  return alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.14 : 0.1);
}

/** Trecho percorrido de um número parado: frio, mas ainda legível como progresso. */
export function coldFill(theme: Theme): string {
  return alpha(theme.palette.text.secondary, theme.palette.mode === 'dark' ? 0.7 : 0.62);
}

/** Brilho morno no canto do cartão de quem está aquecendo. */
export function warmWash(theme: Theme, at: number): string {
  const k = theme.palette.mode === 'dark' ? 0.2 : 0.14;
  return `radial-gradient(120% 90% at 0% 0%, ${alpha(heatAt(theme, at), k)} 0%, transparent 62%)`;
}

export const growIn = keyframes({ from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } });
export const popIn = keyframes({ from: { opacity: 0, transform: 'scale(0.4)' }, to: { opacity: 1, transform: 'scale(1)' } });
export const haloPulse = keyframes({
  '0%': { opacity: 0.55, transform: 'scale(1)' },
  '70%, 100%': { opacity: 0, transform: 'scale(2.1)' },
});
/** Chama: balanço curto e irregular, sem sair do lugar. */
export const flicker = keyframes({
  '0%, 100%': { transform: 'scale(1) rotate(0deg)' },
  '30%': { transform: 'scale(1.1, 1.16) rotate(-4deg)' },
  '55%': { transform: 'scale(0.96, 1.04) rotate(3deg)' },
  '80%': { transform: 'scale(1.06, 1.12) rotate(-2deg)' },
});
/** Sinal que corre de um ponto ao outro (o pai define a largura do trilho). */
export const travel = keyframes({
  '0%': { opacity: 0, transform: 'translateX(0)' },
  '15%, 85%': { opacity: 1 },
  '100%': { opacity: 0, transform: 'translateX(var(--travel, 40px))' },
});
