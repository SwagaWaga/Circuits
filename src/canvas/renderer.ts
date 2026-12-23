import {
  BoardState,
  ComponentInstance,
  PinEdge,
  PinEndpointKey,
  PinSpec,
  Point,
  ThemeMode,
  Wire,
} from '../types/circuit';
import { CustomModuleDefinition, ModuleShape } from '../types/module';
import { ModuleRuntime } from '../engine/compiler';
import {
  getByteDisplayValue,
  getHexDisplayValue,
  getNetStateForPin,
  getPinValue,
  isLightbulbLit,
} from '../engine/simulator';
import { PRIMITIVE_CATALOG } from '../engine/primitives';
import {
  getComponentBounds,
  getComponentObstacleBox,
  getComponentPins,
  getComponentUnrotatedBounds,
  getWorldPinPosition,
  GRID_SIZE,
  RectBox,
} from './geometry';
import { computeOrthogonalPath } from './wireRouter';

export interface ViewportTransform {
  panX: number;
  panY: number;
  zoom: number;
}

export interface CanvasRenderOptions {
  board: BoardState;
  runtime: ModuleRuntime | null;
  registry: Record<string, CustomModuleDefinition>;
  viewport: ViewportTransform;
  theme: ThemeMode;
  showHiddenRails: boolean;
  selectedComponentIds: Set<string>;
  selectedWireId: string | null;
  hoveredPin: PinEndpointKey | null;
  hoveredPinCompatibility?: { ok: boolean; reason?: string } | null;
  hoveredComponentId: string | null;
  hoveredWireSnap?: { wireId: string; point: Point } | null;
  wireDraft: {
    from: PinEndpointKey;
    waypoints: Point[];
    cursorWorld: Point;
  } | null;
  marqueeBox: { start: Point; end: Point } | null;
  collisionWarning?: boolean;
  animTimeMs: number;
  isSimRunning: boolean;
}

interface PaletteColors {
  bg: string;
  gridMinor: string;
  gridMajor: string;
  ink: string;
  inkMuted: string;
  chipFill: string;
  chipAltFill: string;
  wireLow: string;
  wireHigh: string;
  wireGlow: string;
  selection: string;
  vcc: string;
  gnd: string;
  inputAccent: string;
  validSnap: string;
  lampGlow: string;
  bulbGlass: string;
}

function getThemeColors(theme: ThemeMode): PaletteColors {
  if (theme === 'pcb') {
    return {
      bg: '#0b1318',
      gridMinor: '#13212a',
      gridMajor: '#1b2f3c',
      ink: '#d7e6ee',
      inkMuted: '#7a98a8',
      chipFill: '#14232c',
      chipAltFill: '#192b36',
      wireLow: '#4f6d7d',
      wireHigh: '#ff4757',
      wireGlow: 'rgba(255, 71, 87, 0.45)',
      selection: '#38bdf8',
      vcc: '#ff4757',
      gnd: '#38bdf8',
      inputAccent: '#38bdf8',
      validSnap: '#10b981',
      lampGlow: '#fbbf24',
      bulbGlass: '#1b2d38',
    };
  }
  return {
    bg: '#f7f3e9',
    gridMinor: '#eae2cf',
    gridMajor: '#d8ceb7',
    ink: '#1e1b18',
    inkMuted: '#63594b',
    chipFill: '#fcf9f2',
    chipAltFill: '#efe8d7',
    wireLow: '#2b2623',
    wireHigh: '#d92b2b',
    wireGlow: 'rgba(217, 43, 43, 0.28)',
    selection: '#1d4ed8',
    vcc: '#d92b2b',
    gnd: '#1d4ed8',
    inputAccent: '#1d4ed8',
    validSnap: '#15803d',
    lampGlow: '#f59e0b',
    bulbGlass: '#fffdf7',
  };
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: ViewportTransform,
  colors: PaletteColors,
) {
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);

  const step = GRID_SIZE * viewport.zoom;
  if (step < 5) return;

  const offsetX = ((viewport.panX % step) + step) % step;
  const offsetY = ((viewport.panY % step) + step) % step;
  const majorStep = step * 5;
  const majorOffsetX = ((viewport.panX % majorStep) + majorStep) % majorStep;
  const majorOffsetY = ((viewport.panY % majorStep) + majorStep) % majorStep;

  ctx.strokeStyle = colors.gridMinor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = offsetX; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = offsetY; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  ctx.strokeStyle = colors.gridMajor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = majorOffsetX; x < width; x += majorStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = majorOffsetY; y < height; y += majorStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

function drawPolyline(ctx: CanvasRenderingContext2D, pts: Point[]) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

