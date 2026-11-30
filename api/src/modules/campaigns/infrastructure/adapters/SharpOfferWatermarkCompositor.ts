import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import sharp from 'sharp';
import type {
  IOfferWatermarkCompositor,
  OfferWatermarkLayout,
  OfferWatermarkMark,
} from '../../domain/contracts/IOfferWatermarkCompositor';
import { computeWatermarkPlacement } from '../../domain/services/computeWatermarkPlacement';
import { computeCombinedWatermarkGeometry, type Box } from '../../domain/services/computeCombinedWatermarkGeometry';
import {
  OFFER_WATERMARK_COMBINED_PROPORTIONS,
  type OfferWatermarkCombinedLayout,
} from '../../domain/services/offerWatermarkRules';
import { loadOfferStoryFonts } from '../../../offer-story/infrastructure/adapters/offerStoryFonts';

/** Fonte do texto da marca (bytes `.woff`/`.ttf` que o satori lê). */
export interface WatermarkTextFont {
  name: string;
  weight: 400 | 700 | 800 | 900;
  data: Buffer;
}

export interface SharpOfferWatermarkCompositorDeps {
  /** Padrão: Inter 800 empacotada em `api/assets/offer-story/fonts/` (a mesma do Story). */
  textFont?: () => Promise<WatermarkTextFont>;
}

const PHOTO_MAX_PIXELS = 40e6;
/** Texto desenhado grande e reduzido ao tamanho da marca: contorno nítido em qualquer foto. */
const TEXT_FONT_SIZE = 120;
const TEXT_PADDING = 28;
const TEXT_COLOR = '#FFFFFF';
/** Sombra escura em volta (lê sobre foto clara) + sombra projetada (lê sobre foto escura). */
const TEXT_SHADOW = '0 0 10px rgba(0,0,0,0.9), 0 4px 14px rgba(0,0,0,0.7)';
const OUTPUT_QUALITY = 90;

/** Inter 800 do pacote do Story (memo do próprio carregador; asset estático, não estado). */
async function packagedTextFont(): Promise<WatermarkTextFont> {
  const fonts = await loadOfferStoryFonts();
  const inter = fonts.find((f) => f.name === 'Inter' && f.weight === 800);
  if (!inter) throw new Error('Watermark font missing');
  return { name: inter.name, weight: 800, data: Buffer.isBuffer(inter.data) ? inter.data : Buffer.from(inter.data) };
}

/** Caixa das letras (tinta, sem sombra) dentro do PNG da marca de texto, em pixels. */
export interface WatermarkTextInk {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface RenderedWatermarkText {
  /** Texto + sombra, recortado ao conteúdo. */
  png: Buffer;
  /** Onde ficam as letras sem a sombra dentro de `png`: é por essa caixa que a marca é medida. */
  ink: WatermarkTextInk;
}

/** Uma linha de texto no satori, com ou sem sombra (mesmo layout: a sombra não move as letras). */
async function rasterizeText(text: string, font: WatermarkTextFont, shadow: boolean): Promise<Buffer> {
  const node = {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        padding: TEXT_PADDING,
        fontFamily: font.name,
        fontWeight: font.weight,
        fontSize: TEXT_FONT_SIZE,
        color: TEXT_COLOR,
        ...(shadow ? { textShadow: TEXT_SHADOW } : {}),
        whiteSpace: 'nowrap',
      },
      children: text,
    },
  };
  // Só a altura: o satori calcula a largura do texto (uma linha, até 32 caracteres)
  const svg = await satori(node as Parameters<typeof satori>[0], {
    height: TEXT_FONT_SIZE + TEXT_PADDING * 2 + 24,
    fonts: [{ name: font.name, weight: font.weight, style: 'normal', data: font.data }],
  });
  return new Resvg(svg).render().asPng();
}

