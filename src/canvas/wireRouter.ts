import { ComponentInstance, PinEdge, PinSpec, Point } from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import { GRID_SIZE, RectBox, snapToGrid } from './geometry';

function edgeVector(edge: PinEdge): Point {
  switch (edge) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'top':
      return { x: 0, y: -1 };
    case 'bottom':
      return { x: 0, y: 1 };
  }
}

function appendOrthogonal(pts: Point[], target: Point, preferHorizontalFirst = true) {
  const last = pts[pts.length - 1];
  if (last.x === target.x && last.y === target.y) return;
  if (last.x !== target.x && last.y !== target.y) {
    if (preferHorizontalFirst) {
      pts.push({ x: target.x, y: last.y });
    } else {
      pts.push({ x: last.x, y: target.y });
    }
  }
  pts.push(target);
}

export function deduplicateCollinear(pts: Point[]): Point[] {
  if (pts.length <= 2) return pts;
  const out: Point[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1];
    const curr = pts[i];
    if (prev.x === curr.x && prev.y === curr.y) continue;
    if (out.length >= 2) {
      const pprev = out[out.length - 2];
      const sameX = pprev.x === prev.x && prev.x === curr.x;
      const sameY = pprev.y === prev.y && prev.y === curr.y;
      if (sameX || sameY) {
        out[out.length - 1] = curr;
        continue;
      }
    }
    out.push(curr);
  }
  return out;
}

function segmentIntersectsRect(a: Point, b: Point, r: RectBox): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return maxX > r.x1 && minX < r.x2 && maxY > r.y1 && minY < r.y2;
}

function pathLength(pts: Point[]): number {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.abs(pts[i + 1].x - pts[i].x) + Math.abs(pts[i + 1].y - pts[i].y);
  }
  return total;
}

function pathHitsAnyObstacle(pts: Point[], obstacles: RectBox[]): boolean {
  if (obstacles.length === 0) return false;
  // Check middle segments (excluding the very first and last pin stubs touching endpoints)
  const startIdx = pts.length > 3 ? 1 : 0;
  const endIdx = pts.length > 3 ? pts.length - 2 : pts.length - 1;
  for (let i = startIdx; i < endIdx; i++) {
    for (const obs of obstacles) {
      if (segmentIntersectsRect(pts[i], pts[i + 1], obs)) {
        return true;
      }
    }
  }
  return false;
}

function pointInsideAnyObstacle(x: number, y: number, obstacles: RectBox[]): boolean {
  for (const r of obstacles) {
    if (x > r.x1 && x < r.x2 && y > r.y1 && y < r.y2) return true;
  }
  return false;
}

function aStarGridRoute(
  start: Point,
  goal: Point,
  obstacles: RectBox[],
): Point[] | null {
  const sx = snapToGrid(start.x);
  const sy = snapToGrid(start.y);
  const gx = snapToGrid(goal.x);
  const gy = snapToGrid(goal.y);

  const margin = GRID_SIZE * 10;
  let minX = Math.min(sx, gx) - margin;
  let maxX = Math.max(sx, gx) + margin;
  let minY = Math.min(sy, gy) - margin;
  let maxY = Math.max(sy, gy) + margin;
  for (const r of obstacles) {
    minX = Math.min(minX, r.x1 - GRID_SIZE * 3);
    maxX = Math.max(maxX, r.x2 + GRID_SIZE * 3);
    minY = Math.min(minY, r.y1 - GRID_SIZE * 3);
    maxY = Math.max(maxY, r.y2 + GRID_SIZE * 3);
  }

  interface Node {
    x: number;
    y: number;
    dir: number; // -1 none, 0..3
    g: number;
    f: number;
    parent: Node | null;
  }

  const dirs = [
    { dx: GRID_SIZE, dy: 0 },
    { dx: -GRID_SIZE, dy: 0 },
    { dx: 0, dy: GRID_SIZE },
    { dx: 0, dy: -GRID_SIZE },
  ];

  const keyOf = (x: number, y: number, d: number) => `${x},${y},${d}`;
  const open: Node[] = [
    {
      x: sx,
      y: sy,
      dir: -1,
      g: 0,
      f: Math.abs(gx - sx) + Math.abs(gy - sy),
      parent: null,
    },
  ];
  const bestG = new Map<string, number>();
  bestG.set(keyOf(sx, sy, -1), 0);

  let iterations = 0;
  const MAX_ITER = 1500;

  while (open.length > 0 && iterations++ < MAX_ITER) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];

    if (curr.x === gx && curr.y === gy) {
      const rev: Point[] = [];
      let n: Node | null = curr;
      while (n) {
        rev.push({ x: n.x, y: n.y });
        n = n.parent;
      }
      return deduplicateCollinear(rev.reverse());
    }

    for (let d = 0; d < 4; d++) {
      const nx = curr.x + dirs[d].dx;
      const ny = curr.y + dirs[d].dy;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
      if ((nx !== gx || ny !== gy) && pointInsideAnyObstacle(nx, ny, obstacles)) {
        continue;
      }
      const turnPenalty = curr.dir !== -1 && curr.dir !== d ? 12 : 0;
      const ng = curr.g + GRID_SIZE + turnPenalty;
      const k = keyOf(nx, ny, d);
      const prevBest = bestG.get(k);
      if (prevBest !== undefined && prevBest <= ng) continue;
      bestG.set(k, ng);
      const h = Math.abs(gx - nx) + Math.abs(gy - ny);
      open.push({ x: nx, y: ny, dir: d, g: ng, f: ng + h, parent: curr });
    }
  }

  return null;
}

