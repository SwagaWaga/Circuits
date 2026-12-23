import { Bit, BoardState, ComponentInstance } from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import {
  LevelChallenge,
  VerificationResult,
  VerificationRowResult,
} from '../types/campaign';
import {
  createSimulation,
  getNetStateForPin,
  getPinValue,
  isLightbulbLit,
  setInteractiveInput,
  SimulationSession,
  stepSimulationTick,
} from './simulator';

export function findPortComponent(
  board: BoardState,
  portKey: string,
  direction: 'input' | 'output',
): ComponentInstance | undefined {
  const inputKinds = new Set([
    'INPUT_SWITCH',
    'SPST_SWITCH',
    'PUSH_BUTTON',
    'MODULE_INPUT',
    'CLOCK',
  ]);
  const outputKinds = new Set(['LED', 'LIGHTBULB', 'MODULE_OUTPUT']);

  const byPortKey = board.components.find((c) => c.portKey === portKey);
  if (byPortKey) return byPortKey;

  const lower = portKey.toLowerCase();
  return board.components.find((c) => {
    const matchesKind =
      direction === 'input' ? inputKinds.has(c.kind) : outputKinds.has(c.kind);
    return matchesKind && (c.label ?? '').trim().toLowerCase() === lower;
  });
}

function readOutputPortBit(session: SimulationSession, comp: ComponentInstance): Bit {
  if (comp.kind === 'LIGHTBULB') {
    return isLightbulbLit(session.root, comp.id) ? 1 : 0;
  }
  return getPinValue(session.root, comp.id, 'in');
}

function formatTruthFailureDetail(
  inputs: Record<string, Bit>,
  expected: Record<string, Bit>,
  actual: Record<string, Bit>,
  outputPorts: Map<string, ComponentInstance>,
  session: SimulationSession,
): string {
  const inStr = Object.entries(inputs)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');

  const mismatches: string[] = [];
  for (const [k, exp] of Object.entries(expected)) {
    const got = actual[k];
    if (got !== exp) {
      const comp = outputPorts.get(k);
      if (comp?.kind === 'LIGHTBULB') {
        const expTxt = exp === 1 ? 'Lamp ON' : 'Lamp OFF';
        const gotTxt = got === 1 ? 'Lamp ON' : 'Lamp OFF';
        const inNet = getNetStateForPin(session.root, comp.id, 'in');
        const gndNet = getNetStateForPin(session.root, comp.id, 'gnd');
        if (exp === 1 && inNet.value === 1 && !gndNet.grounded) {
          mismatches.push(`Expected ${expTxt}, got ${gotTxt} (Lamp is missing GND return!)`);
        } else if (inNet.shortCircuit || gndNet.shortCircuit) {
          mismatches.push(`Expected ${expTxt}, got ${gotTxt} (Short circuit between +V and GND!)`);
        } else {
          mismatches.push(`Expected ${expTxt}, got ${gotTxt}`);
        }
      } else {
        mismatches.push(`Expected ${k}=${exp}, got ${k}=${got}`);
      }
    }
  }
  return `Failed on ${inStr}: ${mismatches.join('; ')}`;
}

export interface LiveChallengeSnapshot {
  inputs: Record<string, Bit>;
  outputs: Record<string, Bit>;
  activeRowIndex: number;
  matchesActiveRow: boolean | null;
}

/**
 * Reads the live state of all challenge ports from the running simulation
 * so the Live Interactive Truth Table highlights the matching row in real time.
 */
