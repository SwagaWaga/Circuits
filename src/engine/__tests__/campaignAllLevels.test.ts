import { describe, expect, it } from 'vitest';
import { CAMPAIGN_LEVELS } from '../../data/levels';
import { BoardState, Wire } from '../../types/circuit';
import { CustomModuleDefinition } from '../../types/module';
import { buildModuleDefinition, extractPackageCandidate } from '../modulePackager';
import { createSimulation, setInteractiveInput, stepSimulationTick } from '../simulator';
import { readLiveChallengeSnapshot, verifyChallenge } from '../verifier';

function cloneStarter(board: BoardState): BoardState {
  return {
    ...board,
    components: board.components.map((c) => ({ ...c })),
    wires: board.wires.map((w) => ({
      ...w,
      from: { ...w.from },
      to: { ...w.to },
      waypoints: [...w.waypoints],
    })),
  };
}

function wire(id: string, c1: string, p1: string, c2: string, p2: string): Wire {
  return {
    id,
    from: { componentId: c1, pinId: p1 },
    to: { componentId: c2, pinId: p2 },
    waypoints: [],
  };
}

function getChallenge(levelNum: number, challengeIdx = 0) {
  const lvl = CAMPAIGN_LEVELS.find((l) => l.number === levelNum)!;
  return lvl.challenges[challengeIdx];
}

function packageBoard(
  board: BoardState,
  name: string,
  shortLabel: string,
  registry: Record<string, CustomModuleDefinition>,
): CustomModuleDefinition {
  const cand = extractPackageCandidate(board, new Set(), registry);
  expect(cand.warnings).toEqual([]);
  const res = buildModuleDefinition(
    {
      name,
      shortLabel,
      shape: 'ic_rect',
      fillColor: '#fcf9f2',
      accentColor: '#d92b2b',
      pins: cand.pins,
      board: cand.board,
    },
    registry,
  );
  expect(res.module).toBeDefined();
  return res.module!;
}

function pinByLabel(mod: CustomModuleDefinition, label: string): string {
  const p = mod.pins.find((pin) => pin.label === label);
  if (!p) throw new Error(`Pin "${label}" not found on module "${mod.name}"`);
  return p.id;
}

