import { useState, type ReactNode } from 'react';
import { Box } from '@mui/material';
import { Blurred, useBlur } from '@/features/privacy';
import {
  TEXT_FONT_PX, WATERMARK_COMBINED_GEOMETRY, WATERMARK_DEFAULT_LAYOUT, combinedMarkGeometry, computeWatermarkPlacement, isWatermarkLayout,
  measureWatermarkText, textMarkDimensions, type CombinedMarkGeometry, type Dimensions, type MarkRect, type TextInk,
} from '../rules';
import type { WatermarkKind, WatermarkLayout, WatermarkPosition, WatermarkSize } from '../types';

export interface WatermarkOverlayMark {
  kind: WatermarkKind;
  text: string | null;
  position: WatermarkPosition;
  size: WatermarkSize;
  /** 20–100 (%). */
  opacity: number;
  /** Estilo do tipo `COMBINED`; ausente = `TAG`. */
  layout?: WatermarkLayout;
}

/** Mesma sombra do render do servidor para letras brancas sobre foto (tipo texto, Brasão e Etiqueta). */
const TEXT_SHADOW = 'drop-shadow(0 0 2px rgba(0,0,0,0.9)) drop-shadow(0 1px 3px rgba(0,0,0,0.7))';

/** Letras do texto ocupando a caixa inteira (a `viewBox` é a caixa da tinta medida). */
function InkText({ text, ink, shadow }: { text: string; ink: TextInk; shadow: boolean }) {
  return (
    <svg
      viewBox={`${ink.x} ${ink.y} ${ink.width} ${ink.height}`}
      width="100%"
      height="100%"
      aria-hidden
      style={{ display: 'block', overflow: 'visible', ...(shadow && { filter: TEXT_SHADOW }) }}
    >
      <text
        x={0}
        y={0}
        dominantBaseline="alphabetic"
        textAnchor="start"
        fill="#FFFFFF"
        fontSize={TEXT_FONT_PX}
        fontWeight={800}
        fontFamily="Inter, system-ui, sans-serif"
      >
        {text}
      </text>
    </svg>
  );
}

/** Parte do bloco em % do bloco (geometria em alturas: altura do bloco = 1). */
const partSx = (r: MarkRect, blockWidth: number) => ({
  position: 'absolute',
  left: `${(r.x / blockWidth) * 100}%`, top: `${r.y * 100}%`, width: `${(r.width / blockWidth) * 100}%`, height: `${r.height * 100}%`,
}) as const;