export function readLiveChallengeSnapshot(
  session: SimulationSession | null,
  board: BoardState,
  challenge: LevelChallenge,
): LiveChallengeSnapshot {
  const inputs: Record<string, Bit> = {};
  const outputs: Record<string, Bit> = {};
  if (!session) {
    return { inputs, outputs, activeRowIndex: -1, matchesActiveRow: null };
  }

  const spec = challenge.verification;
  if (spec.kind === 'earth_return_lamp') {
    const sw = findPortComponent(board, spec.switchPortKey, 'input');
    const lamp = findPortComponent(board, spec.lampPortKey, 'output');
    if (sw) {
      const st = session.root.primitiveStates.get(sw.id);
      inputs[spec.switchPortKey] = st ? st.interactiveValue : (sw.initialValue ?? 0);
    }
    if (lamp) {
      outputs[spec.lampPortKey] = readOutputPortBit(session, lamp);
    }
    const activeRowIndex = inputs[spec.switchPortKey] === 1 ? 1 : 0;
    const expected = inputs[spec.switchPortKey] === 1 ? 1 : 0;
    return {
      inputs,
      outputs,
      activeRowIndex,
      matchesActiveRow: outputs[spec.lampPortKey] === expected,
    };
  }

  if (spec.kind === 'truth_table' && spec.cases.length > 0) {
    const inKeys = Object.keys(spec.cases[0].inputs);
    const outKeys = Object.keys(spec.cases[0].expectedOutputs);

    for (const k of inKeys) {
      const comp = findPortComponent(board, k, 'input');
      if (comp) {
        const st = session.root.primitiveStates.get(comp.id);
        inputs[k] =
          comp.kind === 'SPST_SWITCH'
            ? (st?.interactiveValue ?? comp.initialValue ?? 0)
            : getPinValue(session.root, comp.id, 'out');
      }
    }
    for (const k of outKeys) {
      const comp = findPortComponent(board, k, 'output');
      if (comp) {
        outputs[k] = readOutputPortBit(session, comp);
      }
    }

    const activeRowIndex = spec.cases.findIndex((c) =>
      inKeys.every((k) => c.inputs[k] === inputs[k]),
    );
    const matchesActiveRow =
      activeRowIndex >= 0
        ? outKeys.every(
            (k) => spec.cases[activeRowIndex].expectedOutputs[k] === outputs[k],
          )
        : null;

    return { inputs, outputs, activeRowIndex, matchesActiveRow };
  }

  return { inputs, outputs, activeRowIndex: -1, matchesActiveRow: null };
}

function evaluateEarthReturn(
  session: SimulationSession,
  sw: ComponentInstance,
  lamp: ComponentInstance,
  switchPortKey: string,
  lampPortKey: string,
): VerificationRowResult[] {
  const rows: VerificationRowResult[] = [];

  setInteractiveInput(session, sw.id, 0);
  for (let t = 0; t < 4; t++) stepSimulationTick(session);
  const lampOff = readOutputPortBit(session, lamp);
  const gndNetOff = getNetStateForPin(session.root, lamp.id, 'gnd');
  rows.push({
    label: 'Key Open (OFF) → Lamp OFF',
    inputs: { [switchPortKey]: 0 },
    expected: { [lampPortKey]: 0 },
    actual: { [lampPortKey]: lampOff },
    passed: lampOff === 0,
    details:
      lampOff === 0
        ? gndNetOff.grounded
          ? 'Earth return connected'
          : undefined
        : `Failed on ${switchPortKey}=0: Expected Lamp OFF, got Lamp ON`,
  });

  setInteractiveInput(session, sw.id, 1);
  for (let t = 0; t < 4; t++) stepSimulationTick(session);
  const lampOn = readOutputPortBit(session, lamp);
  const inNetOn = getNetStateForPin(session.root, lamp.id, 'in');
  const gndNetOn = getNetStateForPin(session.root, lamp.id, 'gnd');
  const shortCircuited = inNetOn.shortCircuit || gndNetOn.shortCircuit;

  let detail = '';
  if (shortCircuited) {
    detail = 'Short circuit detected between +V and GND!';
  } else if (inNetOn.value === 1 && !gndNetOn.grounded) {
    detail = 'Failed on Key=1: Lamp receives +V, but its GND pin is not connected to Earth Ground!';
  } else if (inNetOn.value === 0 && gndNetOn.grounded) {
    detail = 'Failed on Key=1: Lamp is grounded, but no +V reaches IN through the closed Key.';
  } else if (lampOn === 1) {
    detail = 'Closed conductive loop verified: +V → Key → Lamp → Earth Ground!';
  } else {
    detail = 'Failed on Key=1: Expected Lamp ON, got Lamp OFF.';
  }

  rows.push({
    label: 'Key Closed (ON) → Lamp ON',
    inputs: { [switchPortKey]: 1 },
    expected: { [lampPortKey]: 1 },
    actual: { [lampPortKey]: lampOn },
    passed: lampOn === 1 && !shortCircuited,
    details: detail,
  });

  return rows;
}

