import { Bit, BoardState } from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import {
  buildNetGraph,
  compileBoard,
  ModuleRuntime,
  NetState,
  pinKey,
} from './compiler';
import { evaluateGateOrRelay } from './primitives';

export interface SimulationSession {
  tick: number;
  root: ModuleRuntime;
  registry: Record<string, CustomModuleDefinition>;
}

export function getNetStateForPin(
  runtime: ModuleRuntime,
  componentId: string,
  pinId: string,
): NetState {
  const netId = runtime.nets.pinToNet.get(pinKey(componentId, pinId));
  if (netId === undefined) return { value: 0, grounded: false, shortCircuit: false };
  return runtime.netStates[netId] ?? { value: 0, grounded: false, shortCircuit: false };
}

export function getPinValue(runtime: ModuleRuntime, componentId: string, pinId: string): Bit {
  return getNetStateForPin(runtime, componentId, pinId).value;
}

export function isLightbulbLit(runtime: ModuleRuntime, componentId: string): boolean {
  const inNetId = runtime.nets.pinToNet.get(pinKey(componentId, 'in'));
  const gndNetId = runtime.nets.pinToNet.get(pinKey(componentId, 'gnd'));
  if (inNetId === undefined || gndNetId === undefined || inNetId === gndNetId) {
    return false;
  }
  const inNet = runtime.netStates[inNetId];
  const gndNet = runtime.netStates[gndNetId];
  if (!inNet || !gndNet) return false;
  return (
    inNet.value === 1 &&
    gndNet.grounded &&
    !inNet.shortCircuit &&
    !gndNet.shortCircuit
  );
}

export function getHexDisplayValue(runtime: ModuleRuntime, componentId: string): number {
  const d3 = getPinValue(runtime, componentId, 'd3');
  const d2 = getPinValue(runtime, componentId, 'd2');
  const d1 = getPinValue(runtime, componentId, 'd1');
  const d0 = getPinValue(runtime, componentId, 'd0');
  return (d3 << 3) | (d2 << 2) | (d1 << 1) | d0;
}

export function getByteDisplayValue(runtime: ModuleRuntime, componentId: string): number {
  let val = 0;
  for (let bit = 0; bit < 8; bit++) {
    const v = getPinValue(runtime, componentId, `d${bit}`);
    val |= v << bit;
  }
  return val;
}

/**
 * Resolves net values within a single ModuleRuntime from its current primitive outputs,
 * boundary inputs (if nested), and child modules' exported boundary outputs.
 */
function resolveLocalNets(runtime: ModuleRuntime): void {
  const isNested = runtime.instancePath.length > 1;
  const states: NetState[] = Array.from({ length: runtime.nets.netCount }, () => ({
    value: 0,
    grounded: false,
    shortCircuit: false,
  }));

  for (let netId = 0; netId < runtime.nets.netCount; netId++) {
    const pins = runtime.nets.netPins[netId];
    let hasHigh = false;
    let hasGround = false;

    for (const ep of pins) {
      const primState = runtime.primitiveStates.get(ep.componentId);
      if (primState) {
        if (primState.kind === 'GROUND' && ep.pinId === 'gnd') {
          hasGround = true;
        } else if (primState.kind === 'MODULE_INPUT' && isNested && ep.pinId === 'out') {
          if ((runtime.boundaryInputs.get(ep.componentId) ?? 0) === 1) {
            hasHigh = true;
          }
        } else if (primState.currentOutputs[ep.pinId] === 1) {
          hasHigh = true;
        }
        continue;
      }

      // Check child module outputs
      const child = runtime.childModules.get(ep.componentId);
      if (child && child.definition) {
        const pinCfg = child.definition.pins.find((p) => p.id === ep.pinId);
        if (pinCfg && pinCfg.direction === 'output') {
          const outVal = child.boundaryOutputs.get(pinCfg.internalComponentId) ?? 0;
          if (outVal === 1) hasHigh = true;
        }
      }
    }

    states[netId] = {
      value: hasHigh ? 1 : 0,
      grounded: hasGround,
      shortCircuit: hasHigh && hasGround,
    };
  }

  runtime.netStates = states;

  // Export MODULE_OUTPUT states up to parent
  for (const comp of runtime.board.components) {
    if (comp.kind === 'MODULE_OUTPUT') {
      const inVal = getPinValue(runtime, comp.id, 'in');
      runtime.boundaryOutputs.set(comp.id, inVal);
    }
  }
}