/**
 * Computes a clean orthogonal Manhattan polyline between two pin positions,
 * strictly aligned to GRID_SIZE, avoiding component bodies when auto-routing,
 * and preserving user-edited bend waypoints when provided.
 */
export function computeOrthogonalPath(
  fromPos: Point & { edge: PinEdge },
  toPos: Point & { edge: PinEdge },
  waypoints: Point[] = [],
  obstacles: RectBox[] = [],
  options?: { fromIsJunction?: boolean; toIsJunction?: boolean },
): Point[] {
  const start = { x: snapToGrid(fromPos.x), y: snapToGrid(fromPos.y) };
  const end = { x: snapToGrid(toPos.x), y: snapToGrid(toPos.y) };

  if (waypoints.length > 0) {
    const pts: Point[] = [start];
    const firstDir = edgeVector(fromPos.edge);
    const horizontalStart = firstDir.x !== 0;
    for (let i = 0; i < waypoints.length; i++) {
      const snapped = { x: snapToGrid(waypoints[i].x), y: snapToGrid(waypoints[i].y) };
      appendOrthogonal(pts, snapped, i === 0 ? horizontalStart : i % 2 === 0);
    }
    const endDir = edgeVector(toPos.edge);
    appendOrthogonal(pts, end, endDir.y !== 0);
    return deduplicateCollinear(pts);
  }

  const v1 = edgeVector(fromPos.edge);
  const v2 = edgeVector(toPos.edge);
  const stub1 = options?.fromIsJunction ? 0 : GRID_SIZE;
  const stub2 = options?.toIsJunction ? 0 : GRID_SIZE;

  const p1: Point = { x: start.x + v1.x * stub1, y: start.y + v1.y * stub1 };
  const p2: Point = { x: end.x + v2.x * stub2, y: end.y + v2.y * stub2 };

  const candidates: Point[][] = [];
  const isHorizontalFrom = v1.x !== 0;
  const isHorizontalTo = v2.x !== 0;

  if (isHorizontalFrom && isHorizontalTo) {
    const forwardRight = fromPos.edge === 'right' && toPos.edge === 'left' && p1.x <= p2.x;
    const forwardLeft = fromPos.edge === 'left' && toPos.edge === 'right' && p1.x >= p2.x;
    if (forwardRight || forwardLeft) {
      const midX = snapToGrid((p1.x + p2.x) / 2);
      candidates.push(deduplicateCollinear([start, p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2, end]));
    } else if (Math.abs(p1.y - p2.y) >= GRID_SIZE * 2) {
      const midY = snapToGrid((p1.y + p2.y) / 2);
      candidates.push(deduplicateCollinear([start, p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2, end]));
    }
    const topDetourY = Math.min(p1.y, p2.y) - GRID_SIZE * 3;
    const botDetourY = Math.max(p1.y, p2.y) + GRID_SIZE * 3;
    candidates.push(deduplicateCollinear([start, p1, { x: p1.x, y: topDetourY }, { x: p2.x, y: topDetourY }, p2, end]));
    candidates.push(deduplicateCollinear([start, p1, { x: p1.x, y: botDetourY }, { x: p2.x, y: botDetourY }, p2, end]));
  } else if (!isHorizontalFrom && !isHorizontalTo) {
    const forwardDown = fromPos.edge === 'bottom' && toPos.edge === 'top' && p1.y <= p2.y;
    const forwardUp = fromPos.edge === 'top' && toPos.edge === 'bottom' && p1.y >= p2.y;
    if (forwardDown || forwardUp) {
      const midY = snapToGrid((p1.y + p2.y) / 2);
      candidates.push(deduplicateCollinear([start, p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2, end]));
    } else if (Math.abs(p1.x - p2.x) >= GRID_SIZE * 2) {
      const midX = snapToGrid((p1.x + p2.x) / 2);
      candidates.push(deduplicateCollinear([start, p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2, end]));
    }
    const rightDetourX = Math.max(p1.x, p2.x) + GRID_SIZE * 3;
    const leftDetourX = Math.min(p1.x, p2.x) - GRID_SIZE * 3;
    candidates.push(deduplicateCollinear([start, p1, { x: rightDetourX, y: p1.y }, { x: rightDetourX, y: p2.y }, p2, end]));
    candidates.push(deduplicateCollinear([start, p1, { x: leftDetourX, y: p1.y }, { x: leftDetourX, y: p2.y }, p2, end]));
  } else {
    candidates.push(deduplicateCollinear([start, p1, { x: p2.x, y: p1.y }, p2, end]));
    candidates.push(deduplicateCollinear([start, p1, { x: p1.x, y: p2.y }, p2, end]));
  }

  for (const cand of candidates) {
    if (!pathHitsAnyObstacle(cand, obstacles)) {
      return cand;
    }
  }

  // Fallback to bounded obstacle-avoiding grid A*
  if (obstacles.length > 0) {
    const routed = aStarGridRoute(p1, p2, obstacles);
    if (routed && routed.length >= 2) {
      return deduplicateCollinear([start, ...routed, end]);
    }
  }

  // Pick shortest candidate if A* exhausted budget
  let best = candidates[0];
  let bestLen = pathLength(best);
  for (let i = 1; i < candidates.length; i++) {
    const l = pathLength(candidates[i]);
    if (l < bestLen) {
      bestLen = l;
      best = candidates[i];
    }
  }
  return best;
}

