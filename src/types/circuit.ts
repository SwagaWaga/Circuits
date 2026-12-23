export type Bit = 0 | 1;

export type ThemeMode = 'petzold' | 'pcb';

export type PinDirection = 'input' | 'output' | 'passive';

export type PinEdge = 'left' | 'right' | 'top' | 'bottom';

export type Rotation = 0 | 90 | 180 | 270;

export type PrimitiveKind =
  | 'VCC'
  | 'GROUND'
  | 'INPUT_SWITCH'
  | 'SPST_SWITCH'
  | 'PUSH_BUTTON'
  | 'CLOCK'
  | 'LIGHTBULB'
  | 'LED'
  | 'HEX_DISPLAY'
  | 'BYTE_DISPLAY'
  | 'RELAY'
  | 'NOT'
  | 'BUFFER'
  | 'AND'
  | 'OR'
  | 'NAND'
  | 'NOR'
  | 'XOR'
  | 'MODULE_INPUT'
  | 'MODULE_OUTPUT'
  | 'CUSTOM_MODULE'
  | 'JUNCTION';

export interface PinSpec {
  id: string;
  label: string;
  direction: PinDirection;
  /** Local unrotated offset in world pixels relative to component center (x, y). */
  dx: number;
  dy: number;
  edge: PinEdge;
  /** Optional hidden power/ground explanation tag. */
  isHiddenRail?: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface ComponentInstance {
  id: string;
  kind: PrimitiveKind;
  x: number;
  y: number;
  rotation: Rotation;
  label?: string;
  /** For INPUT_SWITCH / SPST_SWITCH: toggled state; for PUSH_BUTTON: pressed ticks remaining or held; for MODULE_INPUT: interactive value */
  initialValue?: Bit;
  /** For CLOCK: half-period in ticks (default 8 -> 16 tick full period). */
  clockHalfPeriod?: number;
  /** For CUSTOM_MODULE: references CustomModuleDefinition.id */
  moduleId?: string;
  /** Optional pinned/locked component in Campaign starter boards */
  locked?: boolean;
  /** Optional campaign test port identifier (e.g. 'A', 'B', 'Sum', 'Carry') */
  portKey?: string;
}

export interface WireEndpoint {
  componentId: string;
  pinId: string;
}

export interface Wire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  /** User-edited intermediate orthogonal bend points in world coordinates. */
  waypoints: Point[];
  label?: string;
}

export interface BoardState {
  id: string;
  name: string;
  components: ComponentInstance[];
  wires: Wire[];
}

export interface PinEndpointKey {
  componentId: string;
  pinId: string;
}

export type SimSpeedMode = 'paused' | 'slow' | 'normal' | 'fast';

export interface OscilloscopeChannel {
  id: string;
  label: string;
  componentId: string;
  pinId: string;
  color?: string;
}

export interface OscilloscopeSample {
  tick: number;
  values: Record<string, Bit>;
}
