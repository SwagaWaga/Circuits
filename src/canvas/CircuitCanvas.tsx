import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BoardState,
  ComponentInstance,
  PinEndpointKey,
  Point,
  PrimitiveKind,
} from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import { findRuntimeByPath } from '../engine/compiler';
import { getPinValue } from '../engine/simulator';
import { useCircuitStore } from '../store/useCircuitStore';
import { useModuleStore } from '../store/useModuleStore';
import { useSimulationStore } from '../store/useSimulationStore';
import {
  getComponentBounds,
  getComponentObstacleBox,
  getComponentPins,
  getWorldPinPosition,
  hasComponentOverlap,
  RectBox,
  snapPointToGrid,
  snapToGrid,
} from './geometry';
import {
  checkPinConnectionCompatibility,
  closestPointOnPolyline,
  computeOrthogonalPath,
  deduplicateCollinear,
  distanceToPolyline,
  findMovableSegmentIndex,
} from './wireRouter';
import { renderCircuitCanvas } from './renderer';
import { playRelayClick } from '../utils/sound';
import { AlertTriangle, Hand, Maximize2, MousePointer2, ZoomIn, ZoomOut } from 'lucide-react';

export interface ContextMenuTarget {
  screenX: number;
  screenY: number;
  worldPos: Point;
  componentId?: string;
  wireId?: string;
  pin?: PinEndpointKey;
  wireSplitPoint?: Point;
}

