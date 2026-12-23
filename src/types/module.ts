import { BoardState, PinDirection, PinEdge } from './circuit';

export type ModuleShape =
  | 'ic_rect'
  | 'compact_square'
  | 'alu_trapezoid'
  | 'hexagon'
  | 'pill'
  | 'logic_block';

export interface ModulePinConfig {
  id: string;
  /** Component ID of the MODULE_INPUT or MODULE_OUTPUT inside module.board */
  internalComponentId: string;
  label: string;
  direction: Extract<PinDirection, 'input' | 'output'>;
  edge: PinEdge;
  order: number;
}

export interface CustomModuleDefinition {
  id: string;
  name: string;
  shortLabel: string;
  description?: string;
  shape: ModuleShape;
  fillColor: string;
  accentColor: string;
  pins: ModulePinConfig[];
  /** Encapsulated internal schematic containing MODULE_INPUT and MODULE_OUTPUT endpoints */
  board: BoardState;
  createdAt: number;
  updatedAt: number;
  /** Optional category or badge */
  category?: string;
}

export interface InspectionFrame {
  /** Path of custom component IDs from root board down to this module instance */
  instancePath: string[];
  moduleId: string;
  title: string;
  /** Definition snapshot for rendering the interior schematic */
  definition: CustomModuleDefinition;
}
