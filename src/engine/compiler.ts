import { Bit, BoardState, ComponentInstance } from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import { getComponentPins } from '../canvas/geometry';

export interface NetState {
  value: Bit;
  grounded: boolean;
  shortCircuit: boolean;
}

export interface PrimitiveRuntimeState {
  componentId: string;
  kind: ComponentInstance['kind'];
  /** Interactive value (switch toggle, button state, clock output, etc.) */
  interactiveValue: Bit;
  /** Clock phase counter in ticks */
  clockPhase: number;
  /** Committed current outputs (pinId -> Bit) */
  currentOutputs: Record<string, Bit>;
  /** Pending next-tick outputs computed during Phase 1 */
  nextOutputs: Record<string, Bit>;
  /** Number of consecutive ticks primary output toggled (used to break symmetric latch metastability) */
  consecutiveToggles: number;
  /** True if any output pin of this component connects directly to its own input pin on the same net */
  isSelfLoop: boolean;
}

export interface NetGraph {
  /** Maps `${componentId}:${pinId}` -> netId */
  pinToNet: Map<string, number>;
  /** Number of nets */
  netCount: number;
  /** List of pin keys belonging to each net */
  netPins: Array<Array<{ componentId: string; pinId: string }>>;
}

export interface ModuleRuntime {
  instanceId: string;
  instancePath: string[];
  moduleId?: string;
  board: BoardState;
  definition?: CustomModuleDefinition;
  /** Connected wire nets */
  nets: NetGraph;
  /** Net state per netId */
  netStates: NetState[];
  /** Primitive component states keyed by component.id */
  primitiveStates: Map<string, PrimitiveRuntimeState>;
  /** Isolated child runtimes for nested CUSTOM_MODULE components keyed by component.id */
  childModules: Map<string, ModuleRuntime>;
  /** Boundary inputs pushed from parent: internal MODULE_INPUT compId -> Bit */
  boundaryInputs: Map<string, Bit>;
  /** Boundary outputs exported to parent: internal MODULE_OUTPUT compId -> Bit */
  boundaryOutputs: Map<string, Bit>;
}

export function pinKey(componentId: string, pinId: string): string {
  return `${componentId}:${pinId}`;
}

/**
 * Checks whether adding `candidateChildModuleId` inside `targetModuleId`
 * (or placing a board containing `candidateChildModuleId`) would create a cycle.
 */
export function wouldCreateModuleCycle(
  targetModuleId: string,
  boardToInspect: BoardState,
  registry: Record<string, CustomModuleDefinition>,
): boolean {
  const visited = new Set<string>();

  function hasRef(board: BoardState): boolean {
    for (const comp of board.components) {
      if (comp.kind === 'CUSTOM_MODULE' && comp.moduleId) {
        if (comp.moduleId === targetModuleId) return true;
        if (!visited.has(comp.moduleId)) {
          visited.add(comp.moduleId);
          const def = registry[comp.moduleId];
          if (def && hasRef(def.board)) return true;
        }
      }
    }
    return false;
  }

  return hasRef(boardToInspect);
}

/**
 * Builds connected conductive nets using Union-Find across wires AND closed SPST switches.
 */
export function buildNetGraph(
  board: BoardState,
  registry: Record<string, CustomModuleDefinition>,
  primitiveStates: Map<string, PrimitiveRuntimeState>,
): NetGraph {
  const keys: string[] = [];
  const keyToIdx = new Map<string, number>();

  for (const comp of board.components) {
    const pins = getComponentPins(comp, registry);
    for (const pin of pins) {
      const k = pinKey(comp.id, pin.id);
      if (!keyToIdx.has(k)) {
        keyToIdx.set(k, keys.length);
        keys.push(k);
      }
    }
  }

  const parent = new Int32Array(keys.length);
  for (let i = 0; i < keys.length; i++) parent[i] = i;

  function find(x: number): number {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  function union(a: number, b: number) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }

  // Union across all wires
  for (const wire of board.wires) {
    const ia = keyToIdx.get(pinKey(wire.from.componentId, wire.from.pinId));
    const ib = keyToIdx.get(pinKey(wire.to.componentId, wire.to.pinId));
    if (ia !== undefined && ib !== undefined) {
      union(ia, ib);
    }
  }

  // Union across closed 2-pin SPST_SWITCHes (conductive bridge!)
  for (const comp of board.components) {
    if (comp.kind === 'SPST_SWITCH') {
      const st = primitiveStates.get(comp.id);
      const isClosed = st ? st.interactiveValue === 1 : comp.initialValue === 1;
      if (isClosed) {
        const ia = keyToIdx.get(pinKey(comp.id, 'in'));
        const ib = keyToIdx.get(pinKey(comp.id, 'out'));
        if (ia !== undefined && ib !== undefined) {
          union(ia, ib);
        }
      }
    }
  }

  const rootToNet = new Map<number, number>();
  const pinToNet = new Map<string, number>();
  const netPins: Array<Array<{ componentId: string; pinId: string }>> = [];

  for (let i = 0; i < keys.length; i++) {
    const r = find(i);
    let netId = rootToNet.get(r);
    if (netId === undefined) {
      netId = netPins.length;
      rootToNet.set(r, netId);
      netPins.push([]);
    }
    const key = keys[i];
    pinToNet.set(key, netId);
    const colon = key.indexOf(':');
    netPins[netId].push({
      componentId: key.slice(0, colon),
      pinId: key.slice(colon + 1),
    });
  }

  return {
    pinToNet,
    netCount: netPins.length,
    netPins,
  };
}