/** Bloco logo + nome nos três estilos (proporções em `WATERMARK_COMBINED_GEOMETRY`). */
function CombinedMark({ layout, geometry, logoUrl, text, ink }: {
  layout: WatermarkLayout; geometry: CombinedMarkGeometry; logoUrl: string; text: string; ink: TextInk;
}) {
  const w = geometry.width;
  const logo = layout === 'CREST' ? (
    <Box component="img" src={logoUrl} alt="" data-part="logo" sx={{ ...partSx(geometry.logo, w), display: 'block', objectFit: 'contain' }} />
  ) : layout === 'TAG' ? (
    // Logo recortado no círculo (transparente segue transparente) e anel branco por dentro da borda, como a API
    <Box data-part="logo" sx={{ ...partSx(geometry.logo, w), borderRadius: '50%', overflow: 'hidden' }}>
      <Box component="img" src={logoUrl} alt="" sx={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
      <Box
        data-part="ring"
        sx={{
          position: 'absolute', inset: 0, borderRadius: '50%',
          // `closest-side`: 100 % = raio; anel de `ring`·H = 2·ring do raio (diâmetro = H)
          background: `radial-gradient(circle closest-side, transparent ${100 - 200 * WATERMARK_COMBINED_GEOMETRY.TAG.ring}%, #FFFFFF ${100 - 200 * WATERMARK_COMBINED_GEOMETRY.TAG.ring}%)`,
        }}
      />
    </Box>
  ) : (
    <Box component="img" src={logoUrl} alt="" data-part="logo" sx={{ ...partSx(geometry.logo, w), display: 'block', objectFit: 'cover', borderRadius: '50%' }} />
  );

  return (
    <Box
      data-layout={layout}
      sx={{
        position: 'relative', width: '100%', height: '100%',
        ...(layout === 'PILL' && { bgcolor: WATERMARK_COMBINED_GEOMETRY.PILL.background, borderRadius: '9999px' }),
      }}
    >
      {logo}
      <Box data-part="text" sx={partSx(geometry.text, w)}>
        <InkText text={text} ink={ink} shadow={layout !== 'PILL'} />
      </Box>
    </Box>
  );
}

interface Props {
  mark: WatermarkOverlayMark;
  /** URL do logo (tipos `IMAGE` e `COMBINED`); null = sem logo. */
  logoUrl: string | null;
  /** Dimensões da foto em que a marca cai; a camada ocupa a caixa do pai (`position: relative`) inteira. */
  photo: Dimensions;
  /** Sem marca do tipo escolhido: mostra isto no lugar dela; sem isto, nada é desenhado. */
  placeholder?: ReactNode;
  /** Texto usado para medir o lugar do `placeholder` no tipo texto. */
  placeholderText?: string;
}

/**
 * Camada da marca d'água sobre uma foto: lugar e tamanho de `computeWatermarkPlacement` (cópia da regra da API;
 * logo pela largura, texto pela altura das letras, logo + nome pela altura do bloco do estilo) em % da foto, com a
 * mesma opacidade no bloco inteiro. Logo esticado no retângulo calculado, como o `resize(fit: fill)` do servidor;
 * texto Inter 800 branco com sombra, como o render do servidor. Logo + nome só desenha com os dois.
 */
export function WatermarkOverlay({ mark, logoUrl, photo, placeholder, placeholderText = ' ' }: Props) {
  const blur = useBlur('offerWatermark.logo');
  const [logoDims, setLogoDims] = useState<{ url: string; dims: Dimensions } | null>(null);

  const isImage = mark.kind === 'IMAGE';
  const isCombined = mark.kind === 'COMBINED';
  const layout: WatermarkLayout = isWatermarkLayout(mark.layout) ? mark.layout : WATERMARK_DEFAULT_LAYOUT;
  const text = (mark.text ?? '').trim();
  const hasMark = isImage ? Boolean(logoUrl) : isCombined ? Boolean(logoUrl) && text !== '' : text !== '';
  if (!hasMark && !placeholder) return null;

  // Texto medido pela caixa das letras (sem sombra) e posto pela altura, como o servidor (modo `height`)
  const ink = textMarkDimensions(text || placeholderText, measureWatermarkText);
  // Logo + nome: a largura do bloco (em alturas) sai da medida das letras e dá a proporção para o placement
  const geometry = isCombined ? combinedMarkGeometry(layout, ink) : null;
  const markDims: Dimensions = isImage
    ? (logoDims && logoDims.url === logoUrl ? logoDims.dims : { width: 1, height: 1 })
    : geometry ? { width: geometry.width * 1000, height: 1000 } : ink;
  const place = computeWatermarkPlacement(photo, markDims, mark.position, mark.size, isImage ? 'width' : isCombined ? { combined: layout } : 'height');
  const pctX = (px: number) => `${(px / Math.max(1, photo.width)) * 100}%`;
  const pctY = (px: number) => `${(px / Math.max(1, photo.height)) * 100}%`;

  return (
    <Box
      data-testid="watermark-mark"
      data-position={mark.position}
      data-kind={mark.kind}
      aria-hidden={hasMark ? true : undefined}
      sx={{
        position: 'absolute',
        left: pctX(place.left), top: pctY(place.top), width: pctX(place.width), height: pctY(place.height),
        opacity: mark.opacity / 100,
        pointerEvents: 'none',
        transition: 'left 180ms ease-out, top 180ms ease-out, width 180ms ease-out, height 180ms ease-out',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      {hasMark ? (
        <Blurred when={blur} radius={8} sx={{ width: '100%', height: '100%' }}>
          {isImage ? (
            <Box
              component="img"
              src={logoUrl ?? undefined}
              alt=""
              onLoad={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (logoUrl && img.naturalWidth > 0) setLogoDims({ url: logoUrl, dims: { width: img.naturalWidth, height: img.naturalHeight } });
              }}
              sx={{ display: 'block', width: '100%', height: '100%', objectFit: 'fill' }}
            />
          ) : geometry && logoUrl ? (
            <CombinedMark layout={layout} geometry={geometry} logoUrl={logoUrl} text={text} ink={ink} />
          ) : (
            <InkText text={text} ink={ink} shadow />
          )}
        </Blurred>
      ) : placeholder}
    </Box>
  );
}
