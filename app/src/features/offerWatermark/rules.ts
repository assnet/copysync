import type { OfferWatermark, WatermarkDraft, WatermarkLayout, WatermarkPosition, WatermarkSize } from './types';

/*
 * Espelho das regras da API (`api/src/modules/campaigns/domain/services/offerWatermarkRules.ts` e
 * `computeWatermarkPlacement.ts`). A API continua dona da regra: aqui só para a prévia e a checagem
 * leve antes de enviar. Mudou lá, muda aqui (o teste `rules.test.ts` fixa os mesmos números).
 */

export const WATERMARK_POSITIONS: readonly WatermarkPosition[] = ['TOP_LEFT', 'TOP_RIGHT', 'CENTER', 'BOTTOM_LEFT', 'BOTTOM_RIGHT'];
export const WATERMARK_SIZES: readonly WatermarkSize[] = ['SMALL', 'MEDIUM', 'LARGE'];
export const WATERMARK_LAYOUTS: readonly WatermarkLayout[] = ['CREST', 'TAG', 'PILL'];
export const WATERMARK_DEFAULT_LAYOUT: WatermarkLayout = 'TAG';

export const WATERMARK_OPACITY_MIN = 20;
export const WATERMARK_OPACITY_MAX = 100;
export const WATERMARK_TEXT_MAX_LENGTH = 32;

/** Logo: PNG ou WebP (com transparência), até 1 MiB, lado menor ≥ 100 px (dimensão conferida na API). */
export const WATERMARK_LOGO_TYPES = ['image/png', 'image/webp'] as const;
export const WATERMARK_LOGO_MAX_BYTES = 1024 * 1024;

/** Largura da marca como fração do lado menor da foto. */
export const WATERMARK_SIZE_RATIO: Readonly<Record<WatermarkSize, number>> = { SMALL: 0.15, MEDIUM: 0.22, LARGE: 0.3 };
/** Marca de texto: altura das letras (sem sombra) como fração do lado menor da foto. */
export const WATERMARK_TEXT_HEIGHT_RATIO: Readonly<Record<WatermarkSize, number>> = { SMALL: 0.05, MEDIUM: 0.07, LARGE: 0.09 };
/** Marca logo + nome: altura do bloco inteiro como fração do lado menor da foto, por estilo. */
export const WATERMARK_COMBINED_HEIGHT_RATIO: Readonly<Record<WatermarkLayout, Readonly<Record<WatermarkSize, number>>>> = {
  CREST: { SMALL: 0.12, MEDIUM: 0.16, LARGE: 0.2 },
  TAG: { SMALL: 0.07, MEDIUM: 0.09, LARGE: 0.11 },
  PILL: { SMALL: 0.07, MEDIUM: 0.09, LARGE: 0.11 },
};

/**
 * Proporções internas do bloco logo + nome, todas em fração da ALTURA do bloco (único lugar desses números).
 * - CREST: logo quadrado (`contain`) em cima, vão, letras do nome centralizadas embaixo.
 * - TAG: logo em círculo (`cover`, transparente segue transparente) com anel branco por dentro da borda, vão, letras à direita.
 * - PILL: cápsula escura do tamanho do bloco; logo em círculo com margem interna, vão, letras, folga à direita.
 */
export const WATERMARK_COMBINED_GEOMETRY = {
  CREST: { logo: 0.62, gap: 0.06, letters: 0.32 },
  TAG: { ring: 0.04, gap: 0.25, letters: 0.55 },
  PILL: { logo: 0.76, inset: 0.12, gap: 0.2, letters: 0.45, paddingRight: 0.5, background: 'rgba(0,0,0,0.55)' },
} as const;

/** Margem até a borda, fração do lado menor da foto. */
export const WATERMARK_MARGIN_RATIO = 0.04;

/** Padrões da API (sem registro salvo). */
export const WATERMARK_DEFAULTS: WatermarkDraft = {
  enabled: false, kind: 'IMAGE', text: '', position: 'BOTTOM_RIGHT', size: 'MEDIUM', opacity: 80, layout: WATERMARK_DEFAULT_LAYOUT,
};

export interface Dimensions { width: number; height: number }
export interface WatermarkPlacement { width: number; height: number; left: number; top: number }
/**
 * `width`: logo (largura pelo tamanho). `height`: texto (altura das letras pelo tamanho).
 * `{ combined }` (logo + nome): altura do bloco por `WATERMARK_COMBINED_HEIGHT_RATIO[estilo]`, como a API.
 */
export type WatermarkSizing = 'width' | 'height' | { combined: WatermarkLayout };

