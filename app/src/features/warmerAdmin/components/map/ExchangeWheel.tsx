import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { Box, useTheme } from '@mui/material';
import { AppIcon } from '@/components';
import { chartColors } from '@/features/opsMetrics/chartColors';
import { Blurred, useBlur } from '@/features/privacy';
import { talkedPartners, type MapModel } from '../../map/mapModel';
import { linkHalves, linkWidth, wheelLayout, type WheelLayout, type WheelPoint } from '../../map/wheelLayout';
import { WARMER_STATE_ICON, warmerStateColor } from '../../stateStyle';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';

export interface ActivePair {
  a: string;
  b: string;
}

interface Props {
  model: MapModel;
  /** Número em destaque (cursor, foco ou fixado). */
  activeId: string | null;
  selectedId: string | null;
  /** Par apontado na lista de destaques. */
  activePair: ActivePair | null;
  onHover: (id: string | null) => void;
  /** Clique, toque, Enter; `null` = clique no vazio ou Esc. */
  onSelect: (id: string | null) => void;
}

const FALLBACK_WIDTH = 760;
/** Largura do nome da sessão quando ele gira para fora do círculo; a conta vem depois dele. */
const DENSE_LABEL = 80;

function useElementWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width) || FALLBACK_WIDTH));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Todas as ligações em repouso: uma cor só, e o volume na espessura e na força. */
const AllLinks = memo(function AllLinks({ model, layout, color, empty }: { model: MapModel; layout: WheelLayout; color: string; empty: string }) {
  const points = new Map(layout.points.map((p) => [p.id, p]));
  const count = model.nodes.length;
  // Com muitos números as linhas fracas quase somem: o que sobressai é quem mais troca.
  const [weak, strong, curve] = count > 24 ? [0.06, 0.75, 1] : [0.38, 0.85, 0.5];
  const links = [...model.links].sort((x, y) => x.aToB.sent + x.bToA.sent - (y.aToB.sent + y.bToA.sent));
  return links.map(({ aId, bId, aToB, bToA }) => {
    const a = points.get(aId);
    const b = points.get(bId);
    if (!a || !b) return null;
    const halves = linkHalves(layout, a, b);
    return (
      <g key={`${aId}|${bId}`}>
        {([[halves.fromA, aToB.sent], [halves.fromB, bToA.sent]] as const).map(([d, sent], i) => (
          <path
            key={i}
            d={d}
            stroke={sent > 0 ? color : empty}
            strokeWidth={linkWidth(sent, model.maxSent, count) || 1.25}
            strokeOpacity={sent > 0 ? weak + (strong - weak) * (sent / model.maxSent) ** curve : count > 24 ? 0.3 : 0.8}
            strokeDasharray={sent > 0 ? undefined : '3 4'}
          />
        ))}
      </g>
    );
  });
});

/**
 * Roda de trocas: números em círculo, agrupados por conta. A metade da linha perto de um ponto é o que ele enviou.
 * Com um número em destaque, azul é o que ele enviou e laranja o que recebeu; o resto esmaece.
 */
