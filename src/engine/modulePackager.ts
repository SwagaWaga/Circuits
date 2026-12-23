import {
  BoardState,
  ComponentInstance,
  PinEdge,
  Wire,
} from '../types/circuit';
import {
  CustomModuleDefinition,
  ModulePinConfig,
  ModuleShape,
} from '../types/module';
import { getComponentPins, snapToGrid } from '../canvas/geometry';
import { wouldCreateModuleCycle } from './compiler';

export interface PackageCandidate {
  board: BoardState;
  pins: ModulePinConfig[];
  warnings: string[];
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Extracts either the selected sub-circuit (or entire board if selection is empty)
 * into a self-contained module board with clean MODULE_INPUT and MODULE_OUTPUT ports.
 */
export function extractPackageCandidate(
  sourceBoard: BoardState,
  selectedComponentIds: Set<string>,
  registry: Record<string, CustomModuleDefinition>,
): PackageCandidate {
  const warnings: string[] = [];
  const packageAll = selectedComponentIds.size === 0;

  const includedComps = sourceBoard.components.filter((c) =>
    packageAll ? true : selectedComponentIds.has(c.id),
  );
  const includedIds = new Set(includedComps.map((c) => c.id));

  // Deep-clone components & convert boundary switches/LEDs to MODULE_INPUT / MODULE_OUTPUT
  const clonedComps: ComponentInstance[] = [];
  const pins: ModulePinConfig[] = [];

  // Track min/max coordinates so auto-generated boundary pins sit neatly outside
  let minX = Infinity;
  let maxX = -Infinity;
  let sumY = 0;
  for (const c of includedComps) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    sumY += c.y;
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 0;
  }
  const avgY = includedComps.length > 0 ? snapToGrid(sumY / includedComps.length) : 0;

  let leftOrder = 0;
  let rightOrder = 0;

  for (const comp of includedComps) {
    if (
      comp.kind === 'MODULE_INPUT' ||
      comp.kind === 'INPUT_SWITCH' ||
      comp.kind === 'PUSH_BUTTON'
    ) {
      const converted: ComponentInstance = {
        ...comp,
        kind: 'MODULE_INPUT',
        initialValue: 0,
        locked: false,
      };
      clonedComps.push(converted);
      const label = comp.label?.trim() || `IN${leftOrder + 1}`;
      pins.push({
        id: `in_${comp.id}`,
        internalComponentId: comp.id,
        label,
        direction: 'input',
        edge: 'left',
        order: leftOrder++,
      });
    } else if (comp.kind === 'MODULE_OUTPUT' || comp.kind === 'LED') {
      const converted: ComponentInstance = {
        ...comp,
        kind: 'MODULE_OUTPUT',
        locked: false,
      };
      clonedComps.push(converted);
      const label = comp.label?.trim() || `OUT${rightOrder + 1}`;
      pins.push({
        id: `out_${comp.id}`,
        internalComponentId: comp.id,
        label,
        direction: 'output',
        edge: 'right',
        order: rightOrder++,
      });
    } else {
      clonedComps.push({ ...comp, locked: false });
    }
  }

  // Wires fully inside the packaged boundary
  const clonedWires: Wire[] = [];
  // Deduplicate boundary pins if multiple wires leave/enter the same external pin
  const incomingBridgeByTarget = new Map<string, string>();
  const outgoingBridgeBySource = new Map<string, string>();

