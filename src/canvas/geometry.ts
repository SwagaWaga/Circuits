import { ComponentInstance, PinEdge, PinSpec, Point, Rotation } from '../types/circuit';
import { CustomModuleDefinition, ModulePinConfig } from '../types/module';
import { getStaticComponentBounds, getStaticPins } from '../engine/primitives';

export const GRID_SIZE = 20;

export function snapToGrid(value: number): number {
  const res = Math.round(value / GRID_SIZE) * GRID_SIZE;
  return res === 0 ? 0 : res;
}

export function snapPointToGrid(p: Point): Point {
  return { x: snapToGrid(p.x), y: snapToGrid(p.y) };
}

export function rotateOffset(dx: number, dy: number, rotation: Rotation): Point {
  switch (rotation) {
    case 0:
      return { x: dx, y: dy };
    case 90:
      return { x: -dy, y: dx };
    case 180:
      return { x: -dx, y: -dy };
    case 270:
      return { x: dy, y: -dx };
  }
}

const EDGE_ORDER: PinEdge[] = ['top', 'right', 'bottom', 'left'];

export function rotateEdge(edge: PinEdge, rotation: Rotation): PinEdge {
  const steps = rotation / 90;
  const idx = EDGE_ORDER.indexOf(edge);
  return EDGE_ORDER[(idx + steps) % 4];
}

/**
 * Generates grid-aligned symmetric offsets (all exact multiples of GRID_SIZE)
 * for `count` pins along a module edge.
 */
export function getGridPinOffsets(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const offsets: number[] = [];
  if (count % 2 === 1) {
    const half = (count - 1) / 2;
    for (let i = -half; i <= half; i++) {
      offsets.push(i * GRID_SIZE);
    }
  } else {
    const half = count / 2;
    for (let i = -half; i <= half; i++) {
      if (i !== 0) offsets.push(i * GRID_SIZE);
    }
  }
  return offsets;
}

export function computeModuleBounds(def: CustomModuleDefinition): { halfW: number; halfH: number } {
  const byEdge: Record<PinEdge, ModulePinConfig[]> = {
    left: [],
    right: [],
    top: [],
    bottom: [],
  };
  for (const p of def.pins) {
    byEdge[p.edge].push(p);
  }
  const maxVert = Math.max(byEdge.left.length, byEdge.right.length, 1);
  const maxHoriz = Math.max(byEdge.top.length, byEdge.bottom.length, 1);

  const labelLen = Math.max(def.shortLabel.length, 3);
  const minHalfWForLabel = Math.ceil((labelLen * 9 + 28) / 2 / GRID_SIZE) * GRID_SIZE;
  const minHalfWForPins =
    maxHoriz <= 1 ? 40 : (Math.ceil((maxHoriz + 1) / 2) + 1) * GRID_SIZE;
  const minHalfHForPins =
    maxVert <= 1 ? 40 : (Math.ceil((maxVert + 1) / 2) + 1) * GRID_SIZE;

  let halfW = Math.max(40, minHalfWForLabel, minHalfWForPins);
  let halfH = Math.max(40, minHalfHForPins);

  if (def.shape === 'compact_square') {
    const sq = Math.max(halfW, halfH, 40);
    halfW = sq;
    halfH = sq;
  } else if (def.shape === 'alu_trapezoid') {
    halfW = Math.max(halfW, 60);
    halfH = Math.max(halfH, 60);
  } else if (def.shape === 'hexagon') {
    halfW = Math.max(halfW, 60);
    halfH = Math.max(halfH, 40);
  } else if (def.shape === 'pill') {
    halfW = Math.max(halfW, 60);
  }

  return { halfW, halfH };
}

export function getCustomModulePins(def: CustomModuleDefinition): PinSpec[] {
  const { halfW, halfH } = computeModuleBounds(def);
  const byEdge: Record<PinEdge, ModulePinConfig[]> = {
    left: [],
    right: [],
    top: [],
    bottom: [],
  };
  for (const p of def.pins) {
    byEdge[p.edge].push(p);
  }
  (Object.keys(byEdge) as PinEdge[]).forEach((edge) => {
    byEdge[edge].sort((a, b) => a.order - b.order);
  });

  const result: PinSpec[] = [];
  (['left', 'right', 'top', 'bottom'] as PinEdge[]).forEach((edge) => {
    const pins = byEdge[edge];
    const offsets = getGridPinOffsets(pins.length);
    pins.forEach((pin, idx) => {
      const off = offsets[idx] ?? 0;
      let dx = 0;
      let dy = 0;
      if (edge === 'left') {
        dx = -(halfW + GRID_SIZE);
        dy = off;
      } else if (edge === 'right') {
        dx = halfW + GRID_SIZE;
        dy = off;
      } else if (edge === 'top') {
        dx = off;
        dy = -(halfH + GRID_SIZE);
      } else {
        dx = off;
        dy = halfH + GRID_SIZE;
      }
      result.push({
        id: pin.id,
        label: pin.label,
        direction: pin.direction,
        dx,
        dy,
        edge,
      });
    });
  });

  return result;
}

