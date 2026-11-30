/**
 * Regras da marca d'água própria das ofertas (spec IMG-06/07/14): funções puras, sem banco.
 *
 * Como `storefrontRules.ts`, devolvem resultado discriminado (ok | invalid) em vez de lançar: o
 * domínio não depende de erro HTTP; o use case traduz.
 */

export const OFFER_WATERMARK_KINDS = ['IMAGE', 'TEXT', 'COMBINED'] as const;
/** `IMAGE` usa o logo, `TEXT` usa o texto, `COMBINED` desenha logo + nome num bloco só (estilo em `layout`). */
export type OfferWatermarkKind = (typeof OFFER_WATERMARK_KINDS)[number];

/**
 * Estilo do bloco `COMBINED` (coluna `layout`; ignorada nos outros tipos):
 * `CREST` brasão (logo em cima, nome centralizado abaixo), `TAG` etiqueta (logo em círculo com anel
 * branco + nome à direita), `PILL` cápsula (fundo escuro arredondado, logo em círculo + nome).
 */
export const OFFER_WATERMARK_COMBINED_LAYOUTS = ['CREST', 'TAG', 'PILL'] as const;
export type OfferWatermarkCombinedLayout = (typeof OFFER_WATERMARK_COMBINED_LAYOUTS)[number];

export const OFFER_WATERMARK_POSITIONS = ['TOP_LEFT', 'TOP_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_RIGHT', 'CENTER'] as const;
export type OfferWatermarkPosition = (typeof OFFER_WATERMARK_POSITIONS)[number];

export const OFFER_WATERMARK_SIZES = ['SMALL', 'MEDIUM', 'LARGE'] as const;
export type OfferWatermarkSize = (typeof OFFER_WATERMARK_SIZES)[number];

/** Padrões do schema (`OfferWatermark` no Prisma). */
export const OFFER_WATERMARK_DEFAULTS = {
  kind: 'IMAGE' as OfferWatermarkKind,
  layout: 'TAG' as OfferWatermarkCombinedLayout,
  enabled: false,
  position: 'BOTTOM_RIGHT' as OfferWatermarkPosition,
  size: 'MEDIUM' as OfferWatermarkSize,
  opacity: 80,
} as const;

/** Opacidade em %, inteira. */
export const OFFER_WATERMARK_OPACITY_MIN = 20;
export const OFFER_WATERMARK_OPACITY_MAX = 100;

/** Texto da marca: uma linha, contado em caracteres (code points, como o `VARCHAR(32)`). */
export const OFFER_WATERMARK_TEXT_MIN_LENGTH = 1;
export const OFFER_WATERMARK_TEXT_MAX_LENGTH = 32;

/** Logo enviado: validado pelo conteúdo (não pelo mime), normalizado para PNG com lado maior ≤ 512 px. */
export const OFFER_WATERMARK_LOGO_FORMATS = ['png', 'webp'] as const;
export const OFFER_WATERMARK_LOGO_MAX_BYTES = 1024 * 1024;
export const OFFER_WATERMARK_LOGO_MIN_SIDE = 100;
export const OFFER_WATERMARK_LOGO_NORMALIZED_MAX_SIDE = 512;

/** Largura da marca como fração do lado menor da foto. */
export const OFFER_WATERMARK_SIZE_RATIO: Readonly<Record<OfferWatermarkSize, number>> = {
  SMALL: 0.15,
  MEDIUM: 0.22,
  LARGE: 0.3,
};
/**
 * Marca de texto: altura das letras desenhadas (tinta, sem sombra) como fração do lado menor da foto. A
 * largura acompanha a frase, então medir pela largura (como o logo) deixava frase longa minúscula.
 */
export const OFFER_WATERMARK_TEXT_HEIGHT_RATIO: Readonly<Record<OfferWatermarkSize, number>> = {
  SMALL: 0.05,
  MEDIUM: 0.07,
  LARGE: 0.09,
};
/**
 * Bloco `COMBINED` (logo + nome): ALTURA do bloco (sem sombra) como fração do lado menor da foto, por
 * estilo. A largura sai da composição e é limitada pela área útil (foto − 2 margens), como as outras.
 * O painel espelha estes números na prévia.
 */
export const OFFER_WATERMARK_COMBINED_HEIGHT_RATIO: Readonly<
  Record<OfferWatermarkCombinedLayout, Readonly<Record<OfferWatermarkSize, number>>>