  for (const w of sourceBoard.wires) {
    const fromIn = includedIds.has(w.from.componentId);
    const toIn = includedIds.has(w.to.componentId);

    if (fromIn && toIn) {
      clonedWires.push({
        ...w,
        from: { ...w.from },
        to: { ...w.to },
        waypoints: w.waypoints.map((p) => ({ ...p })),
      });
    } else if (!packageAll && !fromIn && toIn) {
      // External signal entering selection -> create MODULE_INPUT
      const targetComp = clonedComps.find((c) => c.id === w.to.componentId);
      const targetPins = targetComp ? getComponentPins(targetComp, registry) : [];
      const targetPinSpec = targetPins.find((p) => p.id === w.to.pinId);
      if (targetPinSpec?.direction === 'output') {
        // Flip check in case wire was drawn output->input in reverse
        continue;
      }
      const extKey = `${w.from.componentId}:${w.from.pinId}`;
      let modInputId = incomingBridgeByTarget.get(extKey);
      if (!modInputId) {
        modInputId = makeId('min');
        incomingBridgeByTarget.set(extKey, modInputId);
        const label = `IN${leftOrder + 1}`;
        clonedComps.push({
          id: modInputId,
          kind: 'MODULE_INPUT',
          x: snapToGrid(minX - 160),
          y: snapToGrid(avgY + (leftOrder - 1) * 60),
          rotation: 0,
          label,
          initialValue: 0,
        });
        pins.push({
          id: `in_${modInputId}`,
          internalComponentId: modInputId,
          label,
          direction: 'input',
          edge: 'left',
          order: leftOrder++,
        });
      }
      clonedWires.push({
        id: makeId('w'),
        from: { componentId: modInputId, pinId: 'out' },
        to: { ...w.to },
        waypoints: [],
      });
    } else if (!packageAll && fromIn && !toIn) {
      // Signal leaving selection -> create MODULE_OUTPUT
      const srcComp = clonedComps.find((c) => c.id === w.from.componentId);
      const srcPins = srcComp ? getComponentPins(srcComp, registry) : [];
      const srcPinSpec = srcPins.find((p) => p.id === w.from.pinId);
      if (srcPinSpec?.direction === 'input') {
        continue;
      }
      const intKey = `${w.from.componentId}:${w.from.pinId}`;
      let modOutputId = outgoingBridgeBySource.get(intKey);
      if (!modOutputId) {
        modOutputId = makeId('mout');
        outgoingBridgeBySource.set(intKey, modOutputId);
        const label = `OUT${rightOrder + 1}`;
        clonedComps.push({
          id: modOutputId,
          kind: 'MODULE_OUTPUT',
          x: snapToGrid(maxX + 160),
          y: snapToGrid(avgY + (rightOrder - 1) * 60),
          rotation: 0,
          label,
        });
        pins.push({
          id: `out_${modOutputId}`,
          internalComponentId: modOutputId,
          label,
          direction: 'output',
          edge: 'right',
          order: rightOrder++,
        });
        clonedWires.push({
          id: makeId('w'),
          from: { ...w.from },
          to: { componentId: modOutputId, pinId: 'in' },
          waypoints: [],
        });
      }
    }
  }

  // Also check reversed wires in case user wired output<-input when drawing from input to output
  // Note: wire endpoints may have input in `from` and output in `to`. Handle external wires robustly:
  for (const w of sourceBoard.wires) {
    const fromIn = includedIds.has(w.from.componentId);
    const toIn = includedIds.has(w.to.componentId);
    if (packageAll || fromIn === toIn) continue;

    if (!fromIn && toIn) {
      const targetComp = clonedComps.find((c) => c.id === w.to.componentId);
      const targetPins = targetComp ? getComponentPins(targetComp, registry) : [];
      const targetPinSpec = targetPins.find((p) => p.id === w.to.pinId);
      if (targetPinSpec?.direction === 'output') {
        const intKey = `${w.to.componentId}:${w.to.pinId}`;
        if (!outgoingBridgeBySource.has(intKey)) {
          const modOutputId = makeId('mout');
          outgoingBridgeBySource.set(intKey, modOutputId);
          const label = `OUT${rightOrder + 1}`;
          clonedComps.push({
            id: modOutputId,
            kind: 'MODULE_OUTPUT',
            x: snapToGrid(maxX + 160),
            y: snapToGrid(avgY + (rightOrder - 1) * 60),
            rotation: 0,
            label,
          });
          pins.push({
            id: `out_${modOutputId}`,
            internalComponentId: modOutputId,
            label,
            direction: 'output',
            edge: 'right',
            order: rightOrder++,
          });
          clonedWires.push({
            id: makeId('w'),
            from: { ...w.to },
            to: { componentId: modOutputId, pinId: 'in' },
            waypoints: [],
          });
        }
      }
    } else if (fromIn && !toIn) {
      const srcComp = clonedComps.find((c) => c.id === w.from.componentId);
      const srcPins = srcComp ? getComponentPins(srcComp, registry) : [];
      const srcPinSpec = srcPins.find((p) => p.id === w.from.pinId);
      if (srcPinSpec?.direction === 'input') {
        const extKey = `${w.to.componentId}:${w.to.pinId}`;
        if (!incomingBridgeByTarget.has(extKey)) {
          const modInputId = makeId('min');
          incomingBridgeByTarget.set(extKey, modInputId);
          const label = `IN${leftOrder + 1}`;
          clonedComps.push({
            id: modInputId,
            kind: 'MODULE_INPUT',
            x: snapToGrid(minX - 160),
            y: snapToGrid(avgY + (leftOrder - 1) * 60),
            rotation: 0,
            label,
            initialValue: 0,
          });
          pins.push({
            id: `in_${modInputId}`,
            internalComponentId: modInputId,
            label,
            direction: 'input',
            edge: 'left',
            order: leftOrder++,
          });
          clonedWires.push({
            id: makeId('w'),
            from: { componentId: modInputId, pinId: 'out' },
            to: { ...w.from },
            waypoints: [],
          });
        }
      }
    }
  }