function drawAnimatedSignalDots(
  ctx: CanvasRenderingContext2D,
  pts: Point[],
  animTimeMs: number,
  color: string,
) {
  if (pts.length < 2) return;
  const spacing = 28;
  const phase = (animTimeMs * 0.045) % spacing;

  ctx.fillStyle = color;
  let accum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1) continue;

    let d = spacing - ((accum - phase + spacing * 1000) % spacing);
    if (d === spacing) d = 0;
    while (d <= segLen) {
      const t = d / segLen;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      ctx.beginPath();
      ctx.arc(x, y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      d += spacing;
    }
    accum += segLen;
  }
}

function drawEarthSymbol(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  scale = 1,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 8);
  ctx.moveTo(-11, 8);
  ctx.lineTo(11, 8);
  ctx.moveTo(-7, 13);
  ctx.lineTo(7, 13);
  ctx.moveTo(-3, 18);
  ctx.lineTo(3, 18);
  ctx.stroke();
  ctx.restore();
}

function drawPadlockBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colors: PaletteColors,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = colors.chipAltFill;
  ctx.strokeStyle = colors.inkMuted;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tiny shackle + lock body
  ctx.strokeStyle = colors.inkMuted;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -1.5, 2.2, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = colors.inkMuted;
  ctx.fillRect(-3, -1, 6, 4.5);
  ctx.restore();
}

function drawHiddenPowerRails(
  ctx: CanvasRenderingContext2D,
  comp: ComponentInstance,
  halfW: number,
  halfH: number,
  colors: PaletteColors,
) {
  const meta = PRIMITIVE_CATALOG[comp.kind];
  if (!meta?.hasHiddenVcc && !meta?.hasHiddenGnd) return;

  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.font = '600 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (meta.hasHiddenVcc) {
    ctx.strokeStyle = colors.vcc;
    ctx.fillStyle = colors.vcc;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -halfH);
    ctx.lineTo(0, -halfH - 16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(0, -halfH - 18, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText('+V', 14, -halfH - 14);
  }

  if (meta.hasHiddenGnd) {
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = colors.gnd;
    ctx.fillStyle = colors.gnd;
    ctx.lineWidth = 1.5;
    const xOff = comp.kind === 'RELAY' ? -16 : 0;
    ctx.beginPath();
    ctx.moveTo(xOff, halfH);
    ctx.lineTo(xOff, halfH + 10);
    ctx.stroke();
    ctx.setLineDash([]);
    drawEarthSymbol(ctx, xOff, halfH + 10, colors.gnd, 0.55);
    ctx.fillText('GND', xOff + (halfW > 20 ? 18 : 16), halfH + 14);
  }

  ctx.restore();
}

