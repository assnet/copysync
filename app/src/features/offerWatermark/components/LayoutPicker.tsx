import { useRef, type KeyboardEvent } from 'react';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { WATERMARK_COMBINED_GEOMETRY, WATERMARK_LAYOUTS, combinedMarkGeometry, type MarkRect } from '../rules';
import { offerWatermarkStrings } from '../strings';
import type { WatermarkLayout } from '../types';

const t = offerWatermarkStrings.layout;

/** Altura do bloco na miniatura (px) e proporção fictícia das letras (nome de ~8 letras). */
const THUMB_HEIGHT: Record<WatermarkLayout, number> = { CREST: 44, TAG: 26, PILL: 26 };
const THUMB_TEXT_ASPECT = 4.2;

/**
 * Miniatura do estilo desenhada com a mesma geometria da marca (`combinedMarkGeometry`): logo genérico na cor
 * primária e o nome como uma barra branca, sobre um fundo escuro de "foto" (igual nos dois temas: é a foto).
 */
function LayoutThumb({ layout }: { layout: WatermarkLayout }) {
  const h = THUMB_HEIGHT[layout];
  const g = combinedMarkGeometry(layout, { width: THUMB_TEXT_ASPECT, height: 1 });
  const px = (r: MarkRect) => ({ position: 'absolute', left: r.x * h, top: r.y * h, width: r.width * h, height: r.height * h }) as const;
  const ring = WATERMARK_COMBINED_GEOMETRY.TAG.ring * h;
  const shadow = layout === 'PILL' ? 'none' : '0 1px 3px rgba(0,0,0,0.6)';

  return (
    <Box
      aria-hidden
      sx={{
        height: 76, borderRadius: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        background: 'linear-gradient(135deg, #64748b 0%, #334155 100%)',
      }}
    >
      <Box
        sx={{
          position: 'relative', width: g.width * h, height: h, flexShrink: 0,
          ...(layout === 'PILL' && { bgcolor: WATERMARK_COMBINED_GEOMETRY.PILL.background, borderRadius: '9999px' }),
        }}
      >
        <Box
          sx={(theme) => ({
            ...px(g.logo),
            borderRadius: layout === 'CREST' ? '22%' : '50%',
            background: `linear-gradient(135deg, ${theme.palette.primary.light} 0%, ${theme.palette.primary.dark} 100%)`,
            ...(layout === 'TAG' && { boxShadow: `inset 0 0 0 ${ring}px #FFFFFF` }),
          })}
        />
        <Box sx={{ ...px(g.text), borderRadius: '9999px', bgcolor: '#FFFFFF', boxShadow: shadow }} />
      </Box>
    </Box>
  );
}

interface Props {
  value: WatermarkLayout;
  onChange: (value: WatermarkLayout) => void;
  disabled?: boolean;
  labelledBy: string;
}

/**
 * Estilo do tipo "Logo + nome": três cartões com miniatura como radiogroup (WAI-ARIA: setas circulam, Home/End vão
 * às pontas, só o escolhido entra no Tab). Grade de 3 colunas; 1 coluna no celular.
 */
export function LayoutPicker({ value, onChange, disabled, labelledBy }: Props) {
  const refs = useRef<Partial<Record<WatermarkLayout, HTMLButtonElement | null>>>({});

  const onKey = (e: KeyboardEvent) => {
    const n = WATERMARK_LAYOUTS.length;
    const i = WATERMARK_LAYOUTS.indexOf(value);
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? WATERMARK_LAYOUTS[(i + 1) % n]
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? WATERMARK_LAYOUTS[(i - 1 + n) % n]
        : e.key === 'Home' ? WATERMARK_LAYOUTS[0]
          : e.key === 'End' ? WATERMARK_LAYOUTS[n - 1]
            : null;
    if (!next || disabled) return;
    e.preventDefault();
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <Box
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
      onKeyDown={onKey}
      data-testid="watermark-layout-picker"
      sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}
    >
      {WATERMARK_LAYOUTS.map((layout) => {
        const checked = layout === value;
        const option = t.options[layout];
        return (
          <Tooltip key={layout} title={option.description} arrow describeChild enterTouchDelay={700}>
            {/* span: o tooltip segue funcionando com o cartão desabilitado (somente leitura) */}
            <Box component="span" sx={{ display: 'flex', minWidth: 0 }}>
              <ButtonBase
                ref={(el) => { refs.current[layout] = el; }}
                role="radio"
                aria-checked={checked}
                aria-label={`${option.label}: ${option.description}`}
                tabIndex={checked ? 0 : -1}
                disabled={disabled}
                onClick={() => onChange(layout)}
                sx={(theme) => ({
                  flex: 1, minWidth: 0, p: 1, borderRadius: 2.5, flexDirection: 'column', alignItems: 'stretch', textAlign: 'left',
                  border: '1.5px solid', borderColor: checked ? 'primary.main' : 'divider',
                  bgcolor: checked ? alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.06) : 'background.paper',
                  transition: 'background-color 150ms, border-color 150ms',
                  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                  '&:hover': { borderColor: 'primary.main' },
                  '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
                  '&.Mui-disabled': { opacity: 0.6 },
                })}
              >
                <LayoutThumb layout={layout} />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1, px: 0.5 }}>
                  <Box
                    aria-hidden
                    sx={{
                      width: 16, height: 16, borderRadius: '50%', flexShrink: 0, border: '2px solid',
                      borderColor: checked ? 'primary.main' : 'text.disabled',
                      boxShadow: (theme) => (checked ? `inset 0 0 0 3px ${theme.palette.background.paper}` : 'none'),
                      bgcolor: checked ? 'primary.main' : 'transparent',
                    }}
                  />
                  <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>{option.label}</Typography>
                </Box>
                <Typography variant="caption" color="text.secondary" component="span" sx={{ px: 0.5, mt: 0.25, lineHeight: 1.35 }}>
                  {option.description}
                </Typography>
              </ButtonBase>
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}