export function verifyChallenge(
  board: BoardState,
  challenge: LevelChallenge,
  registry: Record<string, CustomModuleDefinition>,
): VerificationResult {
  const errors: string[] = [];
  const rows: VerificationRowResult[] = [];
  const spec = challenge.verification;

  if (spec.kind === 'earth_return_lamp') {
    const sw = findPortComponent(board, spec.switchPortKey, 'input');
    const lamp = findPortComponent(board, spec.lampPortKey, 'output');
    if (!sw) errors.push(`Missing switch labeled "${spec.switchPortKey}".`);
    if (!lamp) errors.push(`Missing lightbulb labeled "${spec.lampPortKey}".`);
    if (errors.length > 0 || !sw || !lamp) {
      return { passed: false, summary: errors[0], rows, errors };
    }

    const session = createSimulation(board, registry);
    const resRows = evaluateEarthReturn(
      session,
      sw,
      lamp,
      spec.switchPortKey,
      spec.lampPortKey,
    );
    const passed = resRows.every((r) => r.passed);
    const firstFail = resRows.find((r) => !r.passed);
    return {
      passed,
      summary: passed
        ? 'Telegraph & Earth Return verified!'
        : firstFail?.details || 'Circuit incomplete — check +V, Key, Lamp, and Earth Ground.',
      rows: resRows,
      errors,
    };
  }

  if (spec.kind === 'binary_counter') {
    const clk = findPortComponent(board, spec.clkPortKey, 'input');
    if (!clk) errors.push(`Missing clock input "${spec.clkPortKey}".`);
    const bitComps: ComponentInstance[] = [];
    for (const bk of spec.bitPortKeys) {
      const c = findPortComponent(board, bk, 'output');
      if (!c) errors.push(`Missing output bit "${bk}".`);
      else bitComps.push(c);
    }
    if (errors.length > 0 || !clk) {
      return { passed: false, summary: errors[0], rows, errors };
    }

    const session = createSimulation(board, registry);
    const readCount = () => {
      let val = 0;
      bitComps.forEach((c, i) => {
        val |= readOutputPortBit(session, c) << i;
      });
      return val;
    };
    const bitsRecord = (n: number) => {
      const rec: Record<string, Bit> = {};
      spec.bitPortKeys.forEach((bk, i) => {
        rec[bk] = ((n >> i) & 1) as Bit;
      });
      return rec;
    };

    setInteractiveInput(session, clk.id, 0);
    for (let t = 0; t < spec.settleTicks; t++) stepSimulationTick(session);

    let prev = readCount();
    const totalStates = 1 << spec.bitPortKeys.length;
    const seen = new Set<number>([prev]);

    rows.push({
      label: `Initial Settled State (${prev})`,
      inputs: { [spec.clkPortKey]: 0 },
      expected: bitsRecord(prev),
      actual: bitsRecord(prev),
      passed: true,
    });

    for (let pulse = 1; pulse <= totalStates; pulse++) {
      setInteractiveInput(session, clk.id, 1);
      for (let t = 0; t < spec.pulseHoldTicks; t++) stepSimulationTick(session);
      const curr = readCount();
      const expectedNext = (prev + 1) % totalStates;
      const ok = curr === expectedNext;
      seen.add(curr);

      rows.push({
        label: `Pulse ${pulse} (${prev} → ${expectedNext})`,
        inputs: { [spec.clkPortKey]: 1 },
        expected: bitsRecord(expectedNext),
        actual: bitsRecord(curr),
        passed: ok,
        details: ok
          ? undefined
          : `Failed on Pulse ${pulse}: Expected count ${expectedNext}, got ${curr}`,
      });

      setInteractiveInput(session, clk.id, 0);
      for (let t = 0; t < spec.pulseHoldTicks; t++) stepSimulationTick(session);
      prev = curr;
    }

    const allPassed = rows.every((r) => r.passed) && seen.size === totalStates;
    const firstFail = rows.find((r) => !r.passed);
    return {
      passed: allPassed,
      summary: allPassed
        ? `Counter verified across all ${totalStates} binary states (0–${totalStates - 1})!`
        : firstFail?.details || `Counter missed transitions (${seen.size}/${totalStates} states).`,
      rows,
      errors,
    };
  }

  if (spec.kind === 'truth_table') {
    const inputPorts = new Map<string, ComponentInstance>();
    const outputPorts = new Map<string, ComponentInstance>();

    for (const c of spec.cases) {
      for (const k of Object.keys(c.inputs)) {
        if (!inputPorts.has(k)) {
          const comp = findPortComponent(board, k, 'input');
          if (!comp) errors.push(`Missing input port "${k}".`);
          else inputPorts.set(k, comp);
        }
      }
      for (const k of Object.keys(c.expectedOutputs)) {
        if (!outputPorts.has(k)) {
          const comp = findPortComponent(board, k, 'output');
          if (!comp) errors.push(`Missing output port "${k}".`);
          else outputPorts.set(k, comp);
        }
      }
    }

    if (errors.length > 0) {
      return { passed: false, summary: errors[0], rows, errors };
    }

    const session = createSimulation(board, registry);

    for (let idx = 0; idx < spec.cases.length; idx++) {
      const testCase = spec.cases[idx];
      for (const [k, val] of Object.entries(testCase.inputs)) {
        const comp = inputPorts.get(k)!;
        setInteractiveInput(session, comp.id, val);
      }

      const settle = testCase.settleTicks ?? spec.settleTicks;
      for (let t = 0; t < settle; t++) {
        stepSimulationTick(session);
      }

      const actual: Record<string, Bit> = {};
      let rowPass = true;
      for (const [k, exp] of Object.entries(testCase.expectedOutputs)) {
        const comp = outputPorts.get(k)!;
        const val = readOutputPortBit(session, comp);
        actual[k] = val;
        if (val !== exp) rowPass = false;
      }

      rows.push({
        label: testCase.label ?? `Case ${idx + 1}`,
        inputs: { ...testCase.inputs },
        expected: { ...testCase.expectedOutputs },
        actual,
        passed: rowPass,
        details: rowPass
          ? undefined
          : formatTruthFailureDetail(
              testCase.inputs,
              testCase.expectedOutputs,
              actual,
              outputPorts,
              session,
            ),
      });
    }

    const passCount = rows.filter((r) => r.passed).length;
    const passed = passCount === rows.length;
    const firstFail = rows.find((r) => !r.passed);
    return {
      passed,
      summary: passed
        ? `All ${rows.length} truth table checks passed!`
        : firstFail?.details || `${passCount}/${rows.length} checks passed.`,
      rows,
      errors,
    };
  }

  // spec.kind === 'sequence'
  const inputPorts = new Map<string, ComponentInstance>();
  const outputPorts = new Map<string, ComponentInstance>();

  for (const step of spec.steps) {
    for (const k of Object.keys(step.inputs)) {
      if (!inputPorts.has(k)) {
        const comp = findPortComponent(board, k, 'input');
        if (!comp) errors.push(`Missing input port "${k}".`);
        else inputPorts.set(k, comp);
      }
    }
    if (step.expectedOutputs) {
      for (const k of Object.keys(step.expectedOutputs)) {
        if (!outputPorts.has(k)) {
          const comp = findPortComponent(board, k, 'output');
          if (!comp) errors.push(`Missing output port "${k}".`);
          else outputPorts.set(k, comp);
        }
      }
    }
    if (step.expectOscillation) {
      const k = step.expectOscillation.portKey;
      if (!outputPorts.has(k)) {
        const comp = findPortComponent(board, k, 'output');
        if (!comp) errors.push(`Missing output port "${k}".`);
        else outputPorts.set(k, comp);
      }
    }
  }

  if (errors.length > 0) {
    return { passed: false, summary: errors[0], rows, errors };
  }

  const session = createSimulation(board, registry);

  for (const step of spec.steps) {
    for (const [k, val] of Object.entries(step.inputs)) {
      const comp = inputPorts.get(k)!;
      setInteractiveInput(session, comp.id, val);
    }

    let transitions = 0;
    let prevOscVal: Bit | null = null;
    const oscPort = step.expectOscillation
      ? outputPorts.get(step.expectOscillation.portKey)
      : undefined;
    if (oscPort) {
      prevOscVal = readOutputPortBit(session, oscPort);
    }

    for (let t = 0; t < step.ticks; t++) {
      stepSimulationTick(session);
      if (oscPort) {
        const curr = readOutputPortBit(session, oscPort);
        if (prevOscVal !== null && curr !== prevOscVal) {
          transitions += 1;
        }
        prevOscVal = curr;
      }
    }

    const actual: Record<string, Bit> = {};
    const expected: Record<string, Bit> = {};
    let rowPass = true;
    let details = '';

    if (step.expectedOutputs) {
      for (const [k, exp] of Object.entries(step.expectedOutputs)) {
        const comp = outputPorts.get(k)!;
        const val = readOutputPortBit(session, comp);
        actual[k] = val;
        expected[k] = exp;
        if (val !== exp) rowPass = false;
      }
      if (!rowPass) {
        details = formatTruthFailureDetail(
          step.inputs,
          expected,
          actual,
          outputPorts,
          session,
        );
      }
    }

    if (step.expectOscillation && oscPort) {
      const ok = transitions >= step.expectOscillation.minTransitions;
      if (!ok) rowPass = false;
      details = `Observed ${transitions} transitions over ${step.ticks} ticks (need ≥ ${step.expectOscillation.minTransitions}).`;
      actual[step.expectOscillation.portKey] = readOutputPortBit(session, oscPort);
      expected[step.expectOscillation.portKey] = actual[step.expectOscillation.portKey];
    }

    rows.push({
      label: step.label,
      inputs: { ...step.inputs },
      expected,
      actual,
      passed: rowPass,
      details,
    });
  }

  const passCount = rows.filter((r) => r.passed).length;
  const passed = passCount === rows.length;
  const firstFail = rows.find((r) => !r.passed);
  return {
    passed,
    summary: passed
      ? `All ${rows.length} sequential test steps passed!`
      : firstFail?.details || `${passCount}/${rows.length} sequential test steps passed.`,
    rows,
    errors,
  };
}