/** Cópia fiel de `computeWatermarkPlacement` da API (pixels inteiros, marca sempre dentro da foto). */
export function computeWatermarkPlacement(
  photo: Dimensions, mark: Dimensions, position: WatermarkPosition, size: WatermarkSize, sizing: WatermarkSizing = 'width',
): WatermarkPlacement {
  const photoW = Math.max(1, Math.floor(photo.width));
  const photoH = Math.max(1, Math.floor(photo.height));
  const minSide = Math.min(photoW, photoH);
  const margin = Math.floor(minSide * WATERMARK_MARGIN_RATIO);
  const aspect = mark.width > 0 && mark.height > 0 ? mark.height / mark.width : 1;

  const maxW = Math.max(1, photoW - 2 * margin);
  const maxH = Math.max(1, photoH - 2 * margin);
  let width: number;
  let height: number;
  if (sizing !== 'width') {
    const ratio = sizing === 'height' ? WATERMARK_TEXT_HEIGHT_RATIO[size] : WATERMARK_COMBINED_HEIGHT_RATIO[sizing.combined][size];
    height = Math.min(maxH, Math.max(1, Math.round(minSide * ratio)));
    width = Math.max(1, Math.round(height / aspect));
    if (width > maxW) {
      width = maxW;
      height = Math.min(maxH, Math.max(1, Math.round(width * aspect)));
    }
  } else {
    width = Math.min(maxW, Math.max(1, Math.round(minSide * WATERMARK_SIZE_RATIO[size])));
    height = Math.max(1, Math.round(width * aspect));
    if (height > maxH) {
      height = maxH;
      width = Math.min(maxW, Math.max(1, Math.round(height / aspect)));
    }
  }

  const right = photoW - margin - width;
  const bottom = photoH - margin - height;
  switch (position) {
    case 'TOP_LEFT':
      return { width, height, left: margin, top: margin };
    case 'TOP_RIGHT':
      return { width, height, left: right, top: margin };
    case 'BOTTOM_LEFT':
      return { width, height, left: margin, top: bottom };
    case 'BOTTOM_RIGHT':
      return { width, height, left: right, top: bottom };
    case 'CENTER':
      return { width, height, left: Math.floor((photoW - width) / 2), top: Math.floor((photoH - height) / 2) };
  }
}

/**
 * Caixa das letras (tinta, sem sombra) como a API mede a marca de texto: Inter 800 a 120 px, origem na
 * linha de base (`x`/`y` = canto superior esquerdo da tinta). No navegador mede pelo canvas; sem canvas
 * (testes) estima pela média de largura dos caracteres e pela altura das maiúsculas.
 */
export const TEXT_FONT_PX = 120;

export interface TextInk { x: number; y: number; width: number; height: number }

export function textMarkDimensions(text: string, measure?: (text: string) => TextInk | null): TextInk {
  const value = text.trim() || ' ';
  const measured = measure?.(value);
  if (measured && measured.width > 0 && measured.height > 0) return measured;
  return { x: 0, y: -TEXT_FONT_PX * 0.73, width: [...value].length * TEXT_FONT_PX * 0.62, height: TEXT_FONT_PX * 0.73 };
}