  // Center coordinates cleanly around (0, 0) for crisp Peek Inside framing
  if (clonedComps.length > 0) {
    let bx1 = Infinity;
    let bx2 = -Infinity;
    let by1 = Infinity;
    let by2 = -Infinity;
    for (const c of clonedComps) {
      bx1 = Math.min(bx1, c.x);
      bx2 = Math.max(bx2, c.x);
      by1 = Math.min(by1, c.y);
      by2 = Math.max(by2, c.y);
    }
    const cx = snapToGrid((bx1 + bx2) / 2);
    const cy = snapToGrid((by1 + by2) / 2);
    for (const c of clonedComps) {
      c.x -= cx;
      c.y -= cy;
    }
    for (const w of clonedWires) {
      w.waypoints = w.waypoints.map((p) => ({ x: p.x - cx, y: p.y - cy }));
    }
  }

  const inputCount = pins.filter((p) => p.direction === 'input').length;
  const outputCount = pins.filter((p) => p.direction === 'output').length;

  if (clonedComps.length === 0) {
    warnings.push('Place at least one component on the board before packaging.');
  }
  if (inputCount === 0 && outputCount === 0) {
    warnings.push(
      'No Input or Output pins detected. Add Toggle Switches / Module In and LEDs / Module Out so your chip has external pins.',
    );
  }

  return {
    board: {
      id: makeId('modboard'),
      name: 'Module Schematic',
      components: clonedComps,
      wires: clonedWires,
    },
    pins,
    warnings,
  };
}

export interface CreateModuleParams {
  id?: string;
  name: string;
  shortLabel: string;
  description?: string;
  shape: ModuleShape;
  fillColor: string;
  accentColor: string;
  pins: ModulePinConfig[];
  board: BoardState;
  category?: string;
}

export function buildModuleDefinition(
  params: CreateModuleParams,
  registry: Record<string, CustomModuleDefinition>,
): { module?: CustomModuleDefinition; error?: string } {
  const id = params.id ?? makeId('mod');
  if (wouldCreateModuleCycle(id, params.board, registry)) {
    return { error: 'Cannot package a module that recursively contains itself.' };
  }

  // Normalize per-edge ordering
  const edgeCounters: Record<PinEdge, number> = {
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  };
  const sortedPins = [...params.pins].sort((a, b) => a.order - b.order);
  const normalizedPins: ModulePinConfig[] = sortedPins.map((p) => ({
    ...p,
    label: p.label.trim() || p.id,
    order: edgeCounters[p.edge]++,
  }));

  // Sync internal component labels with edited pin labels
  const pinLabelByInternalId = new Map(
    normalizedPins.map((p) => [p.internalComponentId, p.label]),
  );
  const syncedBoard: BoardState = {
    ...params.board,
    name: params.name.trim() || 'Custom Module',
    components: params.board.components.map((c) => {
      const lbl = pinLabelByInternalId.get(c.id);
      return lbl !== undefined ? { ...c, label: lbl } : { ...c };
    }),
  };

  const now = Date.now();
  const prev = registry[id];

  return {
    module: {
      id,
      name: params.name.trim() || 'Untitled Module',
      shortLabel: params.shortLabel.trim() || 'MOD',
      description: params.description?.trim(),
      shape: params.shape,
      fillColor: params.fillColor,
      accentColor: params.accentColor,
      pins: normalizedPins,
      board: syncedBoard,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      category: params.category ?? 'Custom',
    },
  };
}