export function ExchangeWheel({ model, activeId, selectedId, activePair, onHover, onSelect }: Props) {
  const [ref, width] = useElementWidth();
  const theme = useTheme();
  const { mode } = theme.palette;
  const blurred = useBlur('warmerAdmin.tenantName');
  const colors = chartColors(mode);
  const [sentColor, receivedColor] = colors.ordered;
  const layout = useMemo(() => wheelLayout(model.nodes, width), [model.nodes, width]);
  const points = useMemo(() => new Map(layout.points.map((p) => [p.id, p])), [layout]);
  const count = model.nodes.length;

  // Um ponto só na ordem do Tab; as setas andam pela roda.
  const [rovingId, setRovingId] = useState<string | null>(null);
  const tabStop = (rovingId !== null && model.byId.has(rovingId) && rovingId) || (selectedId !== null && model.byId.has(selectedId) && selectedId) || model.nodes[0]?.id;
  const nodeRefs = useRef(new Map<string, SVGGElement>());
  const move = useCallback((event: KeyboardEvent, index: number) => {
    const target = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: count - 1 }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      nodeRefs.current.get(model.nodes[(target + count) % count].id)?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(model.nodes[index].id);
    } else if (event.key === 'Escape') {
      onSelect(null);
    }
  }, [count, model.nodes, onSelect]);

  const lit = useMemo(() => {
    if (activePair) return new Set([activePair.a, activePair.b]);
    if (!activeId) return null;
    const ids = new Set([activeId]);
    for (const { aId, bId } of model.links) {
      if (aId === activeId) ids.add(bId);
      else if (bId === activeId) ids.add(aId);
    }
    return ids;
  }, [activeId, activePair, model.links]);

  /** Ligações em destaque, do ponto de vista de `center`. */
  const highlighted = useMemo(() => {
    const center = activePair?.a ?? activeId;
    if (!center) return [];
    const others = activePair ? [activePair.b] : model.nodes.filter((n) => n.id !== center).map((n) => n.id);
    return others
      .map((id) => ({ id, sent: model.volume(center, id).sent, received: model.volume(id, center).sent }))
      .filter((l) => l.sent > 0 || l.received > 0 || activePair !== null || (model.complete && count <= 16))
      .map((l) => ({ ...l, center }));
  }, [activeId, activePair, count, model]);

  const halfStroke = (volume: number, color: string) =>
    volume > 0
      ? { stroke: color, strokeWidth: Math.max(2, linkWidth(volume, model.maxSent, count)) }
      : { stroke: colors.other, strokeWidth: 1.5, strokeDasharray: '3 4' };

  const dimmed = lit !== null;
  const opacityOf = (id: string) => (lit && !lit.has(id) ? 0.35 : 1);
  const fade = { transition: 'opacity 140ms ease', '@media (prefers-reduced-motion: reduce)': { transition: 'none' } };

  const label = (p: WheelPoint) => {
    const node = model.byId.get(p.id);
    if (!node) return null;
    const strong = p.id === activeId || p.id === activePair?.a || p.id === activePair?.b;
    const left = Math.cos(p.angle) < -0.001;
    const base = {
      position: 'absolute', pointerEvents: 'none', whiteSpace: 'nowrap', lineHeight: 1.25, opacity: opacityOf(p.id), ...fade,
    } as const;
    const clip = { overflow: 'hidden', textOverflow: 'ellipsis' } as const;
    if (layout.flat) {
      const distance = layout.radius + Math.min(18, layout.spacing * 0.46) + 14;
      const [cos, sin] = [Math.cos(p.angle), Math.sin(p.angle)];
      const x = layout.cx + distance * cos;
      const centered = Math.abs(cos) < 0.2;
      return (
        <Box
          key={p.id}
          sx={{
            ...base,
            left: x,
            top: layout.cy + distance * sin,
            maxWidth: centered ? 180 : Math.max(72, left ? x : layout.width - x),
            textAlign: centered ? 'center' : left ? 'right' : 'left',
            // O canto do rótulo mais perto do centro encosta no ponto: nenhuma linha dele cruza o arco da conta.
            transform: `translate(${-50 + (centered ? cos : Math.sign(cos)) * 50}%, ${-50 + sin * 50}%)`,
          }}
        >
          <Box sx={{ ...clip, fontSize: 13, fontWeight: strong ? 700 : 600, color: 'text.primary' }}>
            <Blurred when={blurred} inline radius={5}>{node.sessionName}</Blurred>
          </Box>
          <Box sx={{ ...clip, fontSize: 12, color: 'text.secondary' }}>
            <Blurred when={blurred} inline radius={5}>{node.tenantName}</Blurred>
          </Box>
        </Box>
      );
    }
    const start = layout.radius + layout.spacing * 0.46 + 12;
    const deg = (p.angle * 180) / Math.PI;
    return (
      <Box
        key={p.id}
        sx={{
          ...base,
          ...clip,
          left: layout.cx,
          top: layout.cy,
          width: DENSE_LABEL,
          height: 14,
          mt: '-7px',
          lineHeight: '14px',
          fontSize: 11.5,
          fontWeight: strong ? 700 : 500,
          color: strong ? 'text.primary' : 'text.secondary',
          textAlign: left ? 'right' : 'left',
          transformOrigin: '0 50%',
          transform: left ? `rotate(${deg + 180}deg) translateX(${-start - DENSE_LABEL}px)` : `rotate(${deg}deg) translateX(${start}px)`,
        }}
      >
        <Blurred when={blurred} inline radius={4}>{node.sessionName}</Blurred>
      </Box>
    );
  };

  return (
    <Box ref={ref} sx={{ position: 'relative', width: '100%', height: layout.height, minWidth: 0, overflow: 'hidden' }}>
      <svg
        width={layout.width}
        height={layout.height}
        role="group"
        aria-label={M.wheel.aria}
        style={{ display: 'block', position: 'absolute', inset: 0 }}
        onClick={() => onSelect(null)}
      >
        <g fill="none" aria-hidden>
          <Box component="g" sx={{ opacity: dimmed ? (count > 24 ? 0.12 : 0.16) : 1, ...fade }}>
            <AllLinks model={model} layout={layout} color={sentColor} empty={colors.other} />
          </Box>
          {highlighted.map(({ id, center, sent, received }) => {
            const from = points.get(center);
            const to = points.get(id);
            if (!from || !to) return null;
            const halves = linkHalves(layout, from, to);
            if (sent === 0 && received === 0) return <path key={id} d={halves.whole} {...halfStroke(0, '')} strokeOpacity={0.75} />;
            return (
              <g key={id}>
                <path d={halves.fromB} {...halfStroke(received, receivedColor)} />
                <path d={halves.fromA} {...halfStroke(sent, sentColor)} />
              </g>
            );
          })}
          {layout.groups.map((g) => (
            <path key={g.tenantId} d={g.arc} stroke={theme.palette.text.disabled} strokeWidth={2.5} strokeLinecap="round" />
          ))}
        </g>
        {layout.points.map((p, index) => {
          const node = model.byId.get(p.id);
          if (!node) return null;
          const color = warmerStateColor(node.state, mode);
          const selected = p.id === selectedId;
          const icon = p.r * 1.15;
          return (
            <Box
              component="g"
              key={p.id}
              ref={(el: SVGGElement | null) => {
                if (el) nodeRefs.current.set(p.id, el);
                else nodeRefs.current.delete(p.id);
              }}
              role="button"
              tabIndex={p.id === tabStop ? 0 : -1}
              aria-pressed={selected}
              aria-label={M.wheel.nodeAria(
                node.sessionName, node.tenantName, S.states[node.state].label, node.sent, node.received,
                talkedPartners(model, node), model.totalNumbers - 1,
              )}
              onPointerEnter={(e: PointerEvent) => { if (e.pointerType !== 'touch') onHover(p.id); }}
              onPointerLeave={() => onHover(null)}
              onFocus={() => { setRovingId(p.id); onHover(p.id); }}
              onBlur={() => onHover(null)}
              onKeyDown={(e: KeyboardEvent) => move(e, index)}
              onClick={(e: MouseEvent) => { e.stopPropagation(); onSelect(selected ? null : p.id); }}
              sx={{
                cursor: 'pointer',
                outline: 'none',
                opacity: opacityOf(p.id),
                ...fade,
                '&:focus-visible .focus-ring': { stroke: theme.palette.primary.main, strokeOpacity: 1 },
              }}
            >
              <circle cx={p.x} cy={p.y} r={Math.max(p.r + 2, Math.min(24, layout.spacing / 2))} fill="transparent" />
              <circle
                className="focus-ring"
                cx={p.x}
                cy={p.y}
                r={p.r + 4}
                fill="none"
                stroke={theme.palette.text.primary}
                strokeWidth={2.5}
                strokeOpacity={selected ? 0.85 : 0}
              />
              {/* Anel da cor do papel separa o ponto das linhas que chegam nele. */}
              <circle cx={p.x} cy={p.y} r={p.r} fill={color} stroke={theme.palette.background.paper} strokeWidth={2} />
              <AppIcon
                icon={WARMER_STATE_ICON[node.state]}
                x={p.x - icon / 2}
                y={p.y - icon / 2}
                width={icon}
                height={icon}
                strokeWidth={2.25}
                absoluteStrokeWidth={false}
                color={theme.palette.background.paper}
              />
            </Box>
          );
        })}
      </svg>
      <Box aria-hidden>
        {layout.points.map(label)}
        {!layout.flat && layout.groups.map((g) => {
          const left = Math.cos(g.angle) < -0.001;
          const start = layout.radius + layout.spacing * 0.46 + DENSE_LABEL + 14;
          const deg = (g.angle * 180) / Math.PI;
          const space = Math.max(48, Math.min(120, layout.height / 2 - start));
          // Nome de conta raramente cabe no raio que sobra: quebra em duas linhas quando o arco dela tem altura para isso.
          const lines = (g.size * layout.spacing * start) / layout.radius >= 32 ? 2 : 1;
          const groupLit = !lit || layout.points.some((p) => lit.has(p.id) && model.byId.get(p.id)?.tenantId === g.tenantId);
          return (
            <Box
              key={g.tenantId}
              sx={{
                position: 'absolute', pointerEvents: 'none', overflow: 'hidden', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines,
                left: layout.cx, top: layout.cy, width: space, lineHeight: '16px',
                fontSize: 11.5, fontWeight: 700, overflowWrap: 'anywhere', color: 'text.primary', opacity: groupLit ? 1 : 0.35, ...fade,
                textAlign: left ? 'right' : 'left',
                transformOrigin: '0 0',
                transform: `${left ? `rotate(${deg + 180}deg) translateX(${-start - space}px)` : `rotate(${deg}deg) translateX(${start}px)`} translateY(-50%)`,
              }}
            >
              <Blurred when={blurred} inline radius={4}>{g.name}</Blurred>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