interface CircuitCanvasProps {
  onOpenContextMenu: (target: ContextMenuTarget) => void;
  onPeekModule?: (comp: ComponentInstance) => void;
}

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({
  onOpenContextMenu,
  onPeekModule,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const mode = useCircuitStore((s) => s.mode);
  const board = useCircuitStore((s) => s.board);
  const theme = useCircuitStore((s) => s.theme);
  const animationsEnabled = useCircuitStore((s) => s.animationsEnabled);
  const showHiddenRails = useCircuitStore((s) => s.showHiddenRails);
  const selectedComponentIds = useCircuitStore((s) => s.selectedComponentIds);
  const selectedWireId = useCircuitStore((s) => s.selectedWireId);
  const inspectionStack = useCircuitStore((s) => s.inspectionStack);
  const viewport = useCircuitStore((s) => s.viewport);

  const modules = useModuleStore((s) => s.modules);
  const session = useSimulationStore((s) => s.session);
  const speedMode = useSimulationStore((s) => s.speedMode);

  const isPeeking = inspectionStack.length > 0;
  const activeFrame = isPeeking
    ? inspectionStack[inspectionStack.length - 1]
    : null;
  const activeRuntime = session
    ? activeFrame
      ? findRuntimeByPath(session.root, activeFrame.instancePath)
      : session.root
    : null;
  const activeBoard: BoardState =
    activeRuntime?.board ?? activeFrame?.definition.board ?? board;

  const [toolMode, setToolMode] = useState<'select' | 'pan'>('select');
  const [spacePressed, setSpacePressed] = useState(false);
  const [containerWidth, setContainerWidth] = useState(1000);
  const [hoveredPin, setHoveredPin] = useState<PinEndpointKey | null>(null);
  const [hoveredComponentId, setHoveredComponentId] = useState<string | null>(null);
  const [hoveredWireSnap, setHoveredWireSnap] = useState<{
    wireId: string;
    point: Point;
  } | null>(null);
  const [hoveredSegmentOrientation, setHoveredSegmentOrientation] = useState<
    'horizontal' | 'vertical' | null
  >(null);
  const [wireDraft, setWireDraft] = useState<{
    from: PinEndpointKey;
    waypoints: Point[];
    cursorWorld: Point;
  } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{ start: Point; end: Point } | null>(
    null,
  );
  const [warningToast, setWarningToast] = useState<string | null>(null);
  const [collisionWarning, setCollisionWarning] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const showWarning = useCallback((msg: string) => {
    setWarningToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setWarningToast(null), 2600);
  }, []);

  const dragRef = useRef<
    | { kind: 'none' }
    | { kind: 'pan'; startScreen: Point; startPanX: number; startPanY: number }
    | {
        kind: 'move_comps';
        startWorld: Point;
        initialPositions: Array<{ id: string; x: number; y: number }>;
        lastValidPositions: Array<{ id: string; x: number; y: number }>;
        moved: boolean;
        toggleCandidate?: ComponentInstance;
      }
    | {
        kind: 'push_button';
        componentId: string;
        moved: boolean;
        startWorld: Point;
        initialPos: Point;
      }
    | { kind: 'marquee'; startWorld: Point }
    | { kind: 'waypoint'; wireId: string; index: number; recorded: boolean }
    | {
        kind: 'wire_segment';
        wireId: string;
        pts: Point[];
        segIndex: number;
        orientation: 'horizontal' | 'vertical';
        recorded: boolean;
      }
  >({ kind: 'none' });

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - viewport.panX) / viewport.zoom,
        y: (sy - viewport.panY) / viewport.zoom,
      };
    },
    [viewport],
  );

  // Compute polyline points for every wire on activeBoard (shared by hit-testing & segment drag)
  const getWirePolyline = useCallback(
    (
      wireId: string,
      targetBoard: BoardState,
      registry: Record<string, CustomModuleDefinition>,
    ): Point[] | null => {
      const compMap = new Map(targetBoard.components.map((c) => [c.id, c]));
      const wire = targetBoard.wires.find((w) => w.id === wireId);
      if (!wire) return null;
      const c1 = compMap.get(wire.from.componentId);
      const c2 = compMap.get(wire.to.componentId);
      if (!c1 || !c2) return null;
      const p1 = getWorldPinPosition(c1, wire.from.pinId, registry);
      const p2 = getWorldPinPosition(c2, wire.to.pinId, registry);
      if (!p1 || !p2) return null;

      const obstacles: RectBox[] = [];
      for (const c of targetBoard.components) {
        if (c.kind === 'JUNCTION' || c.id === c1.id || c.id === c2.id) continue;
        obstacles.push(getComponentObstacleBox(c, registry, 6));
      }
      return computeOrthogonalPath(p1, p2, wire.waypoints, obstacles, {
        fromIsJunction: c1.kind === 'JUNCTION',
        toIsJunction: c2.kind === 'JUNCTION',
      });
    },
    [],
  );

  const hitTestPin = useCallback(
    (
      world: Point,
      targetBoard: BoardState,
      registry: Record<string, CustomModuleDefinition>,
      magnetic = false,
    ): PinEndpointKey | null => {
      const radius = (magnetic ? 18 : 11) / Math.max(0.6, viewport.zoom);
      let best: { key: PinEndpointKey; dist: number } | null = null;
      for (let i = targetBoard.components.length - 1; i >= 0; i--) {
        const comp = targetBoard.components[i];
        const pins = getComponentPins(comp, registry);
        for (const p of pins) {
          const wp = getWorldPinPosition(comp, p.id, registry);
          if (!wp) continue;
          const dist = Math.hypot(world.x - wp.x, world.y - wp.y);
          if (dist <= radius && (!best || dist < best.dist)) {
            best = { key: { componentId: comp.id, pinId: p.id }, dist };
          }
        }
      }
      return best?.key ?? null;
    },
    [viewport.zoom],
  );

  const hitTestComponent = useCallback(
    (
      world: Point,
      targetBoard: BoardState,
      registry: Record<string, CustomModuleDefinition>,
    ): ComponentInstance | null => {
      for (let i = targetBoard.components.length - 1; i >= 0; i--) {
        const comp = targetBoard.components[i];
        if (comp.kind === 'JUNCTION') {
          if (Math.hypot(world.x - comp.x, world.y - comp.y) <= 9) return comp;
          continue;
        }
        const { halfW, halfH } = getComponentBounds(comp, registry);
        if (
          world.x >= comp.x - halfW - 6 &&
          world.x <= comp.x + halfW + 6 &&
          world.y >= comp.y - halfH - 6 &&
          world.y <= comp.y + halfH + 6
        ) {
          return comp;
        }
      }
      return null;
    },
    [],
  );

  const hitTestWire = useCallback(
    (
      world: Point,
      targetBoard: BoardState,
      registry: Record<string, CustomModuleDefinition>,
    ): { wireId: string; pts: Point[] } | null => {
      const tol = 8 / Math.max(0.5, viewport.zoom);
      for (let i = targetBoard.wires.length - 1; i >= 0; i--) {
        const w = targetBoard.wires[i];
        const pts = getWirePolyline(w.id, targetBoard, registry);
        if (!pts) continue;
        if (distanceToPolyline(world, pts) <= tol) return { wireId: w.id, pts };
      }
      return null;
    },
    [viewport.zoom, getWirePolyline],
  );

  const hitTestWaypoint = useCallback(
    (world: Point, targetBoard: BoardState): { wireId: string; index: number } | null => {
      if (!selectedWireId) return null;
      const wire = targetBoard.wires.find((w) => w.id === selectedWireId);
      if (!wire) return null;
      const tol = 9 / Math.max(0.5, viewport.zoom);
      for (let i = 0; i < wire.waypoints.length; i++) {
        const wp = wire.waypoints[i];
        if (Math.hypot(world.x - wp.x, world.y - wp.y) <= tol) {
          return { wireId: wire.id, index: i };
        }
      }
      return null;
    },
    [selectedWireId, viewport.zoom],
  );

  const checkCompatibility = useCallback(
    (
      fromKey: PinEndpointKey,
      toKey: PinEndpointKey,
    ): { ok: boolean; reason?: string } | null => {
      const fromComp = activeBoard.components.find((c) => c.id === fromKey.componentId);
      const toComp = activeBoard.components.find((c) => c.id === toKey.componentId);
      if (!fromComp || !toComp) return null;
      const fromPin = getComponentPins(fromComp, modules).find(
        (p) => p.id === fromKey.pinId,
      );
      const toPin = getComponentPins(toComp, modules).find(
        (p) => p.id === toKey.pinId,
      );
      if (!fromPin || !toPin) return null;
      return checkPinConnectionCompatibility(fromComp, fromPin, toComp, toPin, modules);
    },
    [activeBoard, modules],
  );

  // Measure container & auto-fit cleanly when board.id changes
  const fittedBoardIdRef = useRef<string | null>(null);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(container);
    const rect = container.getBoundingClientRect();
    setContainerWidth(rect.width);
    if (fittedBoardIdRef.current !== board.id && rect.width > 50 && rect.height > 50) {
      fittedBoardIdRef.current = board.id;
      requestAnimationFrame(() => {
        const latest = container.getBoundingClientRect();
        useCircuitStore.getState().resetViewport(latest.width, latest.height);
      });
    }
    return () => ro.disconnect();
  }, [board.id]);

  // Keyboard panning & escape cancel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') setSpacePressed(true);
      else if (e.key === 'Escape') {
        setWireDraft(null);
        setHoveredWireSnap(null);
        useCircuitStore.getState().clearSelection();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const hoveredPinCompatibility =
    wireDraft && hoveredPin ? checkCompatibility(wireDraft.from, hoveredPin) : null;

  // 60 FPS Render Loop
  useEffect(() => {
    let rafId = 0;
    const renderFrame = (timeMs: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = window.devicePixelRatio || 1;
        const rect = container.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width));
        const h = Math.max(1, Math.floor(rect.height));
        if (
          canvas.width !== Math.floor(w * dpr) ||
          canvas.height !== Math.floor(h * dpr)
        ) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderCircuitCanvas(ctx, w, h, {
            board: activeBoard,
            runtime: activeRuntime,
            registry: modules,
            viewport,
            theme,
            showHiddenRails,
            selectedComponentIds: new Set(selectedComponentIds),
            selectedWireId,
            hoveredPin,
            hoveredPinCompatibility,
            hoveredComponentId,
            hoveredWireSnap,
            wireDraft,
            marqueeBox,
            collisionWarning,
            animTimeMs: timeMs,
            isSimRunning: speedMode !== 'paused' && animationsEnabled,
          });
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };
    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeBoard,
    activeRuntime,
    modules,
    viewport,
    theme,
    showHiddenRails,
    selectedComponentIds,
    selectedWireId,
    hoveredPin,
    hoveredPinCompatibility,
    hoveredComponentId,
    hoveredWireSnap,
    wireDraft,
    marqueeBox,
    collisionWarning,
    speedMode,
    animationsEnabled,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);

    if (e.button === 1 || (e.button === 0 && (spacePressed || toolMode === 'pan'))) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: 'pan',
        startScreen: { x: e.clientX, y: e.clientY },
        startPanX: viewport.panX,
        startPanY: viewport.panY,
      };
      return;
    }

    if (e.button === 2) {
      if (wireDraft) {
        setWireDraft(null);
        setHoveredWireSnap(null);
        return;
      }
      const pinHit = hitTestPin(world, activeBoard, modules, false);
      const compHit = hitTestComponent(world, activeBoard, modules);
      const wireHit =
        !compHit && !pinHit ? hitTestWire(world, activeBoard, modules) : null;
      if (compHit && !selectedComponentIds.includes(compHit.id)) {
        useCircuitStore.getState().setSelectedComponents([compHit.id]);
      } else if (wireHit) {
        useCircuitStore.getState().selectWire(wireHit.wireId);
      }
      onOpenContextMenu({
        screenX: e.clientX,
        screenY: e.clientY,
        worldPos: snapPointToGrid(world),
        componentId: compHit?.id,
        wireId: wireHit?.wireId,
        pin: pinHit ?? undefined,
        wireSplitPoint: wireHit
          ? closestPointOnPolyline(world, wireHit.pts)
          : undefined,
      });
      return;
    }

    if (e.button !== 0) return;

    if (isPeeking) {
      const compHit = hitTestComponent(world, activeBoard, modules);
      if (compHit) {
        useCircuitStore.getState().setSelectedComponents([compHit.id]);
      } else {
        dragRef.current = {
          kind: 'pan',
          startScreen: { x: e.clientX, y: e.clientY },
          startPanX: viewport.panX,
          startPanY: viewport.panY,
        };
      }
      return;
    }

    // 1. Pin hit (with magnetic snap radius when wiring!)
    const pinHit = hitTestPin(world, activeBoard, modules, Boolean(wireDraft));
    if (pinHit) {
      if (!wireDraft) {
        setWireDraft({
          from: pinHit,
          waypoints: [],
          cursorWorld: snapPointToGrid(world),
        });
      } else if (
        wireDraft.from.componentId === pinHit.componentId &&
        wireDraft.from.pinId === pinHit.pinId
      ) {
        setWireDraft(null);
      } else {
        const compat = checkCompatibility(wireDraft.from, pinHit);
        if (compat && !compat.ok) {
          showWarning(compat.reason ?? 'Invalid pin connection.');
          return;
        }
        useCircuitStore
          .getState()
          .addWire(wireDraft.from, pinHit, wireDraft.waypoints);
        setWireDraft(null);
        setHoveredWireSnap(null);
      }
      return;
    }

    // 2. While wiring: check if user clicked an existing wire to create a T-junction!
    if (wireDraft) {
      const wireHit = hitTestWire(world, activeBoard, modules);
      if (wireHit) {
        const splitPt = closestPointOnPolyline(world, wireHit.pts);
        useCircuitStore
          .getState()
          .splitWireWithJunction(
            wireHit.wireId,
            splitPt,
            wireDraft.from,
            wireDraft.waypoints,
          );
        setWireDraft(null);
        setHoveredWireSnap(null);
        return;
      }
      const snapped = snapPointToGrid(world);
      setWireDraft((prev) =>
        prev
          ? { ...prev, waypoints: [...prev.waypoints, snapped], cursorWorld: snapped }
          : null,
      );
      return;
    }

    // 3. Selected wire waypoint handle
    const wpHit = hitTestWaypoint(world, activeBoard);
    if (wpHit) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: 'waypoint',
        wireId: wpHit.wireId,
        index: wpHit.index,
        recorded: false,
      };
      return;
    }

    // 4. Component hit
    const compHit = hitTestComponent(world, activeBoard, modules);
    if (compHit) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const store = useCircuitStore.getState();

      if (compHit.kind === 'PUSH_BUTTON') {
        useSimulationStore.getState().toggleInteractivePin(compHit.id, 1);
        store.setComponentInitialValue(compHit.id, 1);
        dragRef.current = {
          kind: 'push_button',
          componentId: compHit.id,
          moved: false,
          startWorld: world,
          initialPos: { x: compHit.x, y: compHit.y },
        };
        return;
      }

      let nextSelection = selectedComponentIds;
      if (e.shiftKey) {
        nextSelection = selectedComponentIds.includes(compHit.id)
          ? selectedComponentIds.filter((id) => id !== compHit.id)
          : [...selectedComponentIds, compHit.id];
        store.setSelectedComponents(nextSelection);
      } else if (!selectedComponentIds.includes(compHit.id)) {
        nextSelection = [compHit.id];
        store.setSelectedComponents(nextSelection);
      }

      const movingComps = activeBoard.components.filter(
        (c) => nextSelection.includes(c.id) && !c.locked,
      );
      const toggleKinds = new Set(['INPUT_SWITCH', 'SPST_SWITCH', 'MODULE_INPUT']);

      dragRef.current = {
        kind: 'move_comps',
        startWorld: world,
        initialPositions: movingComps.map((c) => ({ id: c.id, x: c.x, y: c.y })),
        lastValidPositions: movingComps.map((c) => ({ id: c.id, x: c.x, y: c.y })),
        moved: false,
        toggleCandidate: toggleKinds.has(compHit.kind) ? compHit : undefined,
      };
      return;
    }

    // 5. Wire hit (select + allow dragging movable middle orthogonal segment!)
    const wireHit = hitTestWire(world, activeBoard, modules);
    if (wireHit) {
      useCircuitStore.getState().selectWire(wireHit.wireId);
      const seg = findMovableSegmentIndex(
        world,
        wireHit.pts,
        8 / Math.max(0.5, viewport.zoom),
      );
      if (seg) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          kind: 'wire_segment',
          wireId: wireHit.wireId,
          pts: wireHit.pts.map((p) => ({ ...p })),
          segIndex: seg.index,
          orientation: seg.orientation,
          recorded: false,
        };
      }
      return;
    }

    // 6. Empty canvas -> marquee multi-select
    if (!e.shiftKey) {
      useCircuitStore.getState().clearSelection();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { kind: 'marquee', startWorld: world };
    setMarqueeBox({ start: world, end: world });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    const drag = dragRef.current;

    if (drag.kind === 'pan') {
      const dx = e.clientX - drag.startScreen.x;
      const dy = e.clientY - drag.startScreen.y;
      useCircuitStore.getState().setViewport({
        ...viewport,
        panX: drag.startPanX + dx,
        panY: drag.startPanY + dy,
      });
      return;
    }

    if (drag.kind === 'move_comps') {
      const dist = Math.hypot(world.x - drag.startWorld.x, world.y - drag.startWorld.y);
      if (dist >= 5 && drag.initialPositions.length > 0) {
        const dx = world.x - drag.startWorld.x;
        const dy = world.y - drag.startWorld.y;

        const candidateMoves = drag.initialPositions.map((p) => ({
          id: p.id,
          x: snapToGrid(p.x + dx),
          y: snapToGrid(p.y + dy),
        }));

        const ignoreIds = new Set(drag.initialPositions.map((p) => p.id));
        let overlaps = false;
        for (const m of candidateMoves) {
          const comp = activeBoard.components.find((c) => c.id === m.id);
          if (
            comp &&
            hasComponentOverlap(
              { x: m.x, y: m.y },
              comp,
              activeBoard.components,
              modules,
              ignoreIds,
            )
          ) {
            overlaps = true;
            break;
          }
        }

        if (overlaps) {
          setCollisionWarning(true);
        } else {
          setCollisionWarning(false);
          if (!drag.moved) {
            useCircuitStore.getState().snapshotForHistory();
            drag.moved = true;
          }
          drag.lastValidPositions = candidateMoves;
          useCircuitStore.getState().moveComponents(candidateMoves, false);
        }
      }
      return;
    }

    if (drag.kind === 'push_button') {
      const comp = activeBoard.components.find((c) => c.id === drag.componentId);
      const dist = Math.hypot(world.x - drag.startWorld.x, world.y - drag.startWorld.y);
      if (dist >= 6 && comp && !comp.locked) {
        const nx = snapToGrid(drag.initialPos.x + (world.x - drag.startWorld.x));
        const ny = snapToGrid(drag.initialPos.y + (world.y - drag.startWorld.y));
        if (
          !hasComponentOverlap(
            { x: nx, y: ny },
            comp,
            activeBoard.components,
            modules,
            new Set([comp.id]),
          )
        ) {
          if (!drag.moved) {
            useCircuitStore.getState().snapshotForHistory();
            drag.moved = true;
          }
          useCircuitStore
            .getState()
            .moveComponents([{ id: drag.componentId, x: nx, y: ny }], false);
        }
      }
      return;
    }

    if (drag.kind === 'waypoint') {
      const wire = activeBoard.wires.find((w) => w.id === drag.wireId);
      if (wire) {
        if (!drag.recorded) {
          useCircuitStore.getState().snapshotForHistory();
          drag.recorded = true;
        }
        const nextPts = wire.waypoints.map((p, idx) =>
          idx === drag.index ? snapPointToGrid(world) : p,
        );
        useCircuitStore.getState().updateWireWaypoints(drag.wireId, nextPts, false);
      }
      return;
    }

    if (drag.kind === 'wire_segment') {
      if (!drag.recorded) {
        useCircuitStore.getState().snapshotForHistory();
        drag.recorded = true;
      }
      const nextPts = drag.pts.map((p) => ({ ...p }));
      const snapped = snapPointToGrid(world);
      if (drag.orientation === 'horizontal') {
        nextPts[drag.segIndex].y = snapped.y;
        nextPts[drag.segIndex + 1].y = snapped.y;
      } else {
        nextPts[drag.segIndex].x = snapped.x;
        nextPts[drag.segIndex + 1].x = snapped.x;
      }
      const cleaned = deduplicateCollinear(nextPts);
      const interior = cleaned.slice(1, -1);
      useCircuitStore.getState().updateWireWaypoints(drag.wireId, interior, false);
      return;
    }

    if (drag.kind === 'marquee') {
      setMarqueeBox({ start: drag.startWorld, end: world });
      return;
    }

    // Hover states
    const pinHit = hitTestPin(world, activeBoard, modules, Boolean(wireDraft));
    setHoveredPin(pinHit);
    if (!pinHit) {
      const compHit = hitTestComponent(world, activeBoard, modules);
      setHoveredComponentId(compHit?.id ?? null);
      if (!compHit) {
        const wireHit = hitTestWire(world, activeBoard, modules);
        if (wireHit && wireDraft) {
          setHoveredWireSnap({
            wireId: wireHit.wireId,
            point: closestPointOnPolyline(world, wireHit.pts),
          });
          setHoveredSegmentOrientation(null);
        } else if (wireHit) {
          setHoveredWireSnap(null);
          const seg = findMovableSegmentIndex(
            world,
            wireHit.pts,
            8 / Math.max(0.5, viewport.zoom),
          );
          setHoveredSegmentOrientation(seg?.orientation ?? null);
        } else {
          setHoveredWireSnap(null);
          setHoveredSegmentOrientation(null);
        }
      } else {
        setHoveredWireSnap(null);
        setHoveredSegmentOrientation(null);
      }
    } else {
      setHoveredComponentId(null);
      setHoveredWireSnap(null);
      setHoveredSegmentOrientation(null);
    }

    if (wireDraft) {
      setWireDraft((prev) =>
        prev ? { ...prev, cursorWorld: snapPointToGrid(world) } : null,
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = { kind: 'none' };
    setCollisionWarning(false);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag.kind === 'move_comps' && !drag.moved && drag.toggleCandidate) {
      const c = drag.toggleCandidate;
      const simStore = useSimulationStore.getState();
      const rt = simStore.session?.root;
      const currentVal = rt
        ? c.kind === 'SPST_SWITCH'
          ? (rt.primitiveStates.get(c.id)?.interactiveValue ?? c.initialValue ?? 0)
          : getPinValue(rt, c.id, 'out')
        : (c.initialValue ?? 0);
      const nextVal = currentVal === 1 ? 0 : 1;
      simStore.toggleInteractivePin(c.id, nextVal);
      useCircuitStore.getState().setComponentInitialValue(c.id, nextVal);
      playRelayClick(useCircuitStore.getState().soundEnabled);
    }

    if (drag.kind === 'push_button') {
      useSimulationStore.getState().toggleInteractivePin(drag.componentId, 0);
      useCircuitStore.getState().setComponentInitialValue(drag.componentId, 0);
    }

    if (drag.kind === 'marquee' && marqueeBox) {
      const x1 = Math.min(marqueeBox.start.x, marqueeBox.end.x);
      const x2 = Math.max(marqueeBox.start.x, marqueeBox.end.x);
      const y1 = Math.min(marqueeBox.start.y, marqueeBox.end.y);
      const y2 = Math.max(marqueeBox.start.y, marqueeBox.end.y);
      if (x2 - x1 > 6 || y2 - y1 > 6) {
        const inside = activeBoard.components
          .filter((c) => c.x >= x1 && c.x <= x2 && c.y >= y1 && c.y <= y2)
          .map((c) => c.id);
        useCircuitStore.getState().setSelectedComponents(inside);
      }
      setMarqueeBox(null);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    const compHit = hitTestComponent(world, activeBoard, modules);
    if (compHit && compHit.kind === 'CUSTOM_MODULE' && compHit.moduleId) {
      const def = modules[compHit.moduleId];
      if (!def) return;
      if (onPeekModule) {
        onPeekModule(compHit);
      } else {
        const parentPath =
          inspectionStack.length > 0
            ? inspectionStack[inspectionStack.length - 1].instancePath
            : ['root'];
        useCircuitStore.getState().pushInspection({
          instancePath: [...parentPath, compHit.id],
          moduleId: def.id,
          title: compHit.label || def.name,
          definition: def,
        });
      }
      return;
    }

    // Double-click a wire to add an explicit bend waypoint or split T-junction
    if (!isPeeking) {
      const wireHit = hitTestWire(world, activeBoard, modules);
      if (wireHit) {
        const wire = activeBoard.wires.find((w) => w.id === wireHit.wireId);
        if (wire) {
          useCircuitStore.getState().selectWire(wire.id);
          useCircuitStore
            .getState()
            .updateWireWaypoints(
              wire.id,
              [...wire.waypoints, snapPointToGrid(world)],
              true,
            );
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextZoom = Math.max(0.25, Math.min(2.5, viewport.zoom * factor));
    const scaleRatio = nextZoom / viewport.zoom;
    useCircuitStore.getState().setViewport({
      zoom: nextZoom,
      panX: sx - (sx - viewport.panX) * scaleRatio,
      panY: sy - (sy - viewport.panY) * scaleRatio,
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isPeeking) return;
    const payload = e.dataTransfer.getData('application/x-code-component');
    if (!payload) return;
    try {
      const parsed = JSON.parse(payload) as {
        kind: PrimitiveKind;
        moduleId?: string;
        label?: string;
      };
      const world = snapPointToGrid(screenToWorld(e.clientX, e.clientY));
      useCircuitStore.getState().addComponent({
        kind: parsed.kind,
        moduleId: parsed.moduleId,
        label: parsed.label,
        x: world.x,
        y: world.y,
        rotation: 0,
        initialValue: parsed.kind === 'VCC' ? 1 : 0,
        clockHalfPeriod: parsed.kind === 'CLOCK' ? 8 : undefined,
      });
    } catch {
      // ignore invalid drag data
    }
  };

  const cursorClass =
    spacePressed || toolMode === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : hoveredPin || wireDraft
        ? 'cursor-crosshair'
        : hoveredSegmentOrientation === 'horizontal'
          ? 'cursor-ns-resize'
          : hoveredSegmentOrientation === 'vertical'
            ? 'cursor-ew-resize'
            : 'cursor-default';

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <canvas
        ref={canvasRef}
        className={`block w-full h-full ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Warning Toast (e.g. Output-Output short / Invalid pin link) */}
      {warningToast && (
        <div
          className={`absolute ${mode === 'campaign' ? 'top-13' : 'top-3'} left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg border text-xs font-semibold shadow-md flex items-center gap-2 z-30`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent-crimson)',
            color: 'var(--accent-crimson)',
          }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{warningToast}</span>
        </div>
      )}

      {/* Live Peek Inside Status Pill */}
      {isPeeking && !warningToast && (
        <div
          className={`absolute ${mode === 'campaign' ? 'top-13' : 'top-3'} left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full border text-xs font-medium shadow-sm flex items-center gap-2 pointer-events-none z-10`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent-crimson)',
            color: 'var(--text-primary)',
          }}
        >
          <span
            className="w-2 h-2 rounded-full animate-pulse"
            style={{ backgroundColor: 'var(--accent-crimson)' }}
          />
          <span>
            Live <strong>Peek Inside</strong> Debugger — signals inside this isolated module
            instance update in real time
          </span>
        </div>
      )}

      {/* Active Wire Routing Hint */}
      {wireDraft && !warningToast && (
        <div
          className={`absolute ${mode === 'campaign' ? 'top-13' : 'top-3'} left-1/2 -translate-x-1/2 px-3 py-1 rounded-full border text-xs shadow-sm pointer-events-none whitespace-nowrap z-10`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent-cobalt)',
            color: 'var(--text-primary)',
          }}
        >
          Click grid for bend • Click wire for T-junction • Click target pin to connect • Esc to cancel
        </div>
      )}

      {/* Non-overlapping Bottom-Left Viewport Controls */}
      <div
        className="absolute bottom-3 left-3 flex items-center gap-1 p-1 rounded-lg border shadow-sm whitespace-nowrap shrink-0 z-10"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          title="Select & Wire Tool"
          onClick={() => setToolMode('select')}
          className="p-1.5 rounded transition-colors"
          style={{
            backgroundColor: toolMode === 'select' ? 'var(--bg-hover)' : 'transparent',
            color:
              toolMode === 'select' ? 'var(--accent-crimson)' : 'var(--text-secondary)',
          }}
        >
          <MousePointer2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Pan Tool (or hold Space + Drag)"
          onClick={() => setToolMode('pan')}
          className="p-1.5 rounded transition-colors"
          style={{
            backgroundColor: toolMode === 'pan' ? 'var(--bg-hover)' : 'transparent',
            color:
              toolMode === 'pan' ? 'var(--accent-crimson)' : 'var(--text-secondary)',
          }}
        >
          <Hand className="w-4 h-4" />
        </button>
        <div
          className="w-px h-4 mx-0.5"
          style={{ backgroundColor: 'var(--border-subtle)' }}
        />
        <button
          type="button"
          title="Zoom Out"
          onClick={() =>
            useCircuitStore.getState().setViewport({
              ...viewport,
              zoom: Math.max(0.25, viewport.zoom * 0.85),
            })
          }
          className="p-1.5 rounded hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span
          className="font-mono-label text-[11px] px-1 min-w-[42px] text-center"
          style={{ color: 'var(--text-secondary)' }}
        >
          {Math.round(viewport.zoom * 100)}%
        </span>
        <button
          type="button"
          title="Zoom In"
          onClick={() =>
            useCircuitStore.getState().setViewport({
              ...viewport,
              zoom: Math.min(2.5, viewport.zoom * 1.15),
            })
          }
          className="p-1.5 rounded hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Fit Circuit to View"
          onClick={() => {
            const rect = containerRef.current?.getBoundingClientRect();
            useCircuitStore
              .getState()
              .resetViewport(rect?.width ?? 900, rect?.height ?? 560);
          }}
          className="p-1.5 rounded hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom-Right Shortcut Strip (only shown on wide canvases so it never collides with SimDock!) */}
      {containerWidth >= 1020 && (
        <div
          className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md border text-[11px] font-mono-label pointer-events-none flex items-center gap-2.5 whitespace-nowrap z-10"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <span>R: Rotate</span>
          <span>Del: Delete</span>
          <span>Space+Drag: Pan</span>
        </div>
      )}
    </div>
  );
};