/** Recorta ao conteúdo e devolve onde o recorte começava na tela original. */
async function trimWithOffset(png: Buffer): Promise<{ data: Buffer; left: number; top: number; width: number; height: number }> {
  const { data, info } = await sharp(png).trim().png().toBuffer({ resolveWithObject: true });
  return { data, left: -(info.trimOffsetLeft ?? 0), top: -(info.trimOffsetTop ?? 0), width: info.width, height: info.height };
}

/**
 * Texto da marca em PNG transparente, recortado ao conteúdo (texto + sombra), com a caixa das letras sem
 * sombra. Satori converte os glifos em contornos a partir dos bytes da fonte recebida e o resvg rasteriza:
 * não existe fonte do sistema nesse caminho (o `text` do sharp com `.woff` caía no fallback do sistema).
 */
export async function renderWatermarkText(text: string, font: WatermarkTextFont, shadow = true): Promise<RenderedWatermarkText> {
  const inkOnly = await rasterizeText(text, font, false);
  if (!shadow) {
    const ink = await trimWithOffset(inkOnly);
    return { png: ink.data, ink: { left: 0, top: 0, width: ink.width, height: ink.height } };
  }
  const withShadow = await rasterizeText(text, font, true);
  const [full, ink] = await Promise.all([trimWithOffset(withShadow), trimWithOffset(inkOnly)]);
  return {
    png: full.data,
    ink: { left: ink.left - full.left, top: ink.top - full.top, width: ink.width, height: ink.height },
  };
}