> = {
  CREST: { SMALL: 0.12, MEDIUM: 0.16, LARGE: 0.2 },
  TAG: { SMALL: 0.07, MEDIUM: 0.09, LARGE: 0.11 },
  PILL: { SMALL: 0.07, MEDIUM: 0.09, LARGE: 0.11 },
};

/**
 * Proporções internas do bloco `COMBINED`, frações da ALTURA do bloco (H). "Texto" = altura das letras
 * desenhadas (tinta, sem sombra), como na marca `TEXT`. Ver `computeCombinedWatermarkGeometry`.
 * - CREST: logo num quadrado de 0.62·H (logo inteiro, `contain`), espaço 0.06·H, texto 0.32·H, ambos centralizados.
 * - TAG: logo em círculo de diâmetro H (recorte `cover`) com anel branco de 0.04·H, espaço 0.25·H, texto 0.55·H centralizado na vertical.
 * - PILL: pílula de altura H, raio H/2, fundo preto 55 %; logo em círculo de 0.76·H a 0.12·H da borda
 *   esquerda, espaço 0.2·H, texto 0.45·H centralizado na vertical, 0.5·H de folga à direita; sem sombra.
 */
export const OFFER_WATERMARK_COMBINED_PROPORTIONS = {
  CREST: { logo: 0.62, gap: 0.06, text: 0.32 },
  TAG: { logo: 1, ring: 0.04, gap: 0.25, text: 0.55 },
  PILL: { logo: 0.76, inset: 0.12, gap: 0.2, text: 0.45, paddingRight: 0.5, backgroundAlpha: 0.55 },
} as const;

/** Margem até a borda, fração do lado menor da foto. */
export const OFFER_WATERMARK_MARGIN_RATIO = 0.04;

export type RuleResult<T> = { kind: 'ok'; value: T } | { kind: 'invalid' };

const ok = <T>(value: T): RuleResult<T> => ({ kind: 'ok', value });
const INVALID = { kind: 'invalid' } as const;

export function validateWatermarkOpacity(raw: number): RuleResult<number> {
  return Number.isInteger(raw) && raw >= OFFER_WATERMARK_OPACITY_MIN && raw <= OFFER_WATERMARK_OPACITY_MAX
    ? ok(raw)
    : INVALID;
}

/** Quebra de linha (inclusive U+2028/U+2029) em qualquer ponto, mesmo nas pontas, recusa o texto. */
const LINE_BREAK = /[\r\n\u2028\u2029]/;
/** Caractere de controle (tab, NUL…) recusado. */
const CONTROL = /\p{Cc}/u;

/** Texto da marca: trim, uma linha, sem caractere de controle, 1–32 caracteres. */
export function validateWatermarkText(raw: string): RuleResult<string> {
  if (LINE_BREAK.test(raw)) return INVALID;
  const value = raw.trim();
  if (CONTROL.test(value)) return INVALID;
  const length = [...value].length;
  return length >= OFFER_WATERMARK_TEXT_MIN_LENGTH && length <= OFFER_WATERMARK_TEXT_MAX_LENGTH ? ok(value) : INVALID;
}

export function isWatermarkKind(raw: unknown): raw is OfferWatermarkKind {
  return (OFFER_WATERMARK_KINDS as readonly unknown[]).includes(raw);
}

export function isWatermarkCombinedLayout(raw: unknown): raw is OfferWatermarkCombinedLayout {
  return (OFFER_WATERMARK_COMBINED_LAYOUTS as readonly unknown[]).includes(raw);
}

export function isWatermarkPosition(raw: unknown): raw is OfferWatermarkPosition {
  return (OFFER_WATERMARK_POSITIONS as readonly unknown[]).includes(raw);
}

export function isWatermarkSize(raw: unknown): raw is OfferWatermarkSize {
  return (OFFER_WATERMARK_SIZES as readonly unknown[]).includes(raw);
}

/** Gravar a marca (ajustes, logo, remoção): admin do tenant ou super admin; operador só lê. */
export function canEditOfferWatermark(role: 'SUPER_ADMIN' | 'ADMIN' | 'OPERATOR', isSuperAdmin: boolean): boolean {
  return isSuperAdmin || role === 'ADMIN';
}