describe('All 16 Campaign Levels (4 Chapters) End-to-End Verification', () => {
  it('verifies all 16 levels & 19 sub-challenges sequentially using Petzold progression', () => {
    expect(CAMPAIGN_LEVELS.length).toBe(16);
    const registry: Record<string, CustomModuleDefinition> = {};

    // CH 1 - Level 1: Telegraph Loop
    const ch1 = getChallenge(1);
    const b1 = cloneStarter(ch1.starterBoard);
    b1.wires.push(
      wire('w1', 'c_vcc', 'out', 'c_key', 'in'),
      wire('w2', 'c_key', 'out', 'c_lamp', 'in'),
      wire('w3', 'c_lamp', 'gnd', 'c_gnd', 'gnd'),
    );
    expect(verifyChallenge(b1, ch1, registry).passed).toBe(true);

    // CH 1 - Level 2: Switches in Series (Physical AND)
    const ch2 = getChallenge(2);
    const b2 = cloneStarter(ch2.starterBoard);
    b2.wires.push(
      wire('w1', 'vcc', 'out', 'in_A', 'in'),
      wire('w2', 'in_A', 'out', 'in_B', 'in'),
      wire('w3', 'in_B', 'out', 'out_Lamp', 'in'),
      wire('w4', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b2, ch2, registry).passed).toBe(true);

    // Also test Live Truth Table snapshot + Failure Diagnostic formatting
    const liveSim = createSimulation(b2, registry);
    setInteractiveInput(liveSim, 'in_A', 1);
    setInteractiveInput(liveSim, 'in_B', 1);
    for (let i = 0; i < 4; i++) stepSimulationTick(liveSim);
    const snap = readLiveChallengeSnapshot(liveSim, b2, ch2);
    expect(snap.activeRowIndex).toBe(3);
    expect(snap.matchesActiveRow).toBe(true);

    // CH 1 - Level 3: Switches in Parallel (Physical OR)
    const ch3 = getChallenge(3);
    const b3 = cloneStarter(ch3.starterBoard);
    b3.wires.push(
      wire('w1', 'vcc', 'out', 'in_A', 'in'),
      wire('w2', 'vcc', 'out', 'in_B', 'in'),
      wire('w3', 'in_A', 'out', 'out_Lamp', 'in'),
      wire('w4', 'in_B', 'out', 'out_Lamp', 'in'),
      wire('w5', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b3, ch3, registry).passed).toBe(true);

    // CH 1 - Level 4: Pet-Selection Puzzle (A OR B) AND C
    const ch4 = getChallenge(4);
    const b4 = cloneStarter(ch4.starterBoard);
    b4.wires.push(
      wire('w1', 'vcc', 'out', 'in_A', 'in'),
      wire('w2', 'vcc', 'out', 'in_B', 'in'),
      wire('w3', 'in_A', 'out', 'in_C', 'in'),
      wire('w4', 'in_B', 'out', 'in_C', 'in'),
      wire('w5', 'in_C', 'out', 'out_Lamp', 'in'),
      wire('w6', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b4, ch4, registry).passed).toBe(true);

    // CH 2 - Level 5: Telegraph Repeater (Relay Buffer)
    const ch5 = getChallenge(5);
    const b5 = cloneStarter(ch5.starterBoard);
    b5.components.push({ id: 'r1', kind: 'RELAY', x: 0, y: 0, rotation: 0 });
    b5.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'in_A', 'out', 'r1', 'coil'),
      wire('w3', 'vcc_out', 'out', 'r1', 'com'),
      wire('w4', 'r1', 'no', 'out_Lamp', 'in'),
      wire('w5', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b5, ch5, registry).passed).toBe(true);

    // CH 2 - Level 6: Relay Inverter (NOT)
    const ch6 = getChallenge(6);
    const b6 = cloneStarter(ch6.starterBoard);
    b6.components.push({ id: 'r1', kind: 'RELAY', x: 0, y: 0, rotation: 0 });
    b6.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'in_A', 'out', 'r1', 'coil'),
      wire('w3', 'vcc_out', 'out', 'r1', 'com'),
      wire('w4', 'r1', 'nc', 'out_Lamp', 'in'),
      wire('w5', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b6, ch6, registry).passed).toBe(true);

    // Check detailed failure diagnostic when wrongly wired to NO instead of NC
    const b6Bad = cloneStarter(ch6.starterBoard);
    b6Bad.components.push({ id: 'r1', kind: 'RELAY', x: 0, y: 0, rotation: 0 });
    b6Bad.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'in_A', 'out', 'r1', 'coil'),
      wire('w3', 'vcc_out', 'out', 'r1', 'com'),
      wire('w4', 'r1', 'no', 'out_Lamp', 'in'),
      wire('w5', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    const badRes = verifyChallenge(b6Bad, ch6, registry);
    expect(badRes.passed).toBe(false);
    expect(badRes.rows[0].details).toContain('Failed on A=0: Expected Lamp ON, got Lamp OFF');

    // CH 2 - Level 7a: Relay AND
    const ch7a = getChallenge(7, 0);
    const b7a = cloneStarter(ch7a.starterBoard);
    b7a.components.push(
      { id: 'r1', kind: 'RELAY', x: -20, y: 0, rotation: 0 },
      { id: 'r2', kind: 'RELAY', x: 100, y: 0, rotation: 0 },
    );
    b7a.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'vcc_in', 'out', 'in_B', 'in'),
      wire('w3', 'in_A', 'out', 'r1', 'coil'),
      wire('w4', 'in_B', 'out', 'r2', 'coil'),
      wire('w5', 'vcc_out', 'out', 'r1', 'com'),
      wire('w6', 'r1', 'no', 'r2', 'com'),
      wire('w7', 'r2', 'no', 'out_Lamp', 'in'),
      wire('w8', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b7a, ch7a, registry).passed).toBe(true);

    // CH 2 - Level 7b: Relay OR
    const ch7b = getChallenge(7, 1);
    const b7b = cloneStarter(ch7b.starterBoard);
    b7b.components.push(
      { id: 'r1', kind: 'RELAY', x: 0, y: -60, rotation: 0 },
      { id: 'r2', kind: 'RELAY', x: 0, y: 60, rotation: 0 },
    );
    b7b.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'vcc_in', 'out', 'in_B', 'in'),
      wire('w3', 'in_A', 'out', 'r1', 'coil'),
      wire('w4', 'in_B', 'out', 'r2', 'coil'),
      wire('w5', 'vcc_out', 'out', 'r1', 'com'),
      wire('w6', 'vcc_out', 'out', 'r2', 'com'),
      wire('w7', 'r1', 'no', 'out_Lamp', 'in'),
      wire('w8', 'r2', 'no', 'out_Lamp', 'in'),
      wire('w9', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b7b, ch7b, registry).passed).toBe(true);

    // CH 2 - Level 8a: Relay NOR (NC in series)
    const ch8a = getChallenge(8, 0);
    const b8a = cloneStarter(ch8a.starterBoard);
    b8a.components.push(
      { id: 'r1', kind: 'RELAY', x: -20, y: 0, rotation: 0 },
      { id: 'r2', kind: 'RELAY', x: 100, y: 0, rotation: 0 },
    );
    b8a.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'vcc_in', 'out', 'in_B', 'in'),
      wire('w3', 'in_A', 'out', 'r1', 'coil'),
      wire('w4', 'in_B', 'out', 'r2', 'coil'),
      wire('w5', 'vcc_out', 'out', 'r1', 'com'),
      wire('w6', 'r1', 'nc', 'r2', 'com'),
      wire('w7', 'r2', 'nc', 'out_Lamp', 'in'),
      wire('w8', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b8a, ch8a, registry).passed).toBe(true);

    // CH 2 - Level 8b: Relay NAND (NC in parallel)
    const ch8b = getChallenge(8, 1);
    const b8b = cloneStarter(ch8b.starterBoard);
    b8b.components.push(
      { id: 'r1', kind: 'RELAY', x: 0, y: -60, rotation: 0 },
      { id: 'r2', kind: 'RELAY', x: 0, y: 60, rotation: 0 },
    );
    b8b.wires.push(
      wire('w1', 'vcc_in', 'out', 'in_A', 'in'),
      wire('w2', 'vcc_in', 'out', 'in_B', 'in'),
      wire('w3', 'in_A', 'out', 'r1', 'coil'),
      wire('w4', 'in_B', 'out', 'r2', 'coil'),
      wire('w5', 'vcc_out', 'out', 'r1', 'com'),
      wire('w6', 'vcc_out', 'out', 'r2', 'com'),
      wire('w7', 'r1', 'nc', 'out_Lamp', 'in'),
      wire('w8', 'r2', 'nc', 'out_Lamp', 'in'),
      wire('w9', 'out_Lamp', 'gnd', 'gnd', 'gnd'),
    );
    expect(verifyChallenge(b8b, ch8b, registry).passed).toBe(true);

    // CH 3 - Level 9: XOR Gate
    const ch9 = getChallenge(9);
    const b9 = cloneStarter(ch9.starterBoard);
    b9.components.push(
      { id: 'or1', kind: 'OR', x: -40, y: -60, rotation: 0 },
      { id: 'nand1', kind: 'NAND', x: -40, y: 60, rotation: 0 },
      { id: 'and1', kind: 'AND', x: 80, y: 0, rotation: 0 },
    );
    b9.wires.push(
      wire('w1', 'in_A', 'out', 'or1', 'a'),
      wire('w2', 'in_B', 'out', 'or1', 'b'),
      wire('w3', 'in_A', 'out', 'nand1', 'a'),
      wire('w4', 'in_B', 'out', 'nand1', 'b'),
      wire('w5', 'or1', 'out', 'and1', 'a'),
      wire('w6', 'nand1', 'out', 'and1', 'b'),
      wire('w7', 'and1', 'out', 'out_Y', 'in'),
    );
    expect(verifyChallenge(b9, ch9, registry).passed).toBe(true);

    // CH 3 - Level 10: Half Adder -> Package HA
    const ch10 = getChallenge(10);
    const b10 = cloneStarter(ch10.starterBoard);
    b10.components.push(
      { id: 'xor1', kind: 'XOR', x: 0, y: -40, rotation: 0 },
      { id: 'and1', kind: 'AND', x: 0, y: 40, rotation: 0 },
    );
    b10.wires.push(
      wire('w1', 'in_A', 'out', 'xor1', 'a'),
      wire('w2', 'in_B', 'out', 'xor1', 'b'),
      wire('w3', 'in_A', 'out', 'and1', 'a'),
      wire('w4', 'in_B', 'out', 'and1', 'b'),
      wire('w5', 'xor1', 'out', 'out_Sum', 'in'),
      wire('w6', 'and1', 'out', 'out_Carry', 'in'),
    );
    expect(verifyChallenge(b10, ch10, registry).passed).toBe(true);
    const modHA = packageBoard(b10, 'Half Adder', 'HA', registry);
    registry[modHA.id] = modHA;

    // CH 3 - Level 11: Full Adder -> Package FA
    const ch11 = getChallenge(11);
    const b11 = cloneStarter(ch11.starterBoard);
    b11.components.push(
      { id: 'ha1', kind: 'CUSTOM_MODULE', moduleId: modHA.id, x: -60, y: -40, rotation: 0 },
      { id: 'ha2', kind: 'CUSTOM_MODULE', moduleId: modHA.id, x: 80, y: 0, rotation: 0 },
      { id: 'or1', kind: 'OR', x: 180, y: 80, rotation: 0 },
    );
    b11.wires.push(
      wire('w1', 'in_A', 'out', 'ha1', pinByLabel(modHA, 'A')),
      wire('w2', 'in_B', 'out', 'ha1', pinByLabel(modHA, 'B')),
      wire('w3', 'ha1', pinByLabel(modHA, 'Sum'), 'ha2', pinByLabel(modHA, 'A')),
      wire('w4', 'in_Cin', 'out', 'ha2', pinByLabel(modHA, 'B')),
      wire('w5', 'ha2', pinByLabel(modHA, 'Sum'), 'out_Sum', 'in'),
      wire('w6', 'ha1', pinByLabel(modHA, 'Carry'), 'or1', 'a'),
      wire('w7', 'ha2', pinByLabel(modHA, 'Carry'), 'or1', 'b'),
      wire('w8', 'or1', 'out', 'out_Cout', 'in'),
    );
    expect(verifyChallenge(b11, ch11, registry).passed).toBe(true);
    const modFA = packageBoard(b11, 'Full Adder', 'FA', registry);
    registry[modFA.id] = modFA;

    // CH 3 - Level 12: 4-Bit Ripple Adder
    const ch12 = getChallenge(12);
    const b12 = cloneStarter(ch12.starterBoard);
    for (let i = 0; i < 4; i++) {
      b12.components.push({
        id: `fa${i}`,
        kind: 'CUSTOM_MODULE',
        moduleId: modFA.id,
        x: 0,
        y: -150 + i * 100,
        rotation: 0,
      });
      b12.wires.push(
        wire(`wa${i}`, `in_A${i}`, 'out', `fa${i}`, pinByLabel(modFA, 'A')),
        wire(`wb${i}`, `in_B${i}`, 'out', `fa${i}`, pinByLabel(modFA, 'B')),
        wire(`ws${i}`, `fa${i}`, pinByLabel(modFA, 'Sum'), `out_S${i}`, 'in'),
      );
      if (i > 0) {
        b12.wires.push(
          wire(`wc${i}`, `fa${i - 1}`, pinByLabel(modFA, 'Cout'), `fa${i}`, pinByLabel(modFA, 'Cin')),
        );
      }
    }
    b12.wires.push(wire('wcout', 'fa3', pinByLabel(modFA, 'Cout'), 'out_Cout', 'in'));
    expect(verifyChallenge(b12, ch12, registry).passed).toBe(true);

    // CH 4 - Level 13: The Oscillator
    const ch13 = getChallenge(13);
    const b13 = cloneStarter(ch13.starterBoard);
    b13.components.push({ id: 'n1', kind: 'NOT', x: 0, y: 0, rotation: 0 });
    b13.wires.push(
      wire('w1', 'n1', 'out', 'n1', 'in'),
      wire('w2', 'n1', 'out', 'out_CLK', 'in'),
    );
    expect(verifyChallenge(b13, ch13, registry).passed).toBe(true);

    // CH 4 - Level 14: 1-Bit Memory (R-S Flip-Flop) -> Package RS
    const ch14 = getChallenge(14);
    const b14 = cloneStarter(ch14.starterBoard);
    b14.components.push(
      { id: 'nTop', kind: 'NOR', x: 0, y: -60, rotation: 0 },
      { id: 'nBot', kind: 'NOR', x: 0, y: 60, rotation: 0 },
    );
    b14.wires.push(
      wire('w1', 'in_S', 'out', 'nTop', 'a'),
      wire('w2', 'in_R', 'out', 'nBot', 'b'),
      wire('w3', 'nTop', 'out', 'nBot', 'a'),
      wire('w4', 'nBot', 'out', 'nTop', 'b'),
      wire('w5', 'nTop', 'out', 'out_Q_bar', 'in'),
      wire('w6', 'nBot', 'out', 'out_Q', 'in'),
    );
    expect(verifyChallenge(b14, ch14, registry).passed).toBe(true);
    const modRS = packageBoard(b14, 'R-S Latch', 'RS', registry);
    registry[modRS.id] = modRS;

    // CH 4 - Level 15: Level-Triggered D-Latch (with D and Clk) -> Package DLAT
    const ch15 = getChallenge(15);
    const b15 = cloneStarter(ch15.starterBoard);
    b15.components.push(
      { id: 'inv', kind: 'NOT', x: -120, y: 60, rotation: 0 },
      { id: 'andS', kind: 'AND', x: 0, y: -60, rotation: 0 },
      { id: 'andR', kind: 'AND', x: 0, y: 60, rotation: 0 },
      { id: 'rs', kind: 'CUSTOM_MODULE', moduleId: modRS.id, x: 120, y: 0, rotation: 0 },
    );
    b15.wires.push(
      wire('w1', 'in_D', 'out', 'andS', 'a'),
      wire('w2', 'in_D', 'out', 'inv', 'in'),
      wire('w3', 'inv', 'out', 'andR', 'a'),
      wire('w4', 'in_Clk', 'out', 'andS', 'b'),
      wire('w5', 'in_Clk', 'out', 'andR', 'b'),
      wire('w6', 'andS', 'out', 'rs', pinByLabel(modRS, 'S')),
      wire('w7', 'andR', 'out', 'rs', pinByLabel(modRS, 'R')),
      wire('w8', 'rs', pinByLabel(modRS, 'Q'), 'out_Q', 'in'),
    );
    expect(verifyChallenge(b15, ch15, registry).passed).toBe(true);
    const modDLatch = packageBoard(b15, 'D-Latch', 'DLAT', registry);
    registry[modDLatch.id] = modDLatch;

    // CH 4 - Level 16a: Edge-Triggered D Flip-Flop -> Package D-FF
    const ch16a = getChallenge(16, 0);
    const b16a = cloneStarter(ch16a.starterBoard);
    b16a.components.push(
      { id: 'invClk', kind: 'NOT', x: -120, y: 80, rotation: 0 },
      { id: 'master', kind: 'CUSTOM_MODULE', moduleId: modDLatch.id, x: -20, y: -20, rotation: 0 },
      { id: 'slave', kind: 'CUSTOM_MODULE', moduleId: modDLatch.id, x: 120, y: 0, rotation: 0 },
      { id: 'invQ', kind: 'NOT', x: 200, y: 60, rotation: 0 },
    );
    b16a.wires.push(
      wire('w1', 'in_D', 'out', 'master', pinByLabel(modDLatch, 'D')),
      wire('w2', 'in_Clk', 'out', 'invClk', 'in'),
      wire('w3', 'invClk', 'out', 'master', pinByLabel(modDLatch, 'Clk')),
      wire('w4', 'master', pinByLabel(modDLatch, 'Q'), 'slave', pinByLabel(modDLatch, 'D')),
      wire('w5', 'in_Clk', 'out', 'slave', pinByLabel(modDLatch, 'Clk')),
      wire('w6', 'slave', pinByLabel(modDLatch, 'Q'), 'out_Q', 'in'),
      wire('w7', 'slave', pinByLabel(modDLatch, 'Q'), 'invQ', 'in'),
      wire('w8', 'invQ', 'out', 'out_Q_bar', 'in'),
    );
    expect(verifyChallenge(b16a, ch16a, registry).passed).toBe(true);
    const modDFF = packageBoard(b16a, 'Edge D-FF', 'D-FF', registry);
    registry[modDFF.id] = modDFF;

    // CH 4 - Level 16b: 4-Bit Binary Counter (0-15)
    const ch16b = getChallenge(16, 1);
    const b16b = cloneStarter(ch16b.starterBoard);
    for (let i = 0; i < 4; i++) {
      b16b.components.push({
        id: `ff${i}`,
        kind: 'CUSTOM_MODULE',
        moduleId: modDFF.id,
        x: -160 + i * 120,
        y: 0,
        rotation: 0,
      });
      b16b.wires.push(
        wire(`wd${i}`, `ff${i}`, pinByLabel(modDFF, 'Q_bar'), `ff${i}`, pinByLabel(modDFF, 'D')),
        wire(`wq${i}`, `ff${i}`, pinByLabel(modDFF, 'Q'), `out_Q${i}`, 'in'),
      );
      if (i === 0) {
        b16b.wires.push(wire('wclk0', 'in_Clk', 'out', 'ff0', pinByLabel(modDFF, 'Clk')));
      } else {
        b16b.wires.push(
          wire(`wclk${i}`, `ff${i - 1}`, pinByLabel(modDFF, 'Q_bar'), `ff${i}`, pinByLabel(modDFF, 'Clk')),
        );
      }
    }
    expect(verifyChallenge(b16b, ch16b, registry).passed).toBe(true);
  });
});
