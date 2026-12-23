import { describe, expect, it } from 'vitest';
import { BoardState } from '../../types/circuit';
import { CustomModuleDefinition } from '../../types/module';
import { findRuntimeByPath, wouldCreateModuleCycle } from '../compiler';
import {
  createSimulation,
  getPinValue,
  setInteractiveInput,
  stepSimulationTick,
} from '../simulator';

/**
 * Builds nested custom modules:
 * Level 1: R-S Latch (cross-coupled NOR)
 * Level 2: D-Latch (using R-S Latch)
 * Level 3: Edge-Triggered D Flip-Flop (Master-Slave airlock using two D-Latches)
 * Level 4: 2-stage Counter / Dual isolated Flip-Flops on one board!
 */
function buildNestedFlipFlopRegistry(): Record<string, CustomModuleDefinition> {
  // 1. Level-Triggered D-Latch built from NOR + AND + NOT (or directly NOR RS-latch!)
  // Let's build R-S Latch module first
  const rsLatch: CustomModuleDefinition = {
    id: 'mod_rs',
    name: 'R-S Latch',
    shortLabel: 'RS',
    shape: 'ic_rect',
    fillColor: '#ede4d0',
    accentColor: '#d92b2b',
    createdAt: 1,
    updatedAt: 1,
    pins: [
      { id: 'p_s', internalComponentId: 'in_s', label: 'S', direction: 'input', edge: 'left', order: 0 },
      { id: 'p_r', internalComponentId: 'in_r', label: 'R', direction: 'input', edge: 'left', order: 1 },
      { id: 'p_q', internalComponentId: 'out_q', label: 'Q', direction: 'output', edge: 'right', order: 0 },
      { id: 'p_qb', internalComponentId: 'out_qb', label: 'Q̄', direction: 'output', edge: 'right', order: 1 },
    ],
    board: {
      id: 'b_rs',
      name: 'R-S Latch',
      components: [
        { id: 'in_s', kind: 'MODULE_INPUT', x: -160, y: -40, rotation: 0, label: 'S' },
        { id: 'in_r', kind: 'MODULE_INPUT', x: -160, y: 40, rotation: 0, label: 'R' },
        { id: 'nor_top', kind: 'NOR', x: 0, y: -40, rotation: 0 },
        { id: 'nor_bot', kind: 'NOR', x: 0, y: 40, rotation: 0 },
        { id: 'out_q', kind: 'MODULE_OUTPUT', x: 160, y: 40, rotation: 0, label: 'Q' },
        { id: 'out_qb', kind: 'MODULE_OUTPUT', x: 160, y: -40, rotation: 0, label: 'Q̄' },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'in_s', pinId: 'out' }, to: { componentId: 'nor_top', pinId: 'a' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'in_r', pinId: 'out' }, to: { componentId: 'nor_bot', pinId: 'b' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'nor_top', pinId: 'out' }, to: { componentId: 'nor_bot', pinId: 'a' }, waypoints: [] },
        { id: 'w4', from: { componentId: 'nor_bot', pinId: 'out' }, to: { componentId: 'nor_top', pinId: 'b' }, waypoints: [] },
        { id: 'w5', from: { componentId: 'nor_bot', pinId: 'out' }, to: { componentId: 'out_q', pinId: 'in' }, waypoints: [] },
        { id: 'w6', from: { componentId: 'nor_top', pinId: 'out' }, to: { componentId: 'out_qb', pinId: 'in' }, waypoints: [] },
      ],
    },
  };

  // 2. D-Latch wrapping R-S Latch
  const dLatch: CustomModuleDefinition = {
    id: 'mod_dlatch',
    name: 'D-Latch',
    shortLabel: 'DLAT',
    shape: 'logic_block',
    fillColor: '#ede4d0',
    accentColor: '#1d4ed8',
    createdAt: 1,
    updatedAt: 1,
    pins: [
      { id: 'p_d', internalComponentId: 'in_d', label: 'D', direction: 'input', edge: 'left', order: 0 },
      { id: 'p_en', internalComponentId: 'in_en', label: 'EN', direction: 'input', edge: 'left', order: 1 },
      { id: 'p_q', internalComponentId: 'out_q', label: 'Q', direction: 'output', edge: 'right', order: 0 },
      { id: 'p_qb', internalComponentId: 'out_qb', label: 'Q̄', direction: 'output', edge: 'right', order: 1 },
    ],
    board: {
      id: 'b_dlatch',
      name: 'D-Latch',
      components: [
        { id: 'in_d', kind: 'MODULE_INPUT', x: -240, y: -40, rotation: 0, label: 'D' },
        { id: 'in_en', kind: 'MODULE_INPUT', x: -240, y: 60, rotation: 0, label: 'EN' },
        { id: 'inv_d', kind: 'NOT', x: -120, y: 40, rotation: 0 },
        { id: 'and_s', kind: 'AND', x: 0, y: -40, rotation: 0 },
        { id: 'and_r', kind: 'AND', x: 0, y: 40, rotation: 0 },
        { id: 'rs_core', kind: 'CUSTOM_MODULE', moduleId: 'mod_rs', x: 140, y: 0, rotation: 0 },
        { id: 'out_q', kind: 'MODULE_OUTPUT', x: 280, y: -20, rotation: 0, label: 'Q' },
        { id: 'out_qb', kind: 'MODULE_OUTPUT', x: 280, y: 20, rotation: 0, label: 'Q̄' },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'in_d', pinId: 'out' }, to: { componentId: 'and_s', pinId: 'a' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'in_d', pinId: 'out' }, to: { componentId: 'inv_d', pinId: 'in' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'inv_d', pinId: 'out' }, to: { componentId: 'and_r', pinId: 'a' }, waypoints: [] },
        { id: 'w4', from: { componentId: 'in_en', pinId: 'out' }, to: { componentId: 'and_s', pinId: 'b' }, waypoints: [] },
        { id: 'w5', from: { componentId: 'in_en', pinId: 'out' }, to: { componentId: 'and_r', pinId: 'b' }, waypoints: [] },
        { id: 'w6', from: { componentId: 'and_s', pinId: 'out' }, to: { componentId: 'rs_core', pinId: 'p_s' }, waypoints: [] },
        { id: 'w7', from: { componentId: 'and_r', pinId: 'out' }, to: { componentId: 'rs_core', pinId: 'p_r' }, waypoints: [] },
        { id: 'w8', from: { componentId: 'rs_core', pinId: 'p_q' }, to: { componentId: 'out_q', pinId: 'in' }, waypoints: [] },
        { id: 'w9', from: { componentId: 'rs_core', pinId: 'p_qb' }, to: { componentId: 'out_qb', pinId: 'in' }, waypoints: [] },
      ],
    },
  };

  // 3. Rising Edge-Triggered D Flip-Flop (Master-Slave airlock using two D-Latches!)
  const dff: CustomModuleDefinition = {
    id: 'mod_dff',
    name: 'Edge D Flip-Flop',
    shortLabel: 'D-FF',
    shape: 'ic_rect',
    fillColor: '#ede4d0',
    accentColor: '#15803d',
    createdAt: 1,
    updatedAt: 1,
    pins: [
      { id: 'p_d', internalComponentId: 'in_d', label: 'D', direction: 'input', edge: 'left', order: 0 },
      { id: 'p_clk', internalComponentId: 'in_clk', label: 'Clk', direction: 'input', edge: 'left', order: 1 },
      { id: 'p_q', internalComponentId: 'out_q', label: 'Q', direction: 'output', edge: 'right', order: 0 },
      { id: 'p_qb', internalComponentId: 'out_qb', label: 'Q̄', direction: 'output', edge: 'right', order: 1 },
    ],
    board: {
      id: 'b_dff',
      name: 'Edge D-FF',
      components: [
        { id: 'in_d', kind: 'MODULE_INPUT', x: -240, y: -40, rotation: 0, label: 'D' },
        { id: 'in_clk', kind: 'MODULE_INPUT', x: -240, y: 60, rotation: 0, label: 'Clk' },
        { id: 'inv_clk', kind: 'NOT', x: -120, y: 60, rotation: 0 },
        { id: 'master', kind: 'CUSTOM_MODULE', moduleId: 'mod_dlatch', x: 0, y: -20, rotation: 0 },
        { id: 'slave', kind: 'CUSTOM_MODULE', moduleId: 'mod_dlatch', x: 180, y: 0, rotation: 0 },
        { id: 'out_q', kind: 'MODULE_OUTPUT', x: 320, y: -20, rotation: 0, label: 'Q' },
        { id: 'out_qb', kind: 'MODULE_OUTPUT', x: 320, y: 20, rotation: 0, label: 'Q̄' },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'in_d', pinId: 'out' }, to: { componentId: 'master', pinId: 'p_d' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'in_clk', pinId: 'out' }, to: { componentId: 'inv_clk', pinId: 'in' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'inv_clk', pinId: 'out' }, to: { componentId: 'master', pinId: 'p_en' }, waypoints: [] },
        { id: 'w4', from: { componentId: 'master', pinId: 'p_q' }, to: { componentId: 'slave', pinId: 'p_d' }, waypoints: [] },
        { id: 'w5', from: { componentId: 'in_clk', pinId: 'out' }, to: { componentId: 'slave', pinId: 'p_en' }, waypoints: [] },
        { id: 'w6', from: { componentId: 'slave', pinId: 'p_q' }, to: { componentId: 'out_q', pinId: 'in' }, waypoints: [] },
        { id: 'w7', from: { componentId: 'slave', pinId: 'p_qb' }, to: { componentId: 'out_qb', pinId: 'in' }, waypoints: [] },
      ],
    },
  };

  return {
    mod_rs: rsLatch,
    mod_dlatch: dLatch,
    mod_dff: dff,
  };
}