/** Multiplica o canal alfa por `opacity` (20–100 %), preservando o recorte da marca. */
async function withOpacity(png: Buffer, opacity: number): Promise<Buffer> {
  if (opacity >= 100) return png;
  const alpha = Math.max(0, Math.min(255, Math.round((255 * opacity) / 100)));
  return sharp(png)
    .composite([{ input: Buffer.from([0, 0, 0, alpha]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/**
 * Marca d'água sobre a foto da oferta (logo ou texto), em JPEG do tamanho da foto. Lugar e tamanho
 * por `computeWatermarkPlacement`; transparência da foto vira fundo branco (como o `toJpeg`).
 */
export class SharpOfferWatermarkCompositor implements IOfferWatermarkCompositor {
  constructor(private readonly deps: SharpOfferWatermarkCompositorDeps = {}) {}

  async compose(photo: Buffer, mark: OfferWatermarkMark, layout: OfferWatermarkLayout): Promise<Buffer> {
    const meta = await sharp(photo, { limitInputPixels: PHOTO_MAX_PIXELS }).metadata();
    if (!meta.width || !meta.height) throw new Error('Photo without dimensions');
    // Orientação EXIF 5–8 gira 90°: o lugar da marca vale para a foto como é exibida
    const swap = (meta.orientation ?? 1) >= 5;
    const dims = swap ? { width: meta.height, height: meta.width } : { width: meta.width, height: meta.height };

    const placed = mark.kind === 'IMAGE'
      ? await this.placeLogo(mark.logo, dims, layout)
      : mark.kind === 'TEXT'
        ? await this.placeText(mark.text, dims, layout)
        : await this.placeCombined(mark, dims, layout);
    const overlay = await withOpacity(placed.png, layout.opacity);

    return sharp(photo, { limitInputPixels: PHOTO_MAX_PIXELS })
      .rotate()
      .composite([{ input: overlay, left: placed.left, top: placed.top }])
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: OUTPUT_QUALITY, mozjpeg: true })
      .toBuffer();
  }

  /** Logo: medido pela largura (`computeWatermarkPlacement` modo `width`). */
  private async placeLogo(logo: Buffer, dims: Dimensions, layout: OfferWatermarkLayout): Promise<PlacedMark> {
    const meta = await sharp(logo, { limitInputPixels: PHOTO_MAX_PIXELS }).metadata();
    if (!meta.width || !meta.height) throw new Error('Watermark without dimensions');
    const place = computeWatermarkPlacement(dims, { width: meta.width, height: meta.height }, layout.position, layout.size);
    const png = await sharp(logo).ensureAlpha().resize(place.width, place.height, { fit: 'fill' }).png().toBuffer();
    return { png, left: place.left, top: place.top };
  }

  /**
   * Texto: medido pela altura das letras sem sombra (modo `height`); a sombra acompanha na mesma escala em
   * volta da caixa das letras e é cortada se passar da borda da foto (cabe na margem de 4 % na prática).
   */
  private async placeText(text: string, dims: Dimensions, layout: OfferWatermarkLayout): Promise<PlacedMark> {
    const { png, ink } = await renderWatermarkText(text, await (this.deps.textFont ?? packagedTextFont)());
    const meta = await sharp(png).metadata();
    if (!meta.width || !meta.height) throw new Error('Watermark without dimensions');
    const place = computeWatermarkPlacement(dims, ink, layout.position, layout.size, 'height');
    const sx = place.width / ink.width;
    const sy = place.height / ink.height;
    const w = Math.max(1, Math.round(meta.width * sx));
    const h = Math.max(1, Math.round(meta.height * sy));
    const left = place.left - Math.round(ink.left * sx);
    const top = place.top - Math.round(ink.top * sy);
    const resized = await sharp(png).ensureAlpha().resize(w, h, { fit: 'fill' }).png().toBuffer();
    return clipToPhoto(resized, w, h, left, top, dims);
  }

  /**
   * Logo + nome (`COMBINED`): o bloco é medido pela altura sem sombra (`computeWatermarkPlacement` modo
   * `{ combined }`), desenhado já no tamanho final (um só redimensionamento do texto) e a sombra de
   * CREST/TAG sai da caixa como no texto, cortada na borda da foto se passar.
   */
  private async placeCombined(
    mark: { logo: Buffer; text: string; layout: OfferWatermarkCombinedLayout },
    dims: Dimensions,
    layout: OfferWatermarkLayout,
  ): Promise<PlacedMark> {
    const font = await (this.deps.textFont ?? packagedTextFont)();
    const text = await renderWatermarkText(mark.text, font, mark.layout !== 'PILL');
    const aspect = text.ink.width / text.ink.height;
    const unit = computeCombinedWatermarkGeometry(mark.layout, 1000, aspect);
    const place = computeWatermarkPlacement(dims, unit, layout.position, layout.size, { combined: mark.layout });
    const block = await renderCombinedBlock(mark.logo, text, mark.layout, place.height);
    return clipToPhoto(block.png, block.width, block.height, place.left - block.coreLeft, place.top - block.coreTop, dims);
  }
}

/** Corta o que passa da borda da foto (só sombra, na prática) e devolve o recorte já posicionado. */
async function clipToPhoto(png: Buffer, w: number, h: number, left: number, top: number, dims: Dimensions): Promise<PlacedMark> {
  const cut = { l: Math.max(0, -left), t: Math.max(0, -top), r: Math.max(0, left + w - dims.width), b: Math.max(0, top + h - dims.height) };
  if (!cut.l && !cut.t && !cut.r && !cut.b) return { png, left, top };
  const out = await sharp(png)
    .extract({ left: cut.l, top: cut.t, width: Math.max(1, w - cut.l - cut.r), height: Math.max(1, h - cut.t - cut.b) })
    .png()
    .toBuffer();
  return { png: out, left: Math.max(0, left), top: Math.max(0, top) };
}

export interface RenderedCombinedBlock {
  png: Buffer;
  width: number;
  height: number;
  /** Canto da caixa do bloco sem sombra dentro de `png` (a sombra pode passar para fora). */
  coreLeft: number;
  coreTop: number;
}

const roundBox = (b: Box): Box => ({
  left: Math.round(b.left),
  top: Math.round(b.top),
  width: Math.max(1, Math.round(b.width)),
  height: Math.max(1, Math.round(b.height)),
});

/** Logo recortado em círculo (`cover`), com anel branco opcional por dentro da borda. */
async function circleLogo(logo: Buffer, d: number, ring: number): Promise<Buffer> {
  const r = d / 2;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}"><circle cx="${r}" cy="${r}" r="${r}" fill="#fff"/></svg>`);
  const layers: sharp.OverlayOptions[] = [{ input: mask, blend: 'dest-in' }];
  if (ring > 0) {
    const ringSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}"><circle cx="${r}" cy="${r}" r="${r - ring / 2}" fill="none" stroke="#fff" stroke-width="${ring}"/></svg>`;
    layers.push({ input: Buffer.from(ringSvg) });
  }
  return sharp(logo, { limitInputPixels: PHOTO_MAX_PIXELS })
    .ensureAlpha()
    .resize(d, d, { fit: 'cover' })
    .composite(layers)
    .png()
    .toBuffer();
}

/**
 * Bloco logo + nome com altura `height` (px) no estilo pedido (`computeCombinedWatermarkGeometry`), em PNG
 * transparente. Texto Inter 800 branco: com sombra em CREST/TAG, sem sombra em PILL (fundo escuro).
 */
export async function renderCombinedBlock(
  logo: Buffer,
  text: RenderedWatermarkText,
  layout: OfferWatermarkCombinedLayout,
  height: number,
): Promise<RenderedCombinedBlock> {
  const g = computeCombinedWatermarkGeometry(layout, Math.max(1, Math.round(height)), text.ink.width / text.ink.height);
  const core = { width: Math.max(1, Math.round(g.width)), height: Math.max(1, Math.round(g.height)) };
  const logoBox = roundBox(g.logo);
  const inkBox = roundBox(g.text);

  const sx = inkBox.width / text.ink.width;
  const sy = inkBox.height / text.ink.height;
  const textMeta = await sharp(text.png).metadata();
  const textW = Math.max(1, Math.round((textMeta.width ?? 1) * sx));
  const textH = Math.max(1, Math.round((textMeta.height ?? 1) * sy));
  const textLeft = inkBox.left - Math.round(text.ink.left * sx);
  const textTop = inkBox.top - Math.round(text.ink.top * sy);
  const textPng = await sharp(text.png).ensureAlpha().resize(textW, textH, { fit: 'fill' }).png().toBuffer();

  const d = Math.min(logoBox.width, logoBox.height);
  const logoPng = layout === 'CREST'
    ? await sharp(logo, { limitInputPixels: PHOTO_MAX_PIXELS })
      .ensureAlpha()
      .resize(d, d, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()
    : await circleLogo(logo, d, Math.round(g.ring));

  // Tela cobre o bloco e a sombra do texto, que pode passar da caixa
  const offX = Math.max(0, -textLeft);
  const offY = Math.max(0, -textTop);
  const width = Math.max(core.width, textLeft + textW) + offX;
  const canvasH = Math.max(core.height, textTop + textH) + offY;

  const layers: sharp.OverlayOptions[] = [];
  if (g.pill) {
    const rad = core.height / 2;
    const alpha = OFFER_WATERMARK_COMBINED_PROPORTIONS.PILL.backgroundAlpha;
    const pill = `<svg xmlns="http://www.w3.org/2000/svg" width="${core.width}" height="${core.height}"><rect width="${core.width}" height="${core.height}" rx="${rad}" ry="${rad}" fill="#000" fill-opacity="${alpha}"/></svg>`;
    layers.push({ input: Buffer.from(pill), left: offX, top: offY });
  }
  layers.push({ input: logoPng, left: offX + logoBox.left, top: offY + logoBox.top });
  layers.push({ input: textPng, left: offX + textLeft, top: offY + textTop });

  const png = await sharp({ create: { width, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers)
    .png()
    .toBuffer();
  return { png, width, height: canvasH, coreLeft: offX, coreTop: offY };
}

interface Dimensions {
  width: number;
  height: number;
}

interface PlacedMark {
  png: Buffer;
  left: number;
  top: number;
}