/** Caixa das letras na fonte da marca pelo canvas; null sem canvas. */
export function measureWatermarkText(text: string): TextInk | null {
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    ctx.font = `800 ${TEXT_FONT_PX}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const m = ctx.measureText(text);
    const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    return width > 0 && height > 0 ? { x: -m.actualBoundingBoxLeft, y: -m.actualBoundingBoxAscent, width, height } : null;
  } catch {
    return null;
  }
}

export interface MarkRect { x: number; y: number; width: number; height: number }

/** Partes do bloco logo + nome em unidades da altura do bloco (altura = 1). `text`: caixa das letras (tinta). */
export interface CombinedMarkGeometry { width: number; logo: MarkRect; text: MarkRect }

/**
 * Desenho do bloco logo + nome a partir da caixa das letras do nome (mesma medida do tipo texto). A largura
 * (em alturas) dá a proporção do bloco para `computeWatermarkPlacement`; logo e letras em frações dele.
 */
export function combinedMarkGeometry(layout: WatermarkLayout, ink: Pick<TextInk, 'width' | 'height'>): CombinedMarkGeometry {
  const aspect = ink.width > 0 && ink.height > 0 ? ink.width / ink.height : 1;
  if (layout === 'CREST') {
    const g = WATERMARK_COMBINED_GEOMETRY.CREST;
    const textW = g.letters * aspect;
    const width = Math.max(g.logo, textW);
    return {
      width,
      logo: { x: (width - g.logo) / 2, y: 0, width: g.logo, height: g.logo },
      text: { x: (width - textW) / 2, y: 1 - g.letters, width: textW, height: g.letters },
    };
  }
  if (layout === 'TAG') {
    const g = WATERMARK_COMBINED_GEOMETRY.TAG;
    const textW = g.letters * aspect;
    return {
      width: 1 + g.gap + textW,
      logo: { x: 0, y: 0, width: 1, height: 1 },
      text: { x: 1 + g.gap, y: (1 - g.letters) / 2, width: textW, height: g.letters },
    };
  }
  const g = WATERMARK_COMBINED_GEOMETRY.PILL;
  const textW = g.letters * aspect;
  const textX = g.inset + g.logo + g.gap;
  return {
    width: textX + textW + g.paddingRight,
    logo: { x: g.inset, y: g.inset, width: g.logo, height: g.logo },
    text: { x: textX, y: (1 - g.letters) / 2, width: textW, height: g.letters },
  };
}

export const isWatermarkLayout = (v: unknown): v is WatermarkLayout => (WATERMARK_LAYOUTS as readonly unknown[]).includes(v);

export type WatermarkTextProblem = 'empty' | 'tooLong' | 'lineBreak';

/** Mesma regra da API: trim, uma linha, 1–32 caracteres (code points). null = válido. */
export function checkWatermarkText(raw: string): WatermarkTextProblem | null {
  if (/[\r\n\u2028\u2029]/.test(raw)) return 'lineBreak';
  const length = textLength(raw.trim());
  if (length === 0) return 'empty';
  return length > WATERMARK_TEXT_MAX_LENGTH ? 'tooLong' : null;
}

export const textLength = (value: string): number => [...value].length;

export type WatermarkLogoProblem = 'UNSUPPORTED_MEDIA_TYPE' | 'MEDIA_TOO_LARGE';

/** Checagem leve antes de subir (tipo e tamanho); conteúdo, transparência e dimensão são da API. */
export function checkWatermarkLogo(file: Pick<File, 'type' | 'size'>): WatermarkLogoProblem | null {
  if (!(WATERMARK_LOGO_TYPES as readonly string[]).includes(file.type)) return 'UNSUPPORTED_MEDIA_TYPE';
  return file.size > WATERMARK_LOGO_MAX_BYTES ? 'MEDIA_TOO_LARGE' : null;
}

/** Ajustes do servidor no formato do rascunho. */
export function toDraft(w: OfferWatermark): WatermarkDraft {
  return {
    enabled: w.enabled, kind: w.kind, text: w.text ?? '', position: w.position, size: w.size, opacity: w.opacity,
    layout: isWatermarkLayout(w.layout) ? w.layout : WATERMARK_DEFAULT_LAYOUT,
  };
}

/** Rascunho guardado antes do estilo existir (sem `layout`, ou inválido) cai no padrão `TAG`. */
export function normalizeDraft(d: WatermarkDraft): WatermarkDraft {
  return isWatermarkLayout(d.layout) ? d : { ...d, layout: WATERMARK_DEFAULT_LAYOUT };
}

export function isDraftDirty(draft: WatermarkDraft | null, saved: OfferWatermark | null): boolean {
  if (!draft || !saved) return false;
  const base = toDraft(saved);
  return (Object.keys(base) as (keyof WatermarkDraft)[]).some((k) => (k === 'text' ? draft.text.trim() !== base.text : draft[k] !== base[k]));
}

/** Rascunho → `PUT` (texto vazio apaga; o outro tipo nunca é apagado ao trocar). */
export function draftToUpdate(d: WatermarkDraft) {
  const text = d.text.trim();
  return {
    enabled: d.enabled, kind: d.kind, text: text === '' ? null : text, position: d.position, size: d.size, opacity: d.opacity, layout: d.layout,
  };
}

/** Tipo que usa o texto (nome da marca). */
export const usesWatermarkText = (kind: WatermarkDraft['kind']): boolean => kind === 'TEXT' || kind === 'COMBINED';
/** Tipo que usa o logo. */
export const usesWatermarkLogo = (kind: WatermarkDraft['kind']): boolean => kind === 'IMAGE' || kind === 'COMBINED';

/** Rascunho válido para salvar: nos tipos com texto (texto e logo + nome), o texto tem de passar na regra. */
export function draftProblem(d: WatermarkDraft): WatermarkTextProblem | null {
  if (usesWatermarkText(d.kind)) return checkWatermarkText(d.text);
  return d.text.trim() === '' ? null : checkWatermarkText(d.text);
}
