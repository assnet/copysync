import {
  OFFER_WATERMARK_COMBINED_PROPORTIONS as P,
  type OfferWatermarkCombinedLayout,
} from './offerWatermarkRules';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Desenho do bloco `COMBINED` (pixels em ponto flutuante; quem desenha arredonda). */
export interface CombinedWatermarkGeometry {
  /** Caixa do bloco sem sombra: é por ela que o bloco é medido e posicionado. */
  width: number;
  height: number;
  /** Quadrado do logo (CREST: logo inteiro dentro; TAG/PILL: círculo inscrito). */
  logo: Box;
  /** Caixa das letras (tinta, sem sombra). */
  text: Box;
  /** Anel branco do TAG (espessura); 0 nos outros. */
  ring: number;
  /** Fundo da cápsula (PILL); null nos outros. */
  pill: Box | null;
}

/**
 * Geometria do bloco logo + nome com altura `height` (função pura). `textAspect` = largura ÷ altura da
 * caixa das letras do nome (medida no texto renderizado). Proporções em `OFFER_WATERMARK_COMBINED_PROPORTIONS`.
 */
export function computeCombinedWatermarkGeometry(
  layout: OfferWatermarkCombinedLayout,
  height: number,
  textAspect: number,
): CombinedWatermarkGeometry {
  const H = Math.max(1, height);
  const aspect = textAspect > 0 && Number.isFinite(textAspect) ? textAspect : 1;
  switch (layout) {
    case 'CREST': {
      const logoSide = P.CREST.logo * H;
      const textH = P.CREST.text * H;
      const textW = textH * aspect;
      const width = Math.max(logoSide, textW);
      return {
        width,
        height: H,
        logo: { left: (width - logoSide) / 2, top: 0, width: logoSide, height: logoSide },
        text: { left: (width - textW) / 2, top: logoSide + P.CREST.gap * H, width: textW, height: textH },
        ring: 0,
        pill: null,
      };
    }
    case 'TAG': {
      const d = P.TAG.logo * H;
      const textH = P.TAG.text * H;
      const textW = textH * aspect;
      const textLeft = d + P.TAG.gap * H;
      return {
        width: textLeft + textW,
        height: H,
        logo: { left: 0, top: (H - d) / 2, width: d, height: d },
        text: { left: textLeft, top: (H - textH) / 2, width: textW, height: textH },
        ring: P.TAG.ring * H,
        pill: null,
      };
    }
    case 'PILL': {
      const d = P.PILL.logo * H;
      const inset = P.PILL.inset * H;
      const textH = P.PILL.text * H;
      const textW = textH * aspect;
      const textLeft = inset + d + P.PILL.gap * H;
      const width = textLeft + textW + P.PILL.paddingRight * H;
      return {
        width,
        height: H,
        logo: { left: inset, top: (H - d) / 2, width: d, height: d },
        text: { left: textLeft, top: (H - textH) / 2, width: textW, height: textH },
        ring: 0,
        pill: { left: 0, top: 0, width, height: H },
      };
    }
  }
}
