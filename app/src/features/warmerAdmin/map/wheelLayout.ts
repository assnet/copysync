import type { WarmerMapNode } from '../types';

/** Até aqui o rótulo fica deitado ao lado do ponto; acima, gira para fora do círculo. */
export const FLAT_LABELS_MAX = 16;

const TAU = Math.PI * 2;
/** Espaço entre contas, em "lugares" do círculo. */
const GROUP_GAP = 0.7;

export interface WheelPoint {
  id: string;
  /** Radianos; 0 = direita, −π/2 = topo. */
  angle: number;
  x: number;
  y: number;
  /** Raio do ponto (cresce com a fase). */
  r: number;
}

export interface WheelGroup {
  tenantId: string;
  name: string;
  /** Posição do rótulo da conta. */
  angle: number;
  /** Arco que abraça os números da conta. */
  arc: string;
  size: number;
}

export interface WheelLayout {
  width: number;
  height: number;
  cx: number;
  cy: number;
  radius: number;
  flat: boolean;
  points: WheelPoint[];
  groups: WheelGroup[];
  /** Distância entre dois vizinhos no círculo. */
  spacing: number;
}

const at = (cx: number, cy: number, r: number, angle: number) => ({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
const fix = (n: number) => Math.round(n * 100) / 100;

function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const start = at(cx, cy, r, from);
  const end = at(cx, cy, r, to);
  return `M${fix(start.x)} ${fix(start.y)}A${fix(r)} ${fix(r)} 0 ${to - from > Math.PI ? 1 : 0} 1 ${fix(end.x)} ${fix(end.y)}`;
}

/**
 * Posição de cada número no círculo, na ordem recebida (já agrupada por conta), começando no topo e seguindo o
 * relógio. As medidas são em px da tela: o texto e as espessuras não encolhem junto com o desenho.
 */
export function wheelLayout(nodes: readonly WarmerMapNode[], width: number): WheelLayout {
  const flat = nodes.length <= FLAT_LABELS_MAX;
  const labelSpace = flat ? Math.min(168, width * 0.26) : Math.min(216, width * 0.26);
  const radius = Math.max(70, Math.min(flat ? 220 : 230, width / 2 - labelSpace));
  const height = flat ? radius * 2 + 152 : radius * 2 + labelSpace * 2;
  const cx = width / 2;
  const cy = height / 2;

  const byTenant: { tenantId: string; name: string; ids: WarmerMapNode[] }[] = [];
  for (const node of nodes) {
    const last = byTenant[byTenant.length - 1];
    if (last?.tenantId === node.tenantId) last.ids.push(node);
    else byTenant.push({ tenantId: node.tenantId, name: node.tenantName, ids: [node] });
  }

  const gap = byTenant.length > 1 ? GROUP_GAP : 0;
  const step = nodes.length === 0 ? 0 : TAU / (nodes.length + gap * byTenant.length);
  const spacing = nodes.length > 1 ? 2 * radius * Math.sin(Math.min(step, Math.PI) / 2) : radius;
  const maxR = Math.min(18, spacing * 0.46);

  const points: WheelPoint[] = [];
  const groups: WheelGroup[] = [];
  let cursor = -Math.PI / 2;
  for (const { tenantId, name, ids } of byTenant) {
    const first = cursor;
    for (const node of ids) {
      const growth = (Math.min(Math.max(node.phase, 1), 4) - 1) / 3;
      points.push({ id: node.id, angle: cursor, ...at(cx, cy, radius, cursor), r: maxR * (0.68 + 0.32 * growth) });
      cursor += step;
    }
    const last = cursor - step;
    const pad = Math.min(step * 0.4, 0.16);
    groups.push({
      tenantId,
      name,
      angle: (first + last) / 2,
      arc: arcPath(cx, cy, radius + maxR + 6, first - pad, last + pad),
      size: ids.length,
    });
    cursor += step * gap;
  }
  return { width, height, cx, cy, radius, flat, points, groups, spacing };
}

/**
 * Curva entre dois pontos cortada ao meio: cada metade começa em quem enviou, então a espessura dela é o que ESSE
 * lado mandou. Vizinhos fazem uma curva rasa; opostos, quase uma reta.
 */
export function linkHalves(layout: WheelLayout, a: WheelPoint, b: WheelPoint): { fromA: string; fromB: string; whole: string } {
  const pull = 0.22;
  const control = {
    x: layout.cx + ((a.x + b.x) / 2 - layout.cx) * pull,
    y: layout.cy + ((a.y + b.y) / 2 - layout.cy) * pull,
  };
  const mid = (p: { x: number; y: number }, q: { x: number; y: number }) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const ca = mid(a, control);
  const cb = mid(b, control);
  const center = mid(ca, cb);
  const path = (p: { x: number; y: number }, c: { x: number; y: number }, q: { x: number; y: number }) =>
    `M${fix(p.x)} ${fix(p.y)}Q${fix(c.x)} ${fix(c.y)} ${fix(q.x)} ${fix(q.y)}`;
  return { fromA: path(a, ca, center), fromB: path(b, cb, center), whole: path(a, control, b) };
}

const MIN_WIDTH = 1.25;

/** Espessura pela raiz do volume, com teto que diminui quando há muitos números. 0 = sem envio. */
export function linkWidth(sent: number, maxSent: number, numbers: number): number {
  if (sent <= 0 || maxSent <= 0) return 0;
  const top = Math.max(3, 14 - numbers * 0.22);
  return MIN_WIDTH + (top - MIN_WIDTH) * Math.sqrt(sent / maxSent);
}

/** Três volumes redondos para a legenda de espessura (menos quando o máximo é pequeno). */
export function widthReferences(maxSent: number): number[] {
  if (maxSent <= 0) return [];
  return [...new Set([Math.max(1, Math.round(maxSent * 0.1)), Math.max(1, Math.round(maxSent * 0.4)), maxSent])];
}