/**
 * Top-down push of parent net values into child module boundaryInputs,
 * re-resolving child nets so internal gates see fresh inputs immediately.
 */
function pushBoundaryInputsTopDown(runtime: ModuleRuntime): void {
  resolveLocalNets(runtime);

  for (const [compId, child] of runtime.childModules.entries()) {
    const def = child.definition;
    if (!def) continue;
    for (const pinCfg of def.pins) {
      if (pinCfg.direction === 'input') {
        const val = getPinValue(runtime, compId, pinCfg.id);
        child.boundaryInputs.set(pinCfg.internalComponentId, val);
      }
    }
    pushBoundaryInputsTopDown(child);
  }
}

/**
 * Bottom-up net resolution so child outputs propagate to parent nets cleanly.
 */
function resolveBottomUp(runtime: ModuleRuntime): void {
  for (const child of runtime.childModules.values()) {
    resolveBottomUp(child);
  }
  resolveLocalNets(runtime);
}

export function resolveAllNets(root: ModuleRuntime): void {
  resolveBottomUp(root);
  pushBoundaryInputsTopDown(root);
}

/**
 * Phase 1: Sample all current net inputs and compute `nextOutputs` for every primitive
 * across the entire nested runtime tree.
 */
function phase1EvaluatePrimitives(
  runtime: ModuleRuntime,
  slipToken: { used: boolean },
): void {
  const isNested = runtime.instancePath.length > 1;

  for (const comp of runtime.board.components) {
    const child = runtime.childModules.get(comp.id);
    if (child) {
      phase1EvaluatePrimitives(child, { used: false });
      continue;
    }

    const st = runtime.primitiveStates.get(comp.id);
    if (!st) continue;

    if (st.kind === 'CLOCK') {
      const halfPeriod = Math.max(1, comp.clockHalfPeriod ?? 8);
      const cycle = halfPeriod * 2;
      st.clockPhase = (st.clockPhase + 1) % cycle;
      const nextClk: Bit = st.clockPhase >= halfPeriod ? 1 : 0;
      st.interactiveValue = nextClk;
      st.nextOutputs = { clk: nextClk };
      continue;
    }

    if (
      st.kind === 'INPUT_SWITCH' ||
      st.kind === 'PUSH_BUTTON' ||
      (st.kind === 'MODULE_INPUT' && !isNested)
    ) {
      st.nextOutputs = { out: st.interactiveValue };
      continue;
    }

    if (st.kind === 'MODULE_INPUT' && isNested) {
      st.nextOutputs = { out: runtime.boundaryInputs.get(comp.id) ?? 0 };
      continue;
    }

    if (st.kind === 'VCC') {
      st.nextOutputs = { out: 1 };
      continue;
    }

    // Read current inputs from local nets
    const inputs: Record<string, Bit> = {};
    if (st.kind === 'NOT' || st.kind === 'BUFFER') {
      inputs.in = getPinValue(runtime, comp.id, 'in');
    } else if (
      st.kind === 'AND' ||
      st.kind === 'OR' ||
      st.kind === 'NAND' ||
      st.kind === 'NOR' ||
      st.kind === 'XOR'
    ) {
      inputs.a = getPinValue(runtime, comp.id, 'a');
      inputs.b = getPinValue(runtime, comp.id, 'b');
    } else if (st.kind === 'RELAY') {
      inputs.coil = getPinValue(runtime, comp.id, 'coil');
      inputs.com = getPinValue(runtime, comp.id, 'com');
    }

    const computed = evaluateGateOrRelay(st.kind, inputs, st.interactiveValue);

    // Break symmetric lockstep metastability in cross-coupled bistable loops (e.g. NOR/NAND latches)
    // without disturbing deliberate 1-element oscillators (`isSelfLoop === true`).
    const primaryKey = st.kind === 'RELAY' ? 'nc' : 'out';
    const prevBit = st.currentOutputs[primaryKey] ?? 0;
    const nextBit = computed[primaryKey] ?? 0;
    const toggled = prevBit !== nextBit;

    if (toggled && !st.isSelfLoop && st.consecutiveToggles >= 3 && !slipToken.used) {
      slipToken.used = true;
      st.consecutiveToggles = 0;
      st.nextOutputs = { ...st.currentOutputs };
    } else {
      st.consecutiveToggles = toggled ? st.consecutiveToggles + 1 : 0;
      st.nextOutputs = computed;
    }
  }
}

