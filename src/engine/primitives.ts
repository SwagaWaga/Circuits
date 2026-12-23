import { Bit, PinSpec, PrimitiveKind } from '../types/circuit';

export type PrimitiveCategory = 'power' | 'input' | 'output' | 'relay' | 'gate' | 'module';

export interface PrimitiveMetadata {
  kind: PrimitiveKind;
  name: string;
  shortLabel: string;
  category: PrimitiveCategory;
  description: string;
  halfW: number;
  halfH: number;
  hasHiddenVcc?: boolean;
  hasHiddenGnd?: boolean;
  hiddenRailNote?: string;
  pins: PinSpec[];
}

export const PRIMITIVE_CATALOG: Record<PrimitiveKind, PrimitiveMetadata> = {
  VCC: {
    kind: 'VCC',
    name: '+V Battery',
    shortLabel: '+V',
    category: 'power',
    description: 'Constant positive DC voltage source (Logic 1 / HIGH).',
    halfW: 20,
    halfH: 20,
    pins: [{ id: 'out', label: '+V', direction: 'output', dx: 20, dy: 0, edge: 'right' }],
  },
  GROUND: {
    kind: 'GROUND',
    name: 'Earth Ground',
    shortLabel: 'GND',
    category: 'power',
    description: 'Earth return reference (0V). Completes DC circuits back to the battery.',
    halfW: 20,
    halfH: 20,
    pins: [{ id: 'gnd', label: 'GND', direction: 'passive', dx: 0, dy: -20, edge: 'top' }],
  },
  INPUT_SWITCH: {
    kind: 'INPUT_SWITCH',
    name: 'Toggle Switch',
    shortLabel: 'SW',
    category: 'input',
    description: 'Interactive binary input switch (0 or 1). Draws from +V when closed.',
    halfW: 30,
    halfH: 20,
    hasHiddenVcc: true,
    hiddenRailNote: 'Internal +V supply',
    pins: [{ id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' }],
  },
  SPST_SWITCH: {
    kind: 'SPST_SWITCH',
    name: 'Telegraph Key',
    shortLabel: 'KEY',
    category: 'input',
    description: 'Two-terminal passive switch. Bridges In and Out when closed.',
    halfW: 30,
    halfH: 20,
    pins: [
      { id: 'in', label: 'IN', direction: 'passive', dx: -40, dy: 0, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'passive', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  PUSH_BUTTON: {
    kind: 'PUSH_BUTTON',
    name: 'Push Button',
    shortLabel: 'BTN',
    category: 'input',
    description: 'Momentary button. Sends a 1 pulse while held.',
    halfW: 30,
    halfH: 20,
    hasHiddenVcc: true,
    hiddenRailNote: 'Internal +V supply',
    pins: [{ id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' }],
  },
  CLOCK: {
    kind: 'CLOCK',
    name: 'Clock Pulse',
    shortLabel: 'CLK',
    category: 'input',
    description: 'Periodic square-wave oscillator. Half-period configurable in ticks.',
    halfW: 30,
    halfH: 20,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Powered by +V / GND',
    pins: [{ id: 'clk', label: 'CLK', direction: 'output', dx: 40, dy: 0, edge: 'right' }],
  },
  LIGHTBULB: {
    kind: 'LIGHTBULB',
    name: 'Lightbulb',
    shortLabel: 'LAMP',
    category: 'output',
    description: 'Incandescent lamp: requires +V on IN and an Earth return on GND to glow.',
    halfW: 30,
    halfH: 30,
    pins: [
      { id: 'in', label: 'IN', direction: 'input', dx: -40, dy: 0, edge: 'left' },
      { id: 'gnd', label: 'GND', direction: 'passive', dx: 0, dy: 40, edge: 'bottom' },
    ],
  },
  LED: {
    kind: 'LED',
    name: 'Logic LED',
    shortLabel: 'LED',
    category: 'output',
    description: 'Logic output probe. Glows crimson when input is HIGH (internal GND return).',
    halfW: 25,
    halfH: 20,
    hasHiddenGnd: true,
    hiddenRailNote: 'Internal GND return',
    pins: [{ id: 'in', label: 'IN', direction: 'input', dx: -40, dy: 0, edge: 'left' }],
  },
  HEX_DISPLAY: {
    kind: 'HEX_DISPLAY',
    name: '7-Seg Hex',
    shortLabel: 'HEX',
    category: 'output',
    description: '4-bit 7-segment display (0–F) with decimal badge.',
    halfW: 40,
    halfH: 50,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Decoder +V / GND',
    pins: [
      { id: 'd3', label: 'D3', direction: 'input', dx: -60, dy: -40, edge: 'left' },
      { id: 'd2', label: 'D2', direction: 'input', dx: -60, dy: -20, edge: 'left' },
      { id: 'd1', label: 'D1', direction: 'input', dx: -60, dy: 20, edge: 'left' },
      { id: 'd0', label: 'D0', direction: 'input', dx: -60, dy: 40, edge: 'left' },
    ],
  },
  BYTE_DISPLAY: {
    kind: 'BYTE_DISPLAY',
    name: '8-Bit Readout',
    shortLabel: 'BYTE',
    category: 'output',
    description: '8-bit decimal & hexadecimal display (0–255).',
    halfW: 45,
    halfH: 90,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Display +V / GND',
    pins: [
      { id: 'd7', label: 'D7', direction: 'input', dx: -60, dy: -80, edge: 'left' },
      { id: 'd6', label: 'D6', direction: 'input', dx: -60, dy: -60, edge: 'left' },
      { id: 'd5', label: 'D5', direction: 'input', dx: -60, dy: -40, edge: 'left' },
      { id: 'd4', label: 'D4', direction: 'input', dx: -60, dy: -20, edge: 'left' },
      { id: 'd3', label: 'D3', direction: 'input', dx: -60, dy: 20, edge: 'left' },
      { id: 'd2', label: 'D2', direction: 'input', dx: -60, dy: 40, edge: 'left' },
      { id: 'd1', label: 'D1', direction: 'input', dx: -60, dy: 60, edge: 'left' },
      { id: 'd0', label: 'D0', direction: 'input', dx: -60, dy: 80, edge: 'left' },
    ],
  },
  RELAY: {
    kind: 'RELAY',
    name: 'Relay (SPDT)',
    shortLabel: 'RLY',
    category: 'relay',
    description:
      'Electromagnetic relay. Energizing COIL pulls COM from NC (Normally Closed) to NO (Normally Open).',
    halfW: 40,
    halfH: 40,
    hasHiddenGnd: true,
    hiddenRailNote: 'Coil returns to GND',
    pins: [
      { id: 'coil', label: 'COIL', direction: 'input', dx: -60, dy: -20, edge: 'left' },
      { id: 'com', label: 'COM', direction: 'input', dx: -60, dy: 20, edge: 'left' },
      { id: 'nc', label: 'NC', direction: 'output', dx: 60, dy: -20, edge: 'right' },
      { id: 'no', label: 'NO', direction: 'output', dx: 60, dy: 20, edge: 'right' },
    ],
  },
  NOT: {
    kind: 'NOT',
    name: 'NOT Gate',
    shortLabel: 'NOT',
    category: 'gate',
    description: 'Inverter: outputs 1 when input is 0.',
    halfW: 30,
    halfH: 20,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Internal Relay +V & GND',
    pins: [
      { id: 'in', label: 'IN', direction: 'input', dx: -40, dy: 0, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  BUFFER: {
    kind: 'BUFFER',
    name: 'Buffer',
    shortLabel: 'BUF',
    category: 'gate',
    description: 'Repeater: outputs input value after 1 tick.',
    halfW: 30,
    halfH: 20,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Internal Relay +V & GND',
    pins: [
      { id: 'in', label: 'IN', direction: 'input', dx: -40, dy: 0, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  AND: {
    kind: 'AND',
    name: 'AND Gate',
    shortLabel: 'AND',
    category: 'gate',
    description: 'Outputs 1 only when both A and B are 1.',
    halfW: 30,
    halfH: 30,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Series Relays +V & GND',
    pins: [
      { id: 'a', label: 'A', direction: 'input', dx: -40, dy: -20, edge: 'left' },
      { id: 'b', label: 'B', direction: 'input', dx: -40, dy: 20, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  OR: {
    kind: 'OR',
    name: 'OR Gate',
    shortLabel: 'OR',
    category: 'gate',
    description: 'Outputs 1 when either A or B is 1.',
    halfW: 30,
    halfH: 30,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Parallel Relays +V & GND',
    pins: [
      { id: 'a', label: 'A', direction: 'input', dx: -40, dy: -20, edge: 'left' },
      { id: 'b', label: 'B', direction: 'input', dx: -40, dy: 20, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  NAND: {
    kind: 'NAND',
    name: 'NAND Gate',
    shortLabel: 'NAND',
    category: 'gate',
    description: 'Outputs 0 only when both A and B are 1.',
    halfW: 30,
    halfH: 30,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Parallel NC Relays +V & GND',
    pins: [
      { id: 'a', label: 'A', direction: 'input', dx: -40, dy: -20, edge: 'left' },
      { id: 'b', label: 'B', direction: 'input', dx: -40, dy: 20, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  NOR: {
    kind: 'NOR',
    name: 'NOR Gate',
    shortLabel: 'NOR',
    category: 'gate',
    description: 'Outputs 1 only when both A and B are 0.',
    halfW: 30,
    halfH: 30,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Series NC Relays +V & GND',
    pins: [
      { id: 'a', label: 'A', direction: 'input', dx: -40, dy: -20, edge: 'left' },
      { id: 'b', label: 'B', direction: 'input', dx: -40, dy: 20, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  XOR: {
    kind: 'XOR',
    name: 'XOR Gate',
    shortLabel: 'XOR',
    category: 'gate',
    description: 'Exclusive-OR: outputs 1 when A and B differ.',
    halfW: 30,
    halfH: 30,
    hasHiddenVcc: true,
    hasHiddenGnd: true,
    hiddenRailNote: 'Internal +V & GND',
    pins: [
      { id: 'a', label: 'A', direction: 'input', dx: -40, dy: -20, edge: 'left' },
      { id: 'b', label: 'B', direction: 'input', dx: -40, dy: 20, edge: 'left' },
      { id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' },
    ],
  },
  MODULE_INPUT: {
    kind: 'MODULE_INPUT',
    name: 'Module In',
    shortLabel: 'IN',
    category: 'module',
    description: 'Board / Custom Module external input pin (interactive switch at root).',
    halfW: 30,
    halfH: 20,
    hasHiddenVcc: true,
    hiddenRailNote: 'Boundary Pin / +V',
    pins: [{ id: 'out', label: 'OUT', direction: 'output', dx: 40, dy: 0, edge: 'right' }],
  },
  MODULE_OUTPUT: {
    kind: 'MODULE_OUTPUT',
    name: 'Module Out',
    shortLabel: 'OUT',
    category: 'module',
    description: 'Board / Custom Module external output pin (LED indicator at root).',
    halfW: 30,
    halfH: 20,
    hasHiddenGnd: true,
    hiddenRailNote: 'Boundary Pin / GND',
    pins: [{ id: 'in', label: 'IN', direction: 'input', dx: -40, dy: 0, edge: 'left' }],
  },
  CUSTOM_MODULE: {
    kind: 'CUSTOM_MODULE',
    name: 'Custom Module',
    shortLabel: 'IC',
    category: 'module',
    description: 'User-packaged reusable Integrated Circuit module.',
    halfW: 40,
    halfH: 40,
    pins: [],
  },
  JUNCTION: {
    kind: 'JUNCTION',
    name: 'Solder Junction',
    shortLabel: '•',
    category: 'module',
    description: 'T-junction wire branch node.',
    halfW: 6,
    halfH: 6,
    pins: [{ id: 'j', label: '', direction: 'passive', dx: 0, dy: 0, edge: 'left' }],
  },
};

export function getStaticPins(kind: PrimitiveKind): PinSpec[] {
  return PRIMITIVE_CATALOG[kind].pins;
}

export function getStaticComponentBounds(kind: PrimitiveKind): { halfW: number; halfH: number } {
  const meta = PRIMITIVE_CATALOG[kind];
  return { halfW: meta.halfW, halfH: meta.halfH };
}

export function evaluateGateOrRelay(
  kind: PrimitiveKind,
  inputs: Record<string, Bit>,
  internalValue: Bit,
): Record<string, Bit> {
  switch (kind) {
    case 'VCC':
      return { out: 1 };
    case 'GROUND':
      return {};
    case 'INPUT_SWITCH':
    case 'PUSH_BUTTON':
    case 'MODULE_INPUT':
      return { out: internalValue };
    case 'CLOCK':
      return { clk: internalValue };
    case 'SPST_SWITCH':
      return {};
    case 'LIGHTBULB':
    case 'LED':
    case 'HEX_DISPLAY':
    case 'BYTE_DISPLAY':
    case 'MODULE_OUTPUT':
    case 'JUNCTION':
      return {};
    case 'NOT':
      return { out: inputs.in === 1 ? 0 : 1 };
    case 'BUFFER':
      return { out: inputs.in ?? 0 };
    case 'AND':
      return { out: ((inputs.a ?? 0) & (inputs.b ?? 0)) as Bit };
    case 'OR':
      return { out: ((inputs.a ?? 0) | (inputs.b ?? 0)) as Bit };
    case 'NAND':
      return { out: (((inputs.a ?? 0) & (inputs.b ?? 0)) ^ 1) as Bit };
    case 'NOR':
      return { out: (((inputs.a ?? 0) | (inputs.b ?? 0)) ^ 1) as Bit };
    case 'XOR':
      return { out: ((inputs.a ?? 0) ^ (inputs.b ?? 0)) as Bit };
    case 'RELAY': {
      const coil = inputs.coil ?? 0;
      const com = inputs.com ?? 0;
      return {
        nc: coil === 0 ? com : 0,
        no: coil === 1 ? com : 0,
      };
    }
    case 'CUSTOM_MODULE':
      return {};
  }
}