export function getComponentBounds(
  comp: ComponentInstance,
  registry: Record<string, CustomModuleDefinition>,
): { halfW: number; halfH: number } {
  const raw =
    comp.kind === 'CUSTOM_MODULE' && comp.moduleId && registry[comp.moduleId]
      ? computeModuleBounds(registry[comp.moduleId])
      : getStaticComponentBounds(comp.kind);

  if (comp.rotation === 90 || comp.rotation === 270) {
    return { halfW: raw.halfH, halfH: raw.halfW };
  }
  return raw;
}

export function getComponentUnrotatedBounds(
  comp: ComponentInstance,
  registry: Record<string, CustomModuleDefinition>,
): { halfW: number; halfH: number } {
  if (comp.kind === 'CUSTOM_MODULE' && comp.moduleId && registry[comp.moduleId]) {
    return computeModuleBounds(registry[comp.moduleId]);
  }
  return getStaticComponentBounds(comp.kind);
}

export function getComponentPins(
  comp: ComponentInstance,
  registry: Record<string, CustomModuleDefinition>,
): PinSpec[] {
  if (comp.kind === 'CUSTOM_MODULE' && comp.moduleId && registry[comp.moduleId]) {
    return getCustomModulePins(registry[comp.moduleId]);
  }
  return getStaticPins(comp.kind);
}

export function getWorldPinPosition(
  comp: ComponentInstance,
  pinId: string,
  registry: Record<string, CustomModuleDefinition>,
): (Point & { edge: PinEdge; pin: PinSpec }) | null {
  const pins = getComponentPins(comp, registry);
  const pin = pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const offset = rotateOffset(pin.dx, pin.dy, comp.rotation);
  return {
    x: comp.x + offset.x,
    y: comp.y + offset.y,
    edge: rotateEdge(pin.edge, comp.rotation),
    pin,
  };
}

export interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function getComponentObstacleBox(
  comp: ComponentInstance,
  registry: Record<string, CustomModuleDefinition>,
  padding = 8,
): RectBox {
  const { halfW, halfH } = getComponentBounds(comp, registry);
  return {
    x1: comp.x - halfW - padding,
    y1: comp.y - halfH - padding,
    x2: comp.x + halfW + padding,
    y2: comp.y + halfH + padding,
  };
}

export function doBoundsOverlap(
  posA: Point,
  boundsA: { halfW: number; halfH: number },
  posB: Point,
  boundsB: { halfW: number; halfH: number },
  padding = 12,
): boolean {
  return (
    Math.abs(posA.x - posB.x) < boundsA.halfW + boundsB.halfW + padding &&
    Math.abs(posA.y - posB.y) < boundsA.halfH + boundsB.halfH + padding
  );
}

export function hasComponentOverlap(
  candidatePos: Point,
  candidateComp: Pick<ComponentInstance, 'kind' | 'rotation' | 'moduleId'>,
  existing: ComponentInstance[],
  registry: Record<string, CustomModuleDefinition>,
  ignoreIds?: Set<string>,
): boolean {
  if (candidateComp.kind === 'JUNCTION') return false;
  const candBounds = getComponentBounds(
    { id: '__cand__', x: candidatePos.x, y: candidatePos.y, ...candidateComp },
    registry,
  );
  for (const other of existing) {
    if (ignoreIds?.has(other.id) || other.kind === 'JUNCTION') continue;
    const otherBounds = getComponentBounds(other, registry);
    if (doBoundsOverlap(candidatePos, candBounds, other, otherBounds, 12)) {
      return true;
    }
  }
  return false;
}

export function findNearestFreeSpot(
  desiredPos: Point,
  candidateComp: Pick<ComponentInstance, 'kind' | 'rotation' | 'moduleId'>,
  existing: ComponentInstance[],
  registry: Record<string, CustomModuleDefinition>,
  ignoreIds?: Set<string>,
): Point {
  const start = snapPointToGrid(desiredPos);
  if (!hasComponentOverlap(start, candidateComp, existing, registry, ignoreIds)) {
    return start;
  }

  for (let radius = 1; radius <= 20; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const probe = {
          x: start.x + dx * GRID_SIZE,
          y: start.y + dy * GRID_SIZE,
        };
        if (!hasComponentOverlap(probe, candidateComp, existing, registry, ignoreIds)) {
          return probe;
        }
      }
    }
  }
  return start;
}