function traceCustomModulePath(
  ctx: CanvasRenderingContext2D,
  shape: ModuleShape,
  hw: number,
  hh: number,
) {
  ctx.beginPath();
  switch (shape) {
    case 'ic_rect':
    case 'compact_square': {
      ctx.roundRect(-hw, -hh, hw * 2, hh * 2, 6);
      break;
    }
    case 'pill': {
      const r = Math.min(hh, hw * 0.6);
      ctx.roundRect(-hw, -hh, hw * 2, hh * 2, r);
      break;
    }
    case 'hexagon': {
      const inset = 14;
      ctx.moveTo(-hw + inset, -hh);
      ctx.lineTo(hw - inset, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(hw - inset, hh);
      ctx.lineTo(-hw + inset, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      break;
    }
    case 'alu_trapezoid': {
      const slant = Math.min(18, hh * 0.35);
      const notch = Math.min(16, hh * 0.3);
      ctx.moveTo(-hw, -hh);
      ctx.lineTo(hw, -hh + slant);
      ctx.lineTo(hw, hh - slant);
      ctx.lineTo(-hw, hh);
      ctx.lineTo(-hw, notch);
      ctx.lineTo(-hw + notch, 0);
      ctx.lineTo(-hw, -notch);
      ctx.closePath();
      break;
    }
    case 'logic_block': {
      const ch = 10;
      ctx.moveTo(-hw + ch, -hh);
      ctx.lineTo(hw - ch, -hh);
      ctx.lineTo(hw, -hh + ch);
      ctx.lineTo(hw, hh - ch);
      ctx.lineTo(hw - ch, hh);
      ctx.lineTo(-hw + ch, hh);
      ctx.lineTo(-hw, hh - ch);
      ctx.lineTo(-hw, -hh + ch);
      ctx.closePath();
      break;
    }
  }
}

function drawSevenSegment(
  ctx: CanvasRenderingContext2D,
  val: number,
  colors: PaletteColors,
) {
  const LUT = [
    0b1111110, 0b0110000, 0b1101101, 0b1111001, 0b0110011, 0b1011011,
    0b1011111, 0b1110000, 0b1111111, 0b1111011, 0b1110111, 0b0011111,
    0b1001110, 0b0111101, 0b1001111, 0b1000111,
  ];
  const mask = LUT[val & 0xf];
  const w = 22;
  const h = 18;
  const segs: Array<{ bit: number; x1: number; y1: number; x2: number; y2: number }> = [
    { bit: 6, x1: -w / 2, y1: -h, x2: w / 2, y2: -h },
    { bit: 5, x1: w / 2, y1: -h, x2: w / 2, y2: 0 },
    { bit: 4, x1: w / 2, y1: 0, x2: w / 2, y2: h },
    { bit: 3, x1: -w / 2, y1: h, x2: w / 2, y2: h },
    { bit: 2, x1: -w / 2, y1: 0, x2: -w / 2, y2: h },
    { bit: 1, x1: -w / 2, y1: -h, x2: -w / 2, y2: 0 },
    { bit: 0, x1: -w / 2, y1: 0, x2: w / 2, y2: 0 },
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  for (const s of segs) {
    const on = ((mask >> s.bit) & 1) === 1;
    ctx.strokeStyle = on ? colors.wireHigh : colors.gridMajor;
    ctx.shadowColor = on ? colors.wireHigh : 'transparent';
    ctx.shadowBlur = on ? 8 : 0;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGateBody(
  ctx: CanvasRenderingContext2D,
  comp: ComponentInstance,
  colors: PaletteColors,
  activeOut: boolean,
) {
  ctx.fillStyle = colors.chipFill;
  ctx.strokeStyle = activeOut ? colors.wireHigh : colors.ink;
  ctx.lineWidth = 2;

  switch (comp.kind) {
    case 'NOT':
    case 'BUFFER': {
      const hasBubble = comp.kind === 'NOT';
      const tipX = hasBubble ? 18 : 26;
      ctx.beginPath();
      ctx.moveTo(-26, -18);
      ctx.lineTo(tipX, 0);
      ctx.lineTo(-26, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (hasBubble) {
        ctx.beginPath();
        ctx.arc(23, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'AND':
    case 'NAND': {
      const hasBubble = comp.kind === 'NAND';
      const rightX = hasBubble ? 2 : 8;
      ctx.beginPath();
      ctx.moveTo(-28, -26);
      ctx.lineTo(rightX, -26);
      ctx.arc(rightX, 0, 26, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(-28, 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (hasBubble) {
        ctx.beginPath();
        ctx.arc(32, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'OR':
    case 'NOR':
    case 'XOR': {
      const isXor = comp.kind === 'XOR';
      const hasBubble = comp.kind === 'NOR';
      const tipX = hasBubble ? 24 : 30;
      const bodyStart = isXor ? -22 : -28;

      ctx.beginPath();
      ctx.moveTo(bodyStart, -26);
      ctx.quadraticCurveTo(4, -26, tipX, 0);
      ctx.quadraticCurveTo(4, 26, bodyStart, 26);
      ctx.quadraticCurveTo(bodyStart + 14, 0, bodyStart, -26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isXor) {
        ctx.beginPath();
        ctx.moveTo(-30, -26);
        ctx.quadraticCurveTo(-16, 0, -30, 26);
        ctx.stroke();
      }

      if (hasBubble) {
        ctx.beginPath();
        ctx.arc(29, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }
}

function drawPinLeadAndNode(
  ctx: CanvasRenderingContext2D,
  comp: ComponentInstance,
  pin: PinSpec,
  halfW: number,
  halfH: number,
  isHigh: boolean,
  isHovered: boolean,
  compat: { ok: boolean; reason?: string } | null | undefined,
  colors: PaletteColors,
  showLabel: boolean,
) {
  if (comp.kind === 'JUNCTION') return;

  let bx = pin.dx;
  let by = pin.dy;
  if (pin.edge === 'left') bx = -halfW;
  else if (pin.edge === 'right') bx = halfW;
  else if (pin.edge === 'top') by = -halfH;
  else if (pin.edge === 'bottom') by = halfH;

  ctx.save();
  ctx.strokeStyle = isHigh ? colors.wireHigh : colors.ink;
  ctx.lineWidth = isHigh ? 2.5 : 2;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(pin.dx, pin.dy);
  ctx.stroke();

  // Magnetic snap / compatibility halo when wiring
  if (isHovered && compat) {
    ctx.save();
    ctx.strokeStyle = compat.ok ? colors.validSnap : colors.wireHigh;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pin.dx, pin.dy, 9.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Distinct pin semantics: Inputs = square/ring socket; Outputs = solid circle; Ground/Passive = diamond/ring
  const strokeCol = isHovered
    ? compat
      ? compat.ok
        ? colors.validSnap
        : colors.wireHigh
      : colors.selection
    : isHigh
      ? colors.wireHigh
      : pin.direction === 'input'
        ? colors.inputAccent
        : pin.id === 'gnd'
          ? colors.gnd
          : colors.ink;

  ctx.lineWidth = isHovered ? 2.5 : 1.8;
  ctx.strokeStyle = strokeCol;

  if (pin.direction === 'input') {
    ctx.fillStyle = isHigh ? colors.wireHigh : colors.chipFill;
    const r = isHovered ? 4.8 : 3.8;
    ctx.beginPath();
    ctx.rect(pin.dx - r, pin.dy - r, r * 2, r * 2);
    ctx.fill();
    ctx.stroke();
  } else if (pin.direction === 'passive') {
    ctx.fillStyle = isHigh ? colors.wireHigh : colors.chipFill;
    const r = isHovered ? 5.5 : 4.5;
    ctx.beginPath();
    ctx.moveTo(pin.dx, pin.dy - r);
    ctx.lineTo(pin.dx + r, pin.dy);
    ctx.lineTo(pin.dx, pin.dy + r);
    ctx.lineTo(pin.dx - r, pin.dy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = isHigh ? colors.wireHigh : colors.ink;
    ctx.beginPath();
    ctx.arc(pin.dx, pin.dy, isHovered ? 5.5 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    if (isHovered) ctx.stroke();
  }

  if (showLabel && pin.label) {
    ctx.fillStyle = isHigh ? colors.wireHigh : colors.inkMuted;
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    if (pin.edge === 'left') {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.label, -halfW + 5, pin.dy);
    } else if (pin.edge === 'right') {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.label, halfW - 5, pin.dy);
    } else if (pin.edge === 'top') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(pin.label, pin.dx, -halfH + 4);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(pin.label, pin.dx, halfH - 4);
    }
  }
  ctx.restore();
}

function drawComponent(
  ctx: CanvasRenderingContext2D,
  comp: ComponentInstance,
  opts: CanvasRenderOptions,
  colors: PaletteColors,
) {
  const {
    runtime,
    registry,
    selectedComponentIds,
    hoveredComponentId,
    hoveredPin,
    hoveredPinCompatibility,
    showHiddenRails,
    collisionWarning,
  } = opts;
  const isSelected = selectedComponentIds.has(comp.id);
  const isHovered = hoveredComponentId === comp.id;

  if (comp.kind === 'JUNCTION') {
    const netState = runtime ? getNetStateForPin(runtime, comp.id, 'j') : null;
    const isHigh = netState?.value === 1;
    const pinHovered =
      hoveredPin?.componentId === comp.id && hoveredPin?.pinId === 'j';
    ctx.save();
    if (isSelected || isHovered || pinHovered) {
      ctx.strokeStyle = colors.selection;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(comp.x, comp.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = isHigh ? colors.wireHigh : colors.ink;
    ctx.beginPath();
    ctx.arc(comp.x, comp.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const { halfW, halfH } = getComponentUnrotatedBounds(comp, registry);
  const pins = getComponentPins(comp, registry);
  const customDef =
    comp.kind === 'CUSTOM_MODULE' && comp.moduleId ? registry[comp.moduleId] : undefined;

  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate((comp.rotation * Math.PI) / 180);

  // Selection or collision halo
  if (isSelected || isHovered) {
    ctx.save();
    ctx.strokeStyle =
      collisionWarning && isSelected ? colors.wireHigh : colors.selection;
    ctx.lineWidth = isSelected ? 2.2 : 1.25;
    ctx.setLineDash(isSelected ? [] : [4, 3]);
    ctx.strokeRect(-halfW - 8, -halfH - 8, (halfW + 8) * 2, (halfH + 8) * 2);
    ctx.restore();
  }

  if (showHiddenRails && comp.kind !== 'CUSTOM_MODULE') {
    drawHiddenPowerRails(ctx, comp, halfW, halfH, colors);
  }

  for (const pin of pins) {
    const netState = runtime ? getNetStateForPin(runtime, comp.id, pin.id) : null;
    const isHigh = netState?.value === 1;
    const pinHovered =
      hoveredPin?.componentId === comp.id && hoveredPin?.pinId === pin.id;
    const showPinLabel =
      comp.kind === 'CUSTOM_MODULE' ||
      comp.kind === 'RELAY' ||
      comp.kind === 'HEX_DISPLAY' ||
      comp.kind === 'BYTE_DISPLAY' ||
      comp.kind === 'LIGHTBULB' ||
      comp.kind === 'SPST_SWITCH';
    drawPinLeadAndNode(
      ctx,
      comp,
      pin,
      halfW,
      halfH,
      isHigh,
      pinHovered,
      pinHovered ? hoveredPinCompatibility : null,
      colors,
      showPinLabel,
    );
  }

  switch (comp.kind) {
    case 'VCC': {
      ctx.fillStyle = colors.chipFill;
      ctx.strokeStyle = colors.vcc;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = colors.vcc;
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+V', 0, 1);
      break;
    }

    case 'GROUND': {
      drawEarthSymbol(ctx, 0, -14, colors.gnd, 1.35);
      ctx.fillStyle = colors.gnd;
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GND', 0, 19);
      break;
    }

    case 'INPUT_SWITCH':
    case 'MODULE_INPUT': {
      const val = runtime
        ? getPinValue(runtime, comp.id, 'out')
        : (comp.initialValue ?? 0);
      const on = val === 1;
      const isModPin = comp.kind === 'MODULE_INPUT';

      ctx.fillStyle = on ? colors.chipAltFill : colors.chipFill;
      ctx.strokeStyle = on ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;

      if (isModPin) {
        ctx.beginPath();
        ctx.moveTo(-halfW, -halfH);
        ctx.lineTo(halfW - 10, -halfH);
        ctx.lineTo(halfW, 0);
        ctx.lineTo(halfW - 10, halfH);
        ctx.lineTo(-halfW, halfH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 6);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = on ? colors.wireHigh : colors.inkMuted;
      ctx.beginPath();
      ctx.roundRect(-16, -9, 32, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(on ? 7 : -7, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(on ? '1' : '0', on ? -7 : 7, 3.5);
      break;
    }

    case 'SPST_SWITCH': {
      const st = runtime?.primitiveStates.get(comp.id);
      const closed = st ? st.interactiveValue === 1 : comp.initialValue === 1;
      const inHigh = runtime ? getPinValue(runtime, comp.id, 'in') === 1 : false;

      ctx.fillStyle = colors.chipFill;
      ctx.strokeStyle = inHigh && closed ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = colors.ink;
      ctx.beginPath();
      ctx.arc(-15, 5, 3.2, 0, Math.PI * 2);
      ctx.arc(15, 5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = closed ? (inHigh ? colors.wireHigh : colors.ink) : colors.inkMuted;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-15, 5);
      if (closed) {
        ctx.lineTo(15, 5);
      } else {
        ctx.lineTo(11, -10);
      }
      ctx.stroke();
      break;
    }

    case 'PUSH_BUTTON': {
      const val = runtime ? getPinValue(runtime, comp.id, 'out') : 0;
      const on = val === 1;
      ctx.fillStyle = colors.chipFill;
      ctx.strokeStyle = on ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = on ? colors.wireHigh : colors.chipAltFill;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = on ? '#fff' : colors.ink;
      ctx.font = '700 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BTN', 0, 0.5);
      break;
    }

    case 'CLOCK': {
      const val = runtime ? getPinValue(runtime, comp.id, 'clk') : 0;
      const on = val === 1;
      ctx.fillStyle = colors.chipFill;
      ctx.strokeStyle = on ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 5);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = on ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, 6);
      ctx.lineTo(-10, 6);
      ctx.lineTo(-10, -6);
      ctx.lineTo(0, -6);
      ctx.lineTo(0, 6);
      ctx.lineTo(10, 6);
      ctx.lineTo(10, -6);
      ctx.lineTo(18, -6);
      ctx.stroke();
      break;
    }

    case 'LIGHTBULB': {
      const lit = runtime ? isLightbulbLit(runtime, comp.id) : false;
      const inNet = runtime ? getNetStateForPin(runtime, comp.id, 'in') : null;
      const gndNet = runtime ? getNetStateForPin(runtime, comp.id, 'gnd') : null;

      ctx.save();
      if (lit) {
        const grad = ctx.createRadialGradient(0, -2, 4, 0, -2, 44);
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.8)');
        grad.addColorStop(0.5, 'rgba(217, 43, 43, 0.28)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -2, 44, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = lit ? '#fef08a' : colors.bulbGlass;
      ctx.strokeStyle = lit ? colors.lampGlow : colors.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -2, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = lit ? '#b45309' : colors.inkMuted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, 10);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-2, -1);
      ctx.lineTo(2, -7);
      ctx.lineTo(6, -1);
      ctx.lineTo(9, 10);
      ctx.stroke();

      if (inNet?.shortCircuit || gndNet?.shortCircuit) {
        ctx.fillStyle = colors.wireHigh;
        ctx.font = '700 8.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SHORT!', 0, -30);
      } else if (inNet?.value === 1 && !gndNet?.grounded) {
        ctx.fillStyle = colors.wireHigh;
        ctx.font = '700 8.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NEEDS GND', 0, -30);
      }
      ctx.restore();
      break;
    }

    case 'LED':
    case 'MODULE_OUTPUT': {
      const val = runtime ? getPinValue(runtime, comp.id, 'in') : 0;
      const on = val === 1;
      const isModOut = comp.kind === 'MODULE_OUTPUT';

      ctx.save();
      if (on) {
        ctx.shadowColor = colors.wireHigh;
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = on ? colors.wireHigh : colors.chipFill;
      ctx.strokeStyle = on ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;

      if (isModOut) {
        ctx.beginPath();
        ctx.moveTo(-halfW + 10, -halfH);
        ctx.lineTo(halfW, -halfH);
        ctx.lineTo(halfW, halfH);
        ctx.lineTo(-halfW + 10, halfH);
        ctx.lineTo(-halfW, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.shadowBlur = 0;
      ctx.fillStyle = on ? '#ffffff' : colors.ink;
      ctx.font = '700 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(on ? '1' : '0', 0, 1);
      ctx.restore();
      break;
    }

    case 'HEX_DISPLAY': {
      const val = runtime ? getHexDisplayValue(runtime, comp.id) : 0;
      ctx.fillStyle = colors.chipAltFill;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 6);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(8, -6);
      drawSevenSegment(ctx, val, colors);
      ctx.restore();

      ctx.fillStyle = colors.inkMuted;
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`DEC ${val}`, 8, halfH - 10);
      break;
    }

    case 'BYTE_DISPLAY': {
      const val = runtime ? getByteDisplayValue(runtime, comp.id) : 0;
      ctx.fillStyle = colors.chipAltFill;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = colors.wireHigh;
      ctx.font = '700 22px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(val), 10, -14);

      ctx.fillStyle = colors.inkMuted;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.fillText(`0x${val.toString(16).toUpperCase().padStart(2, '0')}`, 10, 14);
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      ctx.fillText(val.toString(2).padStart(8, '0'), 10, 36);
      break;
    }

    case 'RELAY': {
      const coil = runtime ? getPinValue(runtime, comp.id, 'coil') : 0;
      const energized = coil === 1;
      const comHigh = runtime ? getPinValue(runtime, comp.id, 'com') === 1 : false;

      ctx.fillStyle = colors.chipFill;
      ctx.strokeStyle = energized ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 6);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = energized ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = -14; i <= 14; i += 8) {
        ctx.arc(i, -20, 4, Math.PI, 0);
      }
      ctx.stroke();
      ctx.fillStyle = energized ? colors.wireHigh : colors.inkMuted;
      ctx.fillRect(-16, -12, 32, 4);

      if (energized) {
        ctx.strokeStyle = colors.wireHigh;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 10);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = comHigh ? colors.wireHigh : colors.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-16, 20);
      if (energized) {
        ctx.lineTo(16, 20);
      } else {
        ctx.lineTo(16, -2);
      }
      ctx.stroke();
      break;
    }

    case 'NOT':
    case 'BUFFER':
    case 'AND':
    case 'OR':
    case 'NAND':
    case 'NOR':
    case 'XOR': {
      const outHigh = runtime ? getPinValue(runtime, comp.id, 'out') === 1 : false;
      drawGateBody(ctx, comp, colors, outHigh);
      ctx.fillStyle = outHigh ? colors.wireHigh : colors.inkMuted;
      ctx.font = '600 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(comp.kind, comp.kind === 'NOT' || comp.kind === 'BUFFER' ? -8 : -4, 0);
      break;
    }

    case 'CUSTOM_MODULE': {
      if (!customDef) {
        ctx.fillStyle = colors.chipAltFill;
        ctx.strokeStyle = colors.wireHigh;
        ctx.strokeRect(-halfW, -halfH, halfW * 2, halfH * 2);
        ctx.fillStyle = colors.wireHigh;
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MISSING IC', 0, 4);
        break;
      }

      ctx.fillStyle =
        opts.theme === 'pcb' ? '#13242e' : customDef.fillColor || colors.chipFill;
      ctx.strokeStyle = isSelected
        ? colors.selection
        : customDef.accentColor || colors.ink;
      ctx.lineWidth = 2.2;
      traceCustomModulePath(ctx, customDef.shape, halfW, halfH);
      ctx.fill();
      ctx.stroke();

      if (customDef.shape === 'ic_rect' || customDef.shape === 'compact_square') {
        ctx.fillStyle = customDef.accentColor || colors.wireHigh;
        ctx.fillRect(-halfW + 1, -halfH + 1, halfW * 2 - 2, 6);
        ctx.beginPath();
        ctx.arc(-halfW + 10, -halfH + 13, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = colors.ink;
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customDef.shortLabel, 0, 1);
      break;
    }
  }

  ctx.restore();

  // Unrotated padlock indicator on locked Campaign fixtures
  if (comp.locked) {
    const rotBounds = getComponentBounds(comp, registry);
    drawPadlockBadge(
      ctx,
      comp.x + rotBounds.halfW - 2,
      comp.y - rotBounds.halfH + 2,
      colors,
    );
  }

  // Unrotated component label above component
  const displayLabel = comp.label?.trim();
  if (displayLabel) {
    const rotBounds = getComponentBounds(comp, registry);
    ctx.save();
    ctx.fillStyle = colors.ink;
    ctx.font = '600 11px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      displayLabel,
      comp.x,
      comp.y - rotBounds.halfH - (showHiddenRails ? 24 : 8),
    );
    ctx.restore();
  }
}

function drawPinTooltip(
  ctx: CanvasRenderingContext2D,
  comp: ComponentInstance,
  pinId: string,
  opts: CanvasRenderOptions,
  colors: PaletteColors,
) {
  const pos = getWorldPinPosition(comp, pinId, opts.registry);
  if (!pos) return;
  const val = opts.runtime ? getPinValue(opts.runtime, comp.id, pinId) : 0;
  const dirLabel =
    pos.pin.direction === 'input'
      ? 'Input'
      : pos.pin.direction === 'output'
        ? 'Output'
        : 'Terminal';

  let text = `${pos.pin.label || pos.pin.id} (${dirLabel}) • ${val}`;
  let bgCol = colors.chipFill;
  let borderCol = colors.ink;
  let textCol = colors.ink;

  if (opts.wireDraft && opts.hoveredPinCompatibility) {
    if (!opts.hoveredPinCompatibility.ok) {
      text = opts.hoveredPinCompatibility.reason ?? 'Incompatible connection';
      borderCol = colors.wireHigh;
      textCol = colors.wireHigh;
    } else {
      text = `Connect to ${pos.pin.label || pos.pin.id}`;
      borderCol = colors.validSnap;
      textCol = colors.validSnap;
    }
  }

  ctx.save();
  ctx.font = '600 10.5px "IBM Plex Mono", monospace';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const boxW = metrics.width + padX * 2;
  const boxH = 22;
  const bx = pos.x - boxW / 2;
  const by = pos.y - 34;

  ctx.fillStyle = bgCol;
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pos.x, by + boxH / 2 + 0.5);
  ctx.restore();
}

export function renderCircuitCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: CanvasRenderOptions,
): void {
  const colors = getThemeColors(opts.theme);
  drawGrid(ctx, width, height, opts.viewport, colors);

  ctx.save();
  ctx.translate(opts.viewport.panX, opts.viewport.panY);
  ctx.scale(opts.viewport.zoom, opts.viewport.zoom);

  const compMap = new Map(opts.board.components.map((c) => [c.id, c]));

  // Precompute obstacle boxes per component for clean wire routing
  const obsByCompId = new Map<string, RectBox>();
  for (const c of opts.board.components) {
    if (c.kind === 'JUNCTION') continue;
    obsByCompId.set(c.id, getComponentObstacleBox(c, opts.registry, 6));
  }

  const renderedWires: Array<{
    wire: Wire;
    pts: Point[];
    isHigh: boolean;
    shortCircuit: boolean;
  }> = [];
  const endpointCount = new Map<string, number>();

  for (const wire of opts.board.wires) {
    const c1 = compMap.get(wire.from.componentId);
    const c2 = compMap.get(wire.to.componentId);
    if (!c1 || !c2) continue;
    const p1 = getWorldPinPosition(c1, wire.from.pinId, opts.registry);
    const p2 = getWorldPinPosition(c2, wire.to.pinId, opts.registry);
    if (!p1 || !p2) continue;

    const localObstacles: RectBox[] = [];
    for (const [cid, box] of obsByCompId.entries()) {
      if (cid !== c1.id && cid !== c2.id) {
        localObstacles.push(box);
      }
    }

    const pts = computeOrthogonalPath(p1, p2, wire.waypoints, localObstacles, {
      fromIsJunction: c1.kind === 'JUNCTION',
      toIsJunction: c2.kind === 'JUNCTION',
    });
    const netState = opts.runtime
      ? getNetStateForPin(opts.runtime, wire.from.componentId, wire.from.pinId)
      : { value: 0, grounded: false, shortCircuit: false };

    renderedWires.push({
      wire,
      pts,
      isHigh: netState.value === 1,
      shortCircuit: netState.shortCircuit,
    });

    const k1 = `${p1.x},${p1.y}`;
    const k2 = `${p2.x},${p2.y}`;
    endpointCount.set(k1, (endpointCount.get(k1) ?? 0) + 1);
    endpointCount.set(k2, (endpointCount.get(k2) ?? 0) + 1);
  }

  const ordered = [
    ...renderedWires.filter((w) => !w.isHigh),
    ...renderedWires.filter((w) => w.isHigh),
  ];

  for (const item of ordered) {
    const isSel = opts.selectedWireId === item.wire.id;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (item.isHigh) {
      ctx.strokeStyle = colors.wireGlow;
      ctx.lineWidth = 7;
      drawPolyline(ctx, item.pts);
      ctx.stroke();
    }

    if (isSel) {
      ctx.strokeStyle = colors.selection;
      ctx.lineWidth = 5;
      drawPolyline(ctx, item.pts);
      ctx.stroke();
    }

    ctx.strokeStyle = item.shortCircuit
      ? '#f59e0b'
      : item.isHigh
        ? colors.wireHigh
        : colors.wireLow;
    ctx.lineWidth = item.isHigh ? 2.6 : 2;
    drawPolyline(ctx, item.pts);
    ctx.stroke();

    if (item.isHigh && opts.isSimRunning) {
      drawAnimatedSignalDots(ctx, item.pts, opts.animTimeMs, '#ffffff');
    }

    if (isSel) {
      for (const wp of item.wire.waypoints) {
        ctx.fillStyle = colors.selection;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Junction solder dots where 2+ wires meet on a pin
  for (const [key, count] of endpointCount.entries()) {
    if (count >= 2) {
      const [xs, ys] = key.split(',');
      const x = Number(xs);
      const y = Number(ys);
      ctx.fillStyle = colors.ink;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // T-junction snap preview when hovering a wire during routing
  if (opts.hoveredWireSnap && opts.wireDraft) {
    const { point } = opts.hoveredWireSnap;
    ctx.save();
    ctx.fillStyle = colors.validSnap;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Active wire draft
  if (opts.wireDraft) {
    const fromComp = compMap.get(opts.wireDraft.from.componentId);
    const fromPos = fromComp
      ? getWorldPinPosition(fromComp, opts.wireDraft.from.pinId, opts.registry)
      : null;
    if (fromPos) {
      const targetPinPos =
        opts.hoveredPin &&
        (opts.hoveredPin.componentId !== opts.wireDraft.from.componentId ||
          opts.hoveredPin.pinId !== opts.wireDraft.from.pinId)
          ? (() => {
              const tc = compMap.get(opts.hoveredPin!.componentId);
              return tc
                ? getWorldPinPosition(tc, opts.hoveredPin!.pinId, opts.registry)
                : null;
            })()
          : null;

      const endPoint =
        targetPinPos ??
        (opts.hoveredWireSnap
          ? { ...opts.hoveredWireSnap.point, edge: 'left' as PinEdge }
          : {
              ...opts.wireDraft.cursorWorld,
              edge: 'left' as PinEdge,
            });

      const draftObstacles = Array.from(obsByCompId.entries())
        .filter(
          ([cid]) =>
            cid !== fromComp?.id && cid !== opts.hoveredPin?.componentId,
        )
        .map(([, box]) => box);

      const draftPts = computeOrthogonalPath(
        fromPos,
        endPoint,
        opts.wireDraft.waypoints,
        draftObstacles,
        { fromIsJunction: fromComp?.kind === 'JUNCTION' },
      );

      const badTarget =
        opts.hoveredPin &&
        opts.hoveredPinCompatibility &&
        !opts.hoveredPinCompatibility.ok;

      ctx.save();
      ctx.strokeStyle = badTarget
        ? colors.wireHigh
        : targetPinPos || opts.hoveredWireSnap
          ? colors.validSnap
          : colors.selection;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      drawPolyline(ctx, draftPts);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const wp of opts.wireDraft.waypoints) {
        ctx.fillStyle = colors.selection;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Components
  for (const comp of opts.board.components) {
    drawComponent(ctx, comp, opts, colors);
  }

  // Hovered pin tooltip (always rendered on top!)
  if (opts.hoveredPin) {
    const hc = compMap.get(opts.hoveredPin.componentId);
    if (hc && hc.kind !== 'JUNCTION') {
      drawPinTooltip(ctx, hc, opts.hoveredPin.pinId, opts, colors);
    }
  }

  // Multi-select marquee box
  if (opts.marqueeBox) {
    const x = Math.min(opts.marqueeBox.start.x, opts.marqueeBox.end.x);
    const y = Math.min(opts.marqueeBox.start.y, opts.marqueeBox.end.y);
    const w = Math.abs(opts.marqueeBox.end.x - opts.marqueeBox.start.x);
    const h = Math.abs(opts.marqueeBox.end.y - opts.marqueeBox.start.y);
    ctx.save();
    ctx.fillStyle = 'rgba(29, 78, 216, 0.08)';
    ctx.strokeStyle = colors.selection;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  ctx.restore();
}
