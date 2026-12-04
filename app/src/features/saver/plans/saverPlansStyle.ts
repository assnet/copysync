import { keyframes, type Theme } from '@mui/material';

/**
 * Identidade da vitrine do Saver: verde-azulado de agenda (contato guardado) indo ao azul do arquivo pronto.
 * Fica longe do `primary`/`secondary` de Afiliados, do calor do Aquecedor e do verde de "Seu plano".
 * Texto sobre o papel e texto sobre o gradiente têm 4,5:1 nos dois modos; cor nunca é o único sinal.
 */
const KEEP_STOPS = {
  light: ['#0f766e', '#0e7490', '#0369a1'],
  dark: ['#2dd4bf', '#22d3ee', '#38bdf8'],
} as const;

/** Cor de cada etapa: 0 = grupos, 1 = contatos salvos, 2 = arquivo. */
export function keepAt(theme: Theme, step: 0 | 1 | 2): string {
  return KEEP_STOPS[theme.palette.mode][step];
}

export function keepStops(theme: Theme): readonly string[] {
  return KEEP_STOPS[theme.palette.mode];
}

/** Texto e ícone na cor do produto sobre o papel. */
export function keepText(theme: Theme): string {
  return KEEP_STOPS[theme.palette.mode][0];
}

/** Texto sobre a cor do produto: claro no modo claro, escuro no modo escuro (paradas claras). */
export function onKeep(theme: Theme): string {
  return theme.palette.mode === 'dark' ? '#06201d' : '#ffffff';
}

/** Fundo de ação em destaque (botão, opção selecionada, selo). */
export function keepCta(theme: Theme): string {
  const [from, to] = KEEP_STOPS[theme.palette.mode];
  return `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
}

/** Contato indo de uma etapa à outra (o pai define `--travel`). Só `transform`/`opacity`. */
export const contactTravel = keyframes({
  '0%': { opacity: 0, transform: 'translateX(0)' },
  '15%, 80%': { opacity: 1 },
  '100%': { opacity: 0, transform: 'translateX(var(--travel))' },
});