function createInitialPrimitiveState(comp: ComponentInstance): PrimitiveRuntimeState {
  const initialVal: Bit = comp.kind === 'VCC' ? 1 : (comp.initialValue ?? 0);
  const currentOutputs: Record<string, Bit> = {};

  if (comp.kind === 'VCC') {
    currentOutputs.out = 1;
  } else if (
    comp.kind === 'INPUT_SWITCH' ||
    comp.kind === 'PUSH_BUTTON' ||
    comp.kind === 'MODULE_INPUT'
  ) {
    currentOutputs.out = initialVal;
  } else if (comp.kind === 'CLOCK') {
    currentOutputs.clk = initialVal;
  }

  return {
    componentId: comp.id,
    kind: comp.kind,
    interactiveValue: initialVal,
    clockPhase: 0,
    currentOutputs,
    nextOutputs: { ...currentOutputs },
    consecutiveToggles: 0,
    isSelfLoop: false,
  };
}

/**
 * Compiles a root board (or sub-module board) into an isolated tree of ModuleRuntime instances.
 * Each CUSTOM_MODULE component gets its own independent ModuleRuntime and primitiveStates.
 */
export function compileBoard(
  board: BoardState,
  registry: Record<string, CustomModuleDefinition>,
  instancePath: string[] = ['root'],
  instanceId = 'root',
  moduleId?: string,
  ancestors: Set<string> = new Set(),
): ModuleRuntime {
  const primitiveStates = new Map<string, PrimitiveRuntimeState>();
  const childModules = new Map<string, ModuleRuntime>();
  const boundaryInputs = new Map<string, Bit>();
  const boundaryOutputs = new Map<string, Bit>();

  for (const comp of board.components) {
    if (comp.kind === 'CUSTOM_MODULE' && comp.moduleId) {
      const def = registry[comp.moduleId];
      if (def && !ancestors.has(comp.moduleId)) {
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(comp.moduleId);
        const childRuntime = compileBoard(
          def.board,
          registry,
          [...instancePath, comp.id],
          comp.id,
          def.id,
          nextAncestors,
        );
        childRuntime.definition = def;
        childModules.set(comp.id, childRuntime);
      }
    } else {
      primitiveStates.set(comp.id, createInitialPrimitiveState(comp));
      if (comp.kind === 'MODULE_INPUT') {
        boundaryInputs.set(comp.id, comp.initialValue ?? 0);
      } else if (comp.kind === 'MODULE_OUTPUT') {
        boundaryOutputs.set(comp.id, 0);
      }
    }
  }

  const nets = buildNetGraph(board, registry, primitiveStates);
  for (const [compId, st] of primitiveStates.entries()) {
    const comp = board.components.find((c) => c.id === compId);
    if (!comp) continue;
    const pins = getComponentPins(comp, registry);
    const outNets = new Set<number>();
    for (const p of pins) {
      if (p.direction === 'output') {
        const nid = nets.pinToNet.get(pinKey(compId, p.id));
        if (nid !== undefined) outNets.add(nid);
      }
    }
    st.isSelfLoop = pins.some((p) => {
      if (p.direction !== 'input') return false;
      const nid = nets.pinToNet.get(pinKey(compId, p.id));
      return nid !== undefined && outNets.has(nid);
    });
  }
  const netStates: NetState[] = Array.from({ length: nets.netCount }, () => ({
    value: 0,
    grounded: false,
    shortCircuit: false,
  }));

  return {
    instanceId,
    instancePath,
    moduleId,
    board,
    definition: moduleId ? registry[moduleId] : undefined,
    nets,
    netStates,
    primitiveStates,
    childModules,
    boundaryInputs,
    boundaryOutputs,
  };
}

export function findRuntimeByPath(
  root: ModuleRuntime,
  instancePath: string[],
): ModuleRuntime | null {
  if (instancePath.length <= 1) return root;
  let current: ModuleRuntime | undefined = root;
  for (let i = 1; i < instancePath.length; i++) {
    current = current.childModules.get(instancePath[i]);
    if (!current) return null;
  }
  return current;
}