/**
 * Phase 2: Commit all computed `nextOutputs` atomically into `currentOutputs`
 * and resolve nets bottom-up.
 */
function phase2CommitBottomUp(runtime: ModuleRuntime): void {
  for (const child of runtime.childModules.values()) {
    phase2CommitBottomUp(child);
  }

  for (const st of runtime.primitiveStates.values()) {
    st.currentOutputs = st.nextOutputs;
  }

  resolveLocalNets(runtime);
}

export function createSimulation(
  board: BoardState,
  registry: Record<string, CustomModuleDefinition>,
): SimulationSession {
  const root = compileBoard(board, registry);
  resolveAllNets(root);
  return {
    tick: 0,
    root,
    registry,
  };
}

/**
 * Advances the entire circuit (including all nested module instances) by exactly 1 discrete tick.
 * Every primitive gate and relay has a deterministic 1-tick propagation delay.
 */
export function stepSimulationTick(session: SimulationSession): void {
  phase1EvaluatePrimitives(session.root, { used: false });
  phase2CommitBottomUp(session.root);
  pushBoundaryInputsTopDown(session.root);
  session.tick += 1;
}

/**
 * Preserves existing dynamic state when topology is re-synced or when interactive
 * inputs (switches, buttons, SPST switches) are toggled without advancing gate ticks.
 */
export function setInteractiveInput(
  session: SimulationSession,
  componentId: string,
  value: Bit,
): void {
  const st = session.root.primitiveStates.get(componentId);
  if (!st) return;
  st.interactiveValue = value;

  if (
    st.kind === 'INPUT_SWITCH' ||
    st.kind === 'PUSH_BUTTON' ||
    st.kind === 'MODULE_INPUT'
  ) {
    st.currentOutputs = { out: value };
    st.nextOutputs = { out: value };
  } else if (st.kind === 'SPST_SWITCH') {
    session.root.nets = buildNetGraph(
      session.root.board,
      session.registry,
      session.root.primitiveStates,
    );
  }

  resolveAllNets(session.root);
}

/**
 * Re-compiles a board while preserving interactive switch states and matching primitive
 * outputs where component IDs survived editing (helpful for live interactive editing!).
 */
function copyPreservedState(oldRt: ModuleRuntime, newRt: ModuleRuntime, registry: Record<string, CustomModuleDefinition>): void {
  for (const [compId, newSt] of newRt.primitiveStates.entries()) {
    const oldSt = oldRt.primitiveStates.get(compId);
    if (oldSt && oldSt.kind === newSt.kind) {
      // Keep gate output & clock phase, while adopting interactive switch state from board if changed
      newSt.clockPhase = oldSt.clockPhase;
      if (
        newSt.kind !== 'INPUT_SWITCH' &&
        newSt.kind !== 'SPST_SWITCH' &&
        newSt.kind !== 'PUSH_BUTTON' &&
        newSt.kind !== 'MODULE_INPUT'
      ) {
        newSt.interactiveValue = oldSt.interactiveValue;
        newSt.currentOutputs = { ...oldSt.currentOutputs };
        newSt.nextOutputs = { ...oldSt.nextOutputs };
      } else {
        newSt.currentOutputs = { out: newSt.interactiveValue };
        newSt.nextOutputs = { out: newSt.interactiveValue };
      }
    }
  }
  newRt.nets = buildNetGraph(newRt.board, registry, newRt.primitiveStates);
  for (const [compId, newChild] of newRt.childModules.entries()) {
    const oldChild = oldRt.childModules.get(compId);
    if (oldChild && oldChild.moduleId === newChild.moduleId) {
      copyPreservedState(oldChild, newChild, registry);
    }
  }
}

export function rebuildSimulationPreservingState(
  prevSession: SimulationSession | null,
  board: BoardState,
  registry: Record<string, CustomModuleDefinition>,
): SimulationSession {
  const freshRoot = compileBoard(board, registry);
  if (prevSession) {
    copyPreservedState(prevSession.root, freshRoot, registry);
  }
  resolveAllNets(freshRoot);
  return {
    tick: prevSession?.tick ?? 0,
    root: freshRoot,
    registry,
  };
}