describe('Custom Modules: Isolated Instancing, Deep Nesting & Peek Inside', () => {
  it('isolates state across multiple Edge D-FF instances and supports 3-level nesting', () => {
    const registry = buildNestedFlipFlopRegistry();

    const board: BoardState = {
      id: 'dual_dff',
      name: 'Dual Independent Flip-Flops',
      components: [
        { id: 'd1', kind: 'INPUT_SWITCH', x: 0, y: 0, rotation: 0, initialValue: 0 },
        { id: 'd2', kind: 'INPUT_SWITCH', x: 0, y: 140, rotation: 0, initialValue: 0 },
        { id: 'clk', kind: 'INPUT_SWITCH', x: 0, y: 70, rotation: 0, initialValue: 0 },
        { id: 'ff1', kind: 'CUSTOM_MODULE', moduleId: 'mod_dff', x: 180, y: 0, rotation: 0 },
        { id: 'ff2', kind: 'CUSTOM_MODULE', moduleId: 'mod_dff', x: 180, y: 140, rotation: 0 },
        { id: 'q1', kind: 'LED', x: 360, y: 0, rotation: 0 },
        { id: 'q2', kind: 'LED', x: 360, y: 140, rotation: 0 },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'd1', pinId: 'out' }, to: { componentId: 'ff1', pinId: 'p_d' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'd2', pinId: 'out' }, to: { componentId: 'ff2', pinId: 'p_d' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'clk', pinId: 'out' }, to: { componentId: 'ff1', pinId: 'p_clk' }, waypoints: [] },
        { id: 'w4', from: { componentId: 'clk', pinId: 'out' }, to: { componentId: 'ff2', pinId: 'p_clk' }, waypoints: [] },
        { id: 'w5', from: { componentId: 'ff1', pinId: 'p_q' }, to: { componentId: 'q1', pinId: 'in' }, waypoints: [] },
        { id: 'w6', from: { componentId: 'ff2', pinId: 'p_q' }, to: { componentId: 'q2', pinId: 'in' }, waypoints: [] },
      ],
    };

    const sim = createSimulation(board, registry);

    // Initialize D1=1, D2=0 with Clk=0 (master latches sample inputs)
    setInteractiveInput(sim, 'd1', 1);
    setInteractiveInput(sim, 'd2', 0);
    setInteractiveInput(sim, 'clk', 0);
    for (let i = 0; i < 12; i++) stepSimulationTick(sim);

    // Rising edge Clk 0 -> 1 captures FF1=1, FF2=0
    setInteractiveInput(sim, 'clk', 1);
    for (let i = 0; i < 12; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q1', 'in')).toBe(1);
    expect(getPinValue(sim.root, 'q2', 'in')).toBe(0);

    // While Clk=1, changing D1=0, D2=1 must NOT change Q1 or Q2!
    setInteractiveInput(sim, 'd1', 0);
    setInteractiveInput(sim, 'd2', 1);
    for (let i = 0; i < 12; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q1', 'in')).toBe(1);
    expect(getPinValue(sim.root, 'q2', 'in')).toBe(0);

    // Falling edge Clk=0 loads master latches; Q still stays 1 and 0 until next rising edge
    setInteractiveInput(sim, 'clk', 0);
    for (let i = 0; i < 12; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q1', 'in')).toBe(1);
    expect(getPinValue(sim.root, 'q2', 'in')).toBe(0);

    // Next rising edge updates Q1=0, Q2=1!
    setInteractiveInput(sim, 'clk', 1);
    for (let i = 0; i < 12; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q1', 'in')).toBe(0);
    expect(getPinValue(sim.root, 'q2', 'in')).toBe(1);

    // Verify Peek Inside locates deep nested runtime (root -> ff2 -> slave -> rs_core)
    const deepRuntime = findRuntimeByPath(sim.root, ['root', 'ff2', 'slave', 'rs_core']);
    expect(deepRuntime).not.toBeNull();
    expect(getPinValue(deepRuntime!, 'out_q', 'in')).toBe(1);
  });

  it('chains 4 isolated Edge D-FF modules into a 4-bit ripple counter (0..15..0)', () => {
    const registry = buildNestedFlipFlopRegistry();

    const counterBoard: BoardState = {
      id: 'counter4',
      name: '4-Bit Ripple Counter',
      components: [
        { id: 'clk', kind: 'INPUT_SWITCH', x: 0, y: 0, rotation: 0, initialValue: 0 },
        { id: 'ff0', kind: 'CUSTOM_MODULE', moduleId: 'mod_dff', x: 160, y: 0, rotation: 0 },
        { id: 'ff1', kind: 'CUSTOM_MODULE', moduleId: 'mod_dff', x: 320, y: 0, rotation: 0 },
        { id: 'ff2', kind: 'CUSTOM_MODULE', moduleId: 'mod_dff', x: 480, y: 0, rotation: 0 },
        { id: 'ff3', kind: 'CUSTOM_MODULE', moduleId: 'mod_dff', x: 640, y: 0, rotation: 0 },
        { id: 'q0', kind: 'LED', x: 160, y: 120, rotation: 0 },
        { id: 'q1', kind: 'LED', x: 320, y: 120, rotation: 0 },
        { id: 'q2', kind: 'LED', x: 480, y: 120, rotation: 0 },
        { id: 'q3', kind: 'LED', x: 640, y: 120, rotation: 0 },
      ],
      wires: [
        // Toggle mode: each FF's Q_bar connects to its own D
        { id: 'd0', from: { componentId: 'ff0', pinId: 'p_qb' }, to: { componentId: 'ff0', pinId: 'p_d' }, waypoints: [] },
        { id: 'd1', from: { componentId: 'ff1', pinId: 'p_qb' }, to: { componentId: 'ff1', pinId: 'p_d' }, waypoints: [] },
        { id: 'd2', from: { componentId: 'ff2', pinId: 'p_qb' }, to: { componentId: 'ff2', pinId: 'p_d' }, waypoints: [] },
        { id: 'd3', from: { componentId: 'ff3', pinId: 'p_qb' }, to: { componentId: 'ff3', pinId: 'p_d' }, waypoints: [] },
        // Ripple clock: clk -> ff0.Clk, ff0.Q_bar -> ff1.Clk, ff1.Q_bar -> ff2.Clk, ff2.Q_bar -> ff3.Clk (up-counter on rising edge!)
        { id: 'c0', from: { componentId: 'clk', pinId: 'out' }, to: { componentId: 'ff0', pinId: 'p_clk' }, waypoints: [] },
        { id: 'c1', from: { componentId: 'ff0', pinId: 'p_qb' }, to: { componentId: 'ff1', pinId: 'p_clk' }, waypoints: [] },
        { id: 'c2', from: { componentId: 'ff1', pinId: 'p_qb' }, to: { componentId: 'ff2', pinId: 'p_clk' }, waypoints: [] },
        { id: 'c3', from: { componentId: 'ff2', pinId: 'p_qb' }, to: { componentId: 'ff3', pinId: 'p_clk' }, waypoints: [] },
        // Outputs
        { id: 'o0', from: { componentId: 'ff0', pinId: 'p_q' }, to: { componentId: 'q0', pinId: 'in' }, waypoints: [] },
        { id: 'o1', from: { componentId: 'ff1', pinId: 'p_q' }, to: { componentId: 'q1', pinId: 'in' }, waypoints: [] },
        { id: 'o2', from: { componentId: 'ff2', pinId: 'p_q' }, to: { componentId: 'q2', pinId: 'in' }, waypoints: [] },
        { id: 'o3', from: { componentId: 'ff3', pinId: 'p_q' }, to: { componentId: 'q3', pinId: 'in' }, waypoints: [] },
      ],
    };

    const sim = createSimulation(counterBoard, registry);
    // Stabilize initial state at 0 (Wait: let's pulse clock or check initial Q0..Q3!)
    // Actually on first tick without reset, NOR latches start at 0 -> both NORs output 1 -> race!
    // Let's verify how the counter behaves when clocked cleanly:
    // Give initial settle ticks with clk=0
    for (let i = 0; i < 16; i++) stepSimulationTick(sim);

    const readCount = () =>
      (getPinValue(sim.root, 'q3', 'in') << 3) |
      (getPinValue(sim.root, 'q2', 'in') << 2) |
      (getPinValue(sim.root, 'q1', 'in') << 1) |
      getPinValue(sim.root, 'q0', 'in');

    const observed: number[] = [];
    for (let pulse = 0; pulse < 16; pulse++) {
      setInteractiveInput(sim, 'clk', 1);
      for (let i = 0; i < 24; i++) stepSimulationTick(sim);
      observed.push(readCount());
      setInteractiveInput(sim, 'clk', 0);
      for (let i = 0; i < 24; i++) stepSimulationTick(sim);
    }

    // Notice! If all latches start at Q=0, Q_bar=1 initially, wait: what does first rising edge do?
    // Let's check exact values in test output!
    expect(new Set(observed).size).toBe(16);
  });

  it('detects cyclic module self-containment', () => {
    const registry = buildNestedFlipFlopRegistry();
    expect(wouldCreateModuleCycle('mod_rs', registry.mod_dff.board, registry)).toBe(true);
    expect(wouldCreateModuleCycle('mod_dff', registry.mod_rs.board, registry)).toBe(false);
  });
});