export interface VisualVerifyHooks {
  applyLiveInputs: (updates: Array<{ componentId: string; value: Bit }>) => void;
  advanceLiveTicks: (ticks: number) => void;
  onProgress: (partialResult: VerificationResult) => void;
  shouldAbort: () => boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function verifyChallengeVisual(
  board: BoardState,
  challenge: LevelChallenge,
  registry: Record<string, CustomModuleDefinition>,
  hooks: VisualVerifyHooks,
): Promise<VerificationResult> {
  const errors: string[] = [];
  const rows: VerificationRowResult[] = [];
  const spec = challenge.verification;

  const session = createSimulation(board, registry);

  if (spec.kind === 'earth_return_lamp') {
    const sw = findPortComponent(board, spec.switchPortKey, 'input');
    const lamp = findPortComponent(board, spec.lampPortKey, 'output');
    if (!sw) errors.push(`Missing switch labeled "${spec.switchPortKey}".`);
    if (!lamp) errors.push(`Missing lightbulb labeled "${spec.lampPortKey}".`);
    if (errors.length > 0 || !sw || !lamp) {
      return { passed: false, summary: errors[0], rows, errors };
    }

    setInteractiveInput(session, sw.id, 0);
    hooks.applyLiveInputs([{ componentId: sw.id, value: 0 }]);
    for (let t = 0; t < 4; t++) stepSimulationTick(session);
    hooks.advanceLiveTicks(4);
    await sleep(340);
    if (hooks.shouldAbort()) return { passed: false, summary: 'Aborted', rows, errors };

    const lampOff = readOutputPortBit(session, lamp);
    const gndNetOff = getNetStateForPin(session.root, lamp.id, 'gnd');
    rows.push({
      label: 'Key Open (OFF) → Lamp OFF',
      inputs: { [spec.switchPortKey]: 0 },
      expected: { [spec.lampPortKey]: 0 },
      actual: { [spec.lampPortKey]: lampOff },
      passed: lampOff === 0,
      details:
        lampOff === 0
          ? gndNetOff.grounded
            ? 'Earth return wired'
            : undefined
          : `Failed on ${spec.switchPortKey}=0: Expected Lamp OFF, got Lamp ON`,
    });
    hooks.onProgress({ passed: false, summary: 'Testing Key Closed…', rows: [...rows], errors });

    setInteractiveInput(session, sw.id, 1);
    hooks.applyLiveInputs([{ componentId: sw.id, value: 1 }]);
    for (let t = 0; t < 4; t++) stepSimulationTick(session);
    hooks.advanceLiveTicks(4);
    await sleep(420);
    if (hooks.shouldAbort()) return { passed: false, summary: 'Aborted', rows, errors };

    const lampOn = readOutputPortBit(session, lamp);
    const inNetOn = getNetStateForPin(session.root, lamp.id, 'in');
    const gndNetOn = getNetStateForPin(session.root, lamp.id, 'gnd');
    const shortCircuited = inNetOn.shortCircuit || gndNetOn.shortCircuit;

    let detail = '';
    if (shortCircuited) detail = 'Short circuit detected between +V and GND!';
    else if (inNetOn.value === 1 && !gndNetOn.grounded)
      detail = 'Failed on Key=1: Lamp receives +V, but its GND pin is not connected to Earth Ground!';
    else if (inNetOn.value === 0 && gndNetOn.grounded)
      detail = 'Failed on Key=1: Lamp is grounded, but no +V reaches IN through the closed Key.';
    else if (lampOn === 1)
      detail = 'Closed conductive loop verified: +V → Key → Lamp → Earth Ground!';
    else detail = 'Failed on Key=1: Expected Lamp ON, got Lamp OFF.';

    rows.push({
      label: 'Key Closed (ON) → Lamp ON',
      inputs: { [spec.switchPortKey]: 1 },
      expected: { [spec.lampPortKey]: 1 },
      actual: { [spec.lampPortKey]: lampOn },
      passed: lampOn === 1 && !shortCircuited,
      details: detail,
    });

    const passed = rows.every((r) => r.passed);
    const firstFail = rows.find((r) => !r.passed);
    return {
      passed,
      summary: passed
        ? 'Telegraph & Earth Return verified!'
        : firstFail?.details || 'Circuit incomplete — check +V, Key, Lamp, and Earth Ground.',
      rows,
      errors,
    };
  }

  if (spec.kind === 'truth_table') {
    const inputPorts = new Map<string, ComponentInstance>();
    const outputPorts = new Map<string, ComponentInstance>();
    for (const c of spec.cases) {
      for (const k of Object.keys(c.inputs)) {
        if (!inputPorts.has(k)) {
          const comp = findPortComponent(board, k, 'input');
          if (!comp) errors.push(`Missing input port "${k}".`);
          else inputPorts.set(k, comp);
        }
      }
      for (const k of Object.keys(c.expectedOutputs)) {
        if (!outputPorts.has(k)) {
          const comp = findPortComponent(board, k, 'output');
          if (!comp) errors.push(`Missing output port "${k}".`);
          else outputPorts.set(k, comp);
        }
      }
    }
    if (errors.length > 0) return { passed: false, summary: errors[0], rows, errors };

    const delay = spec.cases.length > 6 ? 190 : 320;

    for (let idx = 0; idx < spec.cases.length; idx++) {
      if (hooks.shouldAbort()) break;
      const testCase = spec.cases[idx];
      const liveUpdates: Array<{ componentId: string; value: Bit }> = [];
      for (const [k, val] of Object.entries(testCase.inputs)) {
        const comp = inputPorts.get(k)!;
        setInteractiveInput(session, comp.id, val);
        liveUpdates.push({ componentId: comp.id, value: val });
      }
      hooks.applyLiveInputs(liveUpdates);

      const settle = testCase.settleTicks ?? spec.settleTicks;
      for (let t = 0; t < settle; t++) stepSimulationTick(session);
      hooks.advanceLiveTicks(settle);
      await sleep(delay);

      const actual: Record<string, Bit> = {};
      let rowPass = true;
      for (const [k, exp] of Object.entries(testCase.expectedOutputs)) {
        const val = readOutputPortBit(session, outputPorts.get(k)!);
        actual[k] = val;
        if (val !== exp) rowPass = false;
      }

      rows.push({
        label: testCase.label ?? `Case ${idx + 1}`,
        inputs: { ...testCase.inputs },
        expected: { ...testCase.expectedOutputs },
        actual,
        passed: rowPass,
        details: rowPass
          ? undefined
          : formatTruthFailureDetail(
              testCase.inputs,
              testCase.expectedOutputs,
              actual,
              outputPorts,
              session,
            ),
      });
      hooks.onProgress({
        passed: false,
        summary: `Testing case ${idx + 1} of ${spec.cases.length}…`,
        rows: [...rows],
        errors,
      });
    }

    const passCount = rows.filter((r) => r.passed).length;
    const passed = rows.length === spec.cases.length && passCount === rows.length;
    const firstFail = rows.find((r) => !r.passed);
    return {
      passed,
      summary: passed
        ? `All ${rows.length} truth table checks passed!`
        : firstFail?.details || `${passCount}/${spec.cases.length} checks passed.`,
      rows,
      errors,
    };
  }

  if (spec.kind === 'binary_counter') {
    const clk = findPortComponent(board, spec.clkPortKey, 'input');
    if (!clk) errors.push(`Missing clock input "${spec.clkPortKey}".`);
    const bitComps: ComponentInstance[] = [];
    for (const bk of spec.bitPortKeys) {
      const c = findPortComponent(board, bk, 'output');
      if (!c) errors.push(`Missing output bit "${bk}".`);
      else bitComps.push(c);
    }
    if (errors.length > 0 || !clk) {
      return { passed: false, summary: errors[0], rows, errors };
    }

    const readCount = () => {
      let val = 0;
      bitComps.forEach((c, i) => {
        val |= readOutputPortBit(session, c) << i;
      });
      return val;
    };
    const bitsRecord = (n: number) => {
      const rec: Record<string, Bit> = {};
      spec.bitPortKeys.forEach((bk, i) => {
        rec[bk] = ((n >> i) & 1) as Bit;
      });
      return rec;
    };

    setInteractiveInput(session, clk.id, 0);
    hooks.applyLiveInputs([{ componentId: clk.id, value: 0 }]);
    for (let t = 0; t < spec.settleTicks; t++) stepSimulationTick(session);
    hooks.advanceLiveTicks(spec.settleTicks);
    await sleep(180);

    let prev = readCount();
    const totalStates = 1 << spec.bitPortKeys.length;
    const seen = new Set<number>([prev]);
    rows.push({
      label: `Initial Settled State (${prev})`,
      inputs: { [spec.clkPortKey]: 0 },
      expected: bitsRecord(prev),
      actual: bitsRecord(prev),
      passed: true,
    });
    hooks.onProgress({
      passed: false,
      summary: `Counting 0–${totalStates - 1}…`,
      rows: [...rows],
      errors,
    });

    for (let pulse = 1; pulse <= totalStates; pulse++) {
      if (hooks.shouldAbort()) break;
      setInteractiveInput(session, clk.id, 1);
      hooks.applyLiveInputs([{ componentId: clk.id, value: 1 }]);
      for (let t = 0; t < spec.pulseHoldTicks; t++) stepSimulationTick(session);
      hooks.advanceLiveTicks(spec.pulseHoldTicks);
      await sleep(110);

      const curr = readCount();
      const expectedNext = (prev + 1) % totalStates;
      const ok = curr === expectedNext;
      seen.add(curr);
      rows.push({
        label: `Pulse ${pulse} (${prev} → ${expectedNext})`,
        inputs: { [spec.clkPortKey]: 1 },
        expected: bitsRecord(expectedNext),
        actual: bitsRecord(curr),
        passed: ok,
        details: ok
          ? undefined
          : `Failed on Pulse ${pulse}: Expected count ${expectedNext}, got ${curr}`,
      });
      hooks.onProgress({
        passed: false,
        summary: `Pulse ${pulse}/${totalStates} (Count = ${curr})…`,
        rows: [...rows],
        errors,
      });

      setInteractiveInput(session, clk.id, 0);
      hooks.applyLiveInputs([{ componentId: clk.id, value: 0 }]);
      for (let t = 0; t < spec.pulseHoldTicks; t++) stepSimulationTick(session);
      hooks.advanceLiveTicks(spec.pulseHoldTicks);
      await sleep(70);
      prev = curr;
    }

    const allPassed = rows.every((r) => r.passed) && seen.size === totalStates;
    const firstFail = rows.find((r) => !r.passed);
    return {
      passed: allPassed,
      summary: allPassed
        ? `Counter verified across all ${totalStates} binary states (0–${totalStates - 1})!`
        : firstFail?.details || `Counter missed transitions (${seen.size}/${totalStates} states).`,
      rows,
      errors,
    };
  }

  // spec.kind === 'sequence'
  const inputPorts = new Map<string, ComponentInstance>();
  const outputPorts = new Map<string, ComponentInstance>();
  for (const step of spec.steps) {
    for (const k of Object.keys(step.inputs)) {
      if (!inputPorts.has(k)) {
        const comp = findPortComponent(board, k, 'input');
        if (!comp) errors.push(`Missing input port "${k}".`);
        else inputPorts.set(k, comp);
      }
    }
    if (step.expectedOutputs) {
      for (const k of Object.keys(step.expectedOutputs)) {
        if (!outputPorts.has(k)) {
          const comp = findPortComponent(board, k, 'output');
          if (!comp) errors.push(`Missing output port "${k}".`);
          else outputPorts.set(k, comp);
        }
      }
    }
    if (step.expectOscillation) {
      const k = step.expectOscillation.portKey;
      if (!outputPorts.has(k)) {
        const comp = findPortComponent(board, k, 'output');
        if (!comp) errors.push(`Missing output port "${k}".`);
        else outputPorts.set(k, comp);
      }
    }
  }
  if (errors.length > 0) return { passed: false, summary: errors[0], rows, errors };

  for (let idx = 0; idx < spec.steps.length; idx++) {
    if (hooks.shouldAbort()) break;
    const step = spec.steps[idx];
    const liveUpdates: Array<{ componentId: string; value: Bit }> = [];
    for (const [k, val] of Object.entries(step.inputs)) {
      const comp = inputPorts.get(k)!;
      setInteractiveInput(session, comp.id, val);
      liveUpdates.push({ componentId: comp.id, value: val });
    }
    hooks.applyLiveInputs(liveUpdates);

    let transitions = 0;
    let prevOscVal: Bit | null = null;
    const oscPort = step.expectOscillation
      ? outputPorts.get(step.expectOscillation.portKey)
      : undefined;
    if (oscPort) prevOscVal = readOutputPortBit(session, oscPort);

    if (oscPort) {
      for (let t = 0; t < step.ticks; t++) {
        if (hooks.shouldAbort()) break;
        stepSimulationTick(session);
        hooks.advanceLiveTicks(1);
        const curr = readOutputPortBit(session, oscPort);
        if (prevOscVal !== null && curr !== prevOscVal) transitions += 1;
        prevOscVal = curr;
        await sleep(55);
      }
    } else {
      for (let t = 0; t < step.ticks; t++) stepSimulationTick(session);
      hooks.advanceLiveTicks(step.ticks);
      await sleep(240);
    }

    const actual: Record<string, Bit> = {};
    const expected: Record<string, Bit> = {};
    let rowPass = true;
    let details = '';

    if (step.expectedOutputs) {
      for (const [k, exp] of Object.entries(step.expectedOutputs)) {
        const val = readOutputPortBit(session, outputPorts.get(k)!);
        actual[k] = val;
        expected[k] = exp;
        if (val !== exp) rowPass = false;
      }
      if (!rowPass) {
        details = formatTruthFailureDetail(
          step.inputs,
          expected,
          actual,
          outputPorts,
          session,
        );
      }
    }

    if (step.expectOscillation && oscPort) {
      const ok = transitions >= step.expectOscillation.minTransitions;
      if (!ok) rowPass = false;
      details = `Observed ${transitions} transitions over ${step.ticks} ticks (need ≥ ${step.expectOscillation.minTransitions}).`;
      actual[step.expectOscillation.portKey] = readOutputPortBit(session, oscPort);
      expected[step.expectOscillation.portKey] = actual[step.expectOscillation.portKey];
    }

    rows.push({
      label: step.label,
      inputs: { ...step.inputs },
      expected,
      actual,
      passed: rowPass,
      details,
    });
    hooks.onProgress({
      passed: false,
      summary: `Step ${idx + 1}/${spec.steps.length}: ${step.label}`,
      rows: [...rows],
      errors,
    });
  }

  const passCount = rows.filter((r) => r.passed).length;
  const passed = rows.length === spec.steps.length && passCount === rows.length;
  const firstFail = rows.find((r) => !r.passed);
  return {
    passed,
    summary: passed
      ? `All ${rows.length} sequential test steps passed!`
      : firstFail?.details || `${passCount}/${spec.steps.length} sequential test steps passed.`,
    rows,
    errors,
  };
}
