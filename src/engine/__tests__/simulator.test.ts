import { describe, expect, it } from 'vitest';
import { BoardState } from '../../types/circuit';
import {
  createSimulation,
  getByteDisplayValue,
  getHexDisplayValue,
  getPinValue,
  isLightbulbLit,
  setInteractiveInput,
  stepSimulationTick,
} from '../simulator';

describe('Discrete-Tick Simulation Engine', () => {
  it('simulates Telegraph & Earth Return accurately (requires +V, closed switch, and GND)', () => {
    const board: BoardState = {
      id: 'telegraph',
      name: 'Telegraph',
      components: [
        { id: 'vcc', kind: 'VCC', x: 0, y: 0, rotation: 0 },
        { id: 'sw', kind: 'SPST_SWITCH', x: 100, y: 0, rotation: 0, initialValue: 0 },
        { id: 'bulb', kind: 'LIGHTBULB', x: 200, y: 0, rotation: 0 },
        { id: 'gnd', kind: 'GROUND', x: 200, y: 100, rotation: 0 },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'sw', pinId: 'in' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'sw', pinId: 'out' }, to: { componentId: 'bulb', pinId: 'in' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'bulb', pinId: 'gnd' }, to: { componentId: 'gnd', pinId: 'gnd' }, waypoints: [] },
      ],
    };

    const sim = createSimulation(board, {});
    expect(isLightbulbLit(sim.root, 'bulb')).toBe(false);

    setInteractiveInput(sim, 'sw', 1);
    expect(isLightbulbLit(sim.root, 'bulb')).toBe(true);

    // Without GND wire, bulb does not light
    const ungroundedBoard: BoardState = {
      ...board,
      wires: board.wires.slice(0, 2),
    };
    const simNoGnd = createSimulation(ungroundedBoard, {});
    setInteractiveInput(simNoGnd, 'sw', 1);
    expect(isLightbulbLit(simNoGnd.root, 'bulb')).toBe(false);

    // Direct short across bulb (in tied directly to gnd) must NOT light bulb
    const shortedBoard: BoardState = {
      ...board,
      wires: [
        ...board.wires,
        { id: 'w_short', from: { componentId: 'bulb', pinId: 'in' }, to: { componentId: 'bulb', pinId: 'gnd' }, waypoints: [] },
      ],
    };
    const simShort = createSimulation(shortedBoard, {});
    setInteractiveInput(simShort, 'sw', 1);
    expect(isLightbulbLit(simShort.root, 'bulb')).toBe(false);
  });

  it('runs a Relay Inverter (NOT) and a Relay Oscillator without stack overflow', () => {
    const oscillatorBoard: BoardState = {
      id: 'osc',
      name: 'Relay Oscillator',
      components: [
        { id: 'vcc', kind: 'VCC', x: 0, y: 0, rotation: 0 },
        { id: 'rly', kind: 'RELAY', x: 120, y: 0, rotation: 0 },
        { id: 'led', kind: 'LED', x: 260, y: 0, rotation: 0 },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'rly', pinId: 'com' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'rly', pinId: 'nc' }, to: { componentId: 'rly', pinId: 'coil' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'rly', pinId: 'nc' }, to: { componentId: 'led', pinId: 'in' }, waypoints: [] },
      ],
    };

    const sim = createSimulation(oscillatorBoard, {});
    const trace: number[] = [];
    for (let i = 0; i < 8; i++) {
      stepSimulationTick(sim);
      trace.push(getPinValue(sim.root, 'led', 'in'));
    }
    expect(trace).toEqual([1, 0, 1, 0, 1, 0, 1, 0]);
  });

  it('maintains state in a cross-coupled NOR R-S Flip-Flop', () => {
    const rsBoard: BoardState = {
      id: 'rs',
      name: 'RS Latch',
      components: [
        { id: 's', kind: 'INPUT_SWITCH', x: 0, y: 0, rotation: 0, initialValue: 0 },
        { id: 'r', kind: 'INPUT_SWITCH', x: 0, y: 120, rotation: 0, initialValue: 0 },
        { id: 'norTop', kind: 'NOR', x: 160, y: 0, rotation: 0 }, // outputs Q_bar
        { id: 'norBot', kind: 'NOR', x: 160, y: 120, rotation: 0 }, // outputs Q
        { id: 'q', kind: 'LED', x: 300, y: 120, rotation: 0 },
        { id: 'qbar', kind: 'LED', x: 300, y: 0, rotation: 0 },
      ],
      wires: [
        { id: 'w1', from: { componentId: 's', pinId: 'out' }, to: { componentId: 'norTop', pinId: 'a' }, waypoints: [] },
        { id: 'w2', from: { componentId: 'r', pinId: 'out' }, to: { componentId: 'norBot', pinId: 'b' }, waypoints: [] },
        { id: 'w3', from: { componentId: 'norTop', pinId: 'out' }, to: { componentId: 'norBot', pinId: 'a' }, waypoints: [] },
        { id: 'w4', from: { componentId: 'norBot', pinId: 'out' }, to: { componentId: 'norTop', pinId: 'b' }, waypoints: [] },
        { id: 'w5', from: { componentId: 'norBot', pinId: 'out' }, to: { componentId: 'q', pinId: 'in' }, waypoints: [] },
        { id: 'w6', from: { componentId: 'norTop', pinId: 'out' }, to: { componentId: 'qbar', pinId: 'in' }, waypoints: [] },
      ],
    };

    const sim = createSimulation(rsBoard, {});
    // Reset first (R=1, S=0)
    setInteractiveInput(sim, 'r', 1);
    setInteractiveInput(sim, 's', 0);
    for (let i = 0; i < 6; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q', 'in')).toBe(0);
    expect(getPinValue(sim.root, 'qbar', 'in')).toBe(1);

    // Hold (R=0, S=0) -> stays 0
    setInteractiveInput(sim, 'r', 0);
    for (let i = 0; i < 6; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q', 'in')).toBe(0);

    // Set (S=1, R=0) -> Q becomes 1
    setInteractiveInput(sim, 's', 1);
    for (let i = 0; i < 6; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q', 'in')).toBe(1);
    expect(getPinValue(sim.root, 'qbar', 'in')).toBe(0);

    // Hold (S=0, R=0) -> remembers 1!
    setInteractiveInput(sim, 's', 0);
    for (let i = 0; i < 6; i++) stepSimulationTick(sim);
    expect(getPinValue(sim.root, 'q', 'in')).toBe(1);
    expect(getPinValue(sim.root, 'qbar', 'in')).toBe(0);
  });

  it('decodes Hex and Byte display values properly', () => {
    const board: BoardState = {
      id: 'disp',
      name: 'Displays',
      components: [
        { id: 'vcc', kind: 'VCC', x: 0, y: 0, rotation: 0 },
        { id: 'hex', kind: 'HEX_DISPLAY', x: 200, y: 0, rotation: 0 },
        { id: 'byte', kind: 'BYTE_DISPLAY', x: 200, y: 200, rotation: 0 },
      ],
      wires: [
        // Hex = 1010 (10 = A)
        { id: 'h3', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'hex', pinId: 'd3' }, waypoints: [] },
        { id: 'h1', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'hex', pinId: 'd1' }, waypoints: [] },
        // Byte = 01000011 (67)
        { id: 'b6', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'byte', pinId: 'd6' }, waypoints: [] },
        { id: 'b1', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'byte', pinId: 'd1' }, waypoints: [] },
        { id: 'b0', from: { componentId: 'vcc', pinId: 'out' }, to: { componentId: 'byte', pinId: 'd0' }, waypoints: [] },
      ],
    };

    const sim = createSimulation(board, {});
    expect(getHexDisplayValue(sim.root, 'hex')).toBe(10);
    expect(getByteDisplayValue(sim.root, 'byte')).toBe(67);
  });
});
