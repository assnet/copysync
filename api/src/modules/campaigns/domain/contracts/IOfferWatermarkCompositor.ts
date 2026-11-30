import type {
  OfferWatermarkCombinedLayout,
  OfferWatermarkPosition,
  OfferWatermarkSize,
} from '../services/offerWatermarkRules';

/** Fonte da marca já carregada: logo (bytes), texto, ou os dois num bloco com estilo (`COMBINED`). */
export type OfferWatermarkMark =
  | { kind: 'IMAGE'; logo: Buffer }
  | { kind: 'TEXT'; text: string }
  | { kind: 'COMBINED'; logo: Buffer; text: string; layout: OfferWatermarkCombinedLayout };

export interface OfferWatermarkLayout {
  position: OfferWatermarkPosition;
  size: OfferWatermarkSize;
  /** 20–100 (%). */
  opacity: number;
}

/** Desenha a marca sobre a foto (tamanho e lugar por `computeWatermarkPlacement`). */
export interface IOfferWatermarkCompositor {
  /**
   * Foto JPEG, PNG ou WebP → JPEG do mesmo tamanho (orientação EXIF aplicada) com a marca.
   * @throws foto ou logo ilegível, fonte ausente.
   */
  compose(photo: Buffer, mark: OfferWatermarkMark, layout: OfferWatermarkLayout): Promise<Buffer>;
}
