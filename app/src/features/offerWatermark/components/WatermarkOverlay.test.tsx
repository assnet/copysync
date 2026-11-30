import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WatermarkOverlay, type WatermarkOverlayMark } from './WatermarkOverlay';

const mark = (over: Partial<WatermarkOverlayMark> = {}): WatermarkOverlayMark => ({
  kind: 'IMAGE', text: null, position: 'TOP_RIGHT', size: 'MEDIUM', opacity: 80, ...over,
});

const box = () => screen.getByTestId('watermark-mark');

describe('WatermarkOverlay', () => {
  it('foto 1200×600 TOP_RIGHT: x em % da largura, y em % da altura', () => {
    // lado menor 600: margem 24, logo (quadrado até carregar) 132 px → left 1044, top 24
    render(<WatermarkOverlay mark={mark()} logoUrl="https://cdn/logo.png" photo={{ width: 1200, height: 600 }} />);
    const style = getComputedStyle(box());
    expect(parseFloat(style.left)).toBeCloseTo(87);
    expect(parseFloat(style.top)).toBeCloseTo(4);
    expect(parseFloat(style.width)).toBeCloseTo(11);
    expect(parseFloat(style.height)).toBeCloseTo(22);
    expect(box()).toHaveStyle({ opacity: '0.8' });
    expect(box().querySelector('img')).toHaveAttribute('src', 'https://cdn/logo.png');
  });

  it('texto: desenha o SVG com o texto; sem texto e sem placeholder, nada', () => {
    const { rerender } = render(<WatermarkOverlay mark={mark({ kind: 'TEXT', text: 'Minha Loja' })} logoUrl={null} photo={{ width: 600, height: 600 }} />);
    expect(box().querySelector('svg text')?.textContent).toBe('Minha Loja');
    rerender(<WatermarkOverlay mark={mark({ kind: 'TEXT', text: '  ' })} logoUrl={null} photo={{ width: 600, height: 600 }} />);
    expect(screen.queryByTestId('watermark-mark')).toBeNull();
  });

  it.each(['CREST', 'TAG', 'PILL'] as const)('logo + nome %s: bloco pela altura do estilo, logo e nome desenhados', (layout) => {
    render(
      <WatermarkOverlay
        mark={mark({ kind: 'COMBINED', layout, text: 'Minha Loja', position: 'BOTTOM_LEFT', opacity: 60 })}
        logoUrl="https://cdn/logo.png"
        photo={{ width: 600, height: 600 }}
      />,
    );
    const style = getComputedStyle(box());
    // MEDIUM em foto 600: CREST 96 px (16 %), TAG/PILL 54 px (9 %); margem 24 px (4 %)
    const heightPct = layout === 'CREST' ? 16 : 9;
    expect(parseFloat(style.height)).toBeCloseTo(heightPct);
    expect(parseFloat(style.left)).toBeCloseTo(4);
    expect(parseFloat(style.top)).toBeCloseTo(100 - 4 - heightPct);
    expect(parseFloat(style.width)).toBeGreaterThan(heightPct);
    expect(box()).toHaveStyle({ opacity: '0.6' });
    const block = box().querySelector(`[data-layout="${layout}"]`)!;
    expect(block).not.toBeNull();
    expect(block.querySelector('img')).toHaveAttribute('src', 'https://cdn/logo.png');
    expect(block.querySelector('[data-part="text"] svg text')?.textContent).toBe('Minha Loja');
    // Cápsula sem sombra no texto; Brasão e Etiqueta com a sombra do tipo texto
    const svgFilter = (block.querySelector('[data-part="text"] svg') as SVGElement).style.filter;
    expect(svgFilter === '' || svgFilter === undefined).toBe(layout === 'PILL');
  });

  it('logo + nome: falta logo ou nome → placeholder (ou nada sem placeholder)', () => {
    const { rerender } = render(
      <WatermarkOverlay mark={mark({ kind: 'COMBINED', text: 'Loja' })} logoUrl={null} photo={{ width: 600, height: 600 }} placeholder={<span>vazio</span>} />,
    );
    expect(box().textContent).toBe('vazio');
    rerender(<WatermarkOverlay mark={mark({ kind: 'COMBINED', text: ' ' })} logoUrl="https://cdn/logo.png" photo={{ width: 600, height: 600 }} placeholder={<span>vazio</span>} />);
    expect(box().textContent).toBe('vazio');
    rerender(<WatermarkOverlay mark={mark({ kind: 'COMBINED', text: ' ' })} logoUrl="https://cdn/logo.png" photo={{ width: 600, height: 600 }} />);
    expect(screen.queryByTestId('watermark-mark')).toBeNull();
  });

  it('logo ausente mostra o placeholder', () => {
    render(<WatermarkOverlay mark={mark()} logoUrl={null} photo={{ width: 600, height: 600 }} placeholder={<span>vazio</span>} />);
    expect(box().textContent).toBe('vazio');
  });
});