export function distancePointToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

export function distanceToPolyline(p: Point, pts: Point[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distancePointToSegment(p, pts[i], pts[i + 1]);
    if (d < best) best = d;
  }
  return best;
}

export function closestPointOnPolyline(p: Point, pts: Point[]): Point {
  let bestPt = pts[0] ?? p;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const proj = { x: a.x + t * dx, y: a.y + t * dy };
    const d = Math.hypot(p.x - proj.x, p.y - proj.y);
    if (d < bestDist) {
      bestDist = d;
      bestPt = proj;
    }
  }
  return { x: snapToGrid(bestPt.x), y: snapToGrid(bestPt.y) };
}

export function findMovableSegmentIndex(
  p: Point,
  pts: Point[],
  tolerance: number,
): { index: number; orientation: 'horizontal' | 'vertical' } | null {
  for (let i = 1; i < pts.length - 2; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (distancePointToSegment(p, a, b) <= tolerance) {
      if (Math.abs(a.y - b.y) < 1) return { index: i, orientation: 'horizontal' };
      if (Math.abs(a.x - b.x) < 1) return { index: i, orientation: 'vertical' };
    }
  }
  return null;
}

const ACTIVE_OUTPUT_KINDS = new Set([
  'VCC',
  'INPUT_SWITCH',
  'PUSH_BUTTON',
  'CLOCK',
  'NOT',
  'BUFFER',
  'AND',
  'OR',
  'NAND',
  'NOR',
  'XOR',
  'MODULE_INPUT',
]);

export function isActiveDriverPin(
  comp: ComponentInstance,
  pin: PinSpec,
  registry: Record<string, CustomModuleDefinition>,
): boolean {
  if (comp.kind === 'CUSTOM_MODULE' && comp.moduleId && registry[comp.moduleId]) {
    return pin.direction === 'output';
  }
  return pin.direction === 'output' && ACTIVE_OUTPUT_KINDS.has(comp.kind);
}

export function checkPinConnectionCompatibility(
  fromComp: ComponentInstance,
  fromPin: PinSpec,
  toComp: ComponentInstance,
  toPin: PinSpec,
  registry: Record<string, CustomModuleDefinition>,
): { ok: true } | { ok: false; reason: string } {
  if (fromComp.id === toComp.id && fromPin.id === toPin.id) {
    return { ok: false, reason: 'Cannot connect a pin to itself.' };
  }
  if (
    (fromComp.kind === 'VCC' && toComp.kind === 'GROUND') ||
    (fromComp.kind === 'GROUND' && toComp.kind === 'VCC')
  ) {
    return {
      ok: false,
      reason: 'Short circuit prevented: +V cannot connect directly to Earth Ground without a load.',
    };
  }
  if (fromPin.direction === 'input' && toPin.direction === 'input') {
    return {
      ok: false,
      reason: 'Invalid link: connect an Output pin to an Input pin.',
    };
  }
  const fromActive = isActiveDriverPin(fromComp, fromPin, registry);
  const toActive = isActiveDriverPin(toComp, toPin, registry);
  if (fromActive && toActive) {
    return {
      ok: false,
      reason: 'Output conflict: two active outputs cannot drive the same wire directly.',
    };
  }
  return { ok: true };
}
