import { create } from 'zustand';
import {
  Bit,
  BoardState,
  ComponentInstance,
  Point,
  Rotation,
  ThemeMode,
  Wire,
} from '../types/circuit';
import { CustomModuleDefinition, InspectionFrame } from '../types/module';
import { ViewportTransform } from '../canvas/renderer';
import { findNearestFreeSpot, snapPointToGrid, snapToGrid } from '../canvas/geometry';
import { useModuleStore } from './useModuleStore';

const LEGACY_SANDBOX_KEY = 'code_game_sandbox_board_v1';
const SANDBOX_PROJECTS_KEY = 'code_game_sandbox_projects_v1';
const ACTIVE_SANDBOX_ID_KEY = 'code_game_active_sandbox_id_v1';
const THEME_STORAGE_KEY = 'code_game_theme_v1';
const SOUND_STORAGE_KEY = 'code_game_sound_v1';
const ANIM_STORAGE_KEY = 'code_game_anim_v1';

export type GameMode = 'campaign' | 'sandbox';
export type AppScreen = 'menu' | 'level_select' | 'workspace';

function cloneBoard(board: BoardState): BoardState {
  return {
    ...board,
    components: board.components.map((c) => ({ ...c })),
    wires: board.wires.map((w) => ({
      ...w,
      from: { ...w.from },
      to: { ...w.to },
      waypoints: w.waypoints.map((p) => ({ ...p })),
    })),
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createSandboxProjectBoard(name = 'Sandbox Workbench', id?: string): BoardState {
  return {
    id: id ?? makeId('sbx'),
    name,
    components: [],
    wires: [],
  };
}

function loadSandboxProjects(): {
  projects: Record<string, BoardState>;
  activeId: string;
} {
  try {
    const raw = localStorage.getItem(SANDBOX_PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, BoardState>;
      const ids = Object.keys(parsed ?? {});
      if (ids.length > 0) {
        const storedActive = localStorage.getItem(ACTIVE_SANDBOX_ID_KEY);
        const activeId = storedActive && parsed[storedActive] ? storedActive : ids[0];
        return { projects: parsed, activeId };
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_SANDBOX_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as BoardState;
      if (legacy && Array.isArray(legacy.components) && Array.isArray(legacy.wires)) {
        const id = legacy.id || 'sandbox_main';
        const migrated = { ...legacy, id, name: legacy.name || 'Sandbox Workbench' };
        return { projects: { [id]: migrated }, activeId: id };
      }
    }
  } catch {
    // ignore storage errors
  }
  const def = createSandboxProjectBoard('Sandbox Workbench', 'sandbox_main');
  return { projects: { [def.id]: def }, activeId: def.id };
}

function persistSandboxProjects(projects: Record<string, BoardState>, activeId: string) {
  try {
    localStorage.setItem(SANDBOX_PROJECTS_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_SANDBOX_ID_KEY, activeId);
  } catch {
    // ignore
  }
}

function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'pcb' || raw === 'petzold') return raw;
  } catch {
    // ignore
  }
  return 'petzold';
}

function loadBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return fallback;
}

interface ClipboardData {
  components: ComponentInstance[];
  wires: Wire[];
}

interface CircuitStoreState {
  screen: AppScreen;
  mode: GameMode;
  theme: ThemeMode;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  showHiddenRails: boolean;
  sandboxProjects: Record<string, BoardState>;
  activeSandboxProjectId: string;
  board: BoardState;
  historyPast: BoardState[];
  historyFuture: BoardState[];
  selectedComponentIds: string[];
  selectedWireId: string | null;
  clipboard: ClipboardData | null;
  inspectionStack: InspectionFrame[];
  viewport: ViewportTransform;

  setScreen: (screen: AppScreen) => void;
  setMode: (mode: GameMode) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  toggleAnimations: () => void;
  toggleHiddenRails: () => void;

  // Multi-project Sandbox controls
  createSandboxProject: (name?: string) => void;
  selectSandboxProject: (projectId: string) => void;
  renameSandboxProject: (projectId: string, name: string) => void;
  duplicateSandboxProject: (projectId: string) => void;
  deleteSandboxProject: (projectId: string) => void;

  loadBoard: (board: BoardState, resetHistory?: boolean) => void;
  commitBoardMutation: (mutator: (draft: BoardState) => void, recordHistory?: boolean) => void;

  addComponent: (comp: Omit<ComponentInstance, 'id'>) => string;
  moveComponents: (moves: Array<{ id: string; x: number; y: number }>, recordHistory?: boolean) => void;
  snapshotForHistory: () => void;
  rotateComponents: (ids: string[]) => void;
  renameComponent: (id: string, label: string) => void;
  setClockHalfPeriod: (id: string, halfPeriod: number) => void;
  setComponentInitialValue: (id: string, val: Bit) => void;

  addWire: (
    from: { componentId: string; pinId: string },
    to: { componentId: string; pinId: string },
    waypoints?: Point[],
  ) => void;
  splitWireWithJunction: (
    wireId: string,
    junctionPoint: Point,
    branchFrom?: { componentId: string; pinId: string },
    branchWaypoints?: Point[],
  ) => string | null;
  updateWireWaypoints: (wireId: string, waypoints: Point[], recordHistory?: boolean) => void;
  deleteSelection: () => void;

  setSelectedComponents: (ids: string[]) => void;
  selectWire: (wireId: string | null) => void;
  clearSelection: () => void;

  copySelection: () => void;
  pasteClipboard: (offsetX?: number, offsetY?: number) => void;
  undo: () => void;
  redo: () => void;

  pushInspection: (frame: InspectionFrame) => void;
  popInspectionTo: (index: number) => void;
  clearInspection: () => void;

  setViewport: (vp: ViewportTransform) => void;
  resetViewport: (canvasW?: number, canvasH?: number) => void;

  exportActiveBoardJson: () => string;
  importBoardJson: (jsonText: string) => { ok: boolean; error?: string };

  replaceComponentsWithModule: (
    componentIds: string[],
    moduleDef: CustomModuleDefinition,
  ) => void;
}

export const useCircuitStore = create<CircuitStoreState>((set, get) => {
  const initialTheme = loadTheme();
  const { projects: initialProjects, activeId: initialActiveId } = loadSandboxProjects();

  return {
    screen: 'menu',
    mode: 'campaign',
    theme: initialTheme,
    soundEnabled: loadBoolPref(SOUND_STORAGE_KEY, true),
    animationsEnabled: loadBoolPref(ANIM_STORAGE_KEY, true),
    showHiddenRails: false,
    sandboxProjects: initialProjects,
    activeSandboxProjectId: initialActiveId,
    board: cloneBoard(initialProjects[initialActiveId]),
    historyPast: [],
    historyFuture: [],
    selectedComponentIds: [],
    selectedWireId: null,
    clipboard: null,
    inspectionStack: [],
    viewport: { panX: 460, panY: 280, zoom: 1 },

    setScreen: (screen) => set({ screen }),

    setMode: (mode) =>
      set((state) => {
        if (state.mode === mode) return state;
        if (mode === 'sandbox') {
          const activeProj =
            state.sandboxProjects[state.activeSandboxProjectId] ??
            Object.values(state.sandboxProjects)[0];
          return {
            mode,
            board: cloneBoard(activeProj),
            historyPast: [],
            historyFuture: [],
            selectedComponentIds: [],
            selectedWireId: null,
            inspectionStack: [],
          };
        }
        // Save current sandbox board into sandboxProjects before switching to campaign
        const savedProj = cloneBoard(state.board);
        const nextProjects = {
          ...state.sandboxProjects,
          [state.activeSandboxProjectId]: savedProj,
        };
        persistSandboxProjects(nextProjects, state.activeSandboxProjectId);
        return {
          mode,
          sandboxProjects: nextProjects,
          selectedComponentIds: [],
          selectedWireId: null,
          inspectionStack: [],
        };
      }),

    setTheme: (theme) => {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // ignore
      }
      set({ theme });
    },

    toggleTheme: () => {
      const next: ThemeMode = get().theme === 'petzold' ? 'pcb' : 'petzold';
      get().setTheme(next);
    },

    toggleSound: () =>
      set((state) => {
        const next = !state.soundEnabled;
        try {
          localStorage.setItem(SOUND_STORAGE_KEY, String(next));
        } catch {
          // ignore
        }
        return { soundEnabled: next };
      }),

    toggleAnimations: () =>
      set((state) => {
        const next = !state.animationsEnabled;
        try {
          localStorage.setItem(ANIM_STORAGE_KEY, String(next));
        } catch {
          // ignore
        }
        return { animationsEnabled: next };
      }),

    toggleHiddenRails: () =>
      set((state) => ({ showHiddenRails: !state.showHiddenRails })),

    createSandboxProject: (name) =>
      set((state) => {
        const count = Object.keys(state.sandboxProjects).length + 1;
        const proj = createSandboxProjectBoard(name?.trim() || `Sandbox Project ${count}`);
        const nextProjects = { ...state.sandboxProjects, [proj.id]: proj };
        persistSandboxProjects(nextProjects, proj.id);
        return {
          sandboxProjects: nextProjects,
          activeSandboxProjectId: proj.id,
          board: state.mode === 'sandbox' ? cloneBoard(proj) : state.board,
          historyPast: [],
          historyFuture: [],
          selectedComponentIds: [],
          selectedWireId: null,
          inspectionStack: [],
        };
      }),

    selectSandboxProject: (projectId) =>
      set((state) => {
        const target = state.sandboxProjects[projectId];
        if (!target) return state;
        persistSandboxProjects(state.sandboxProjects, projectId);
        return {
          activeSandboxProjectId: projectId,
          board: state.mode === 'sandbox' ? cloneBoard(target) : state.board,
          historyPast: [],
          historyFuture: [],
          selectedComponentIds: [],
          selectedWireId: null,
          inspectionStack: [],
        };
      }),

    renameSandboxProject: (projectId, name) =>
      set((state) => {
        const target = state.sandboxProjects[projectId];
        if (!target || !name.trim()) return state;
        const updated = { ...target, name: name.trim() };
        const nextProjects = { ...state.sandboxProjects, [projectId]: updated };
        persistSandboxProjects(nextProjects, state.activeSandboxProjectId);
        return {
          sandboxProjects: nextProjects,
          board:
            state.mode === 'sandbox' && state.activeSandboxProjectId === projectId
              ? { ...state.board, name: updated.name }
              : state.board,
        };
      }),

    duplicateSandboxProject: (projectId) =>
      set((state) => {
        const source =
          projectId === state.activeSandboxProjectId && state.mode === 'sandbox'
            ? state.board
            : state.sandboxProjects[projectId];
        if (!source) return state;
        const copyId = makeId('sbx');
        const copyBoard: BoardState = {
          ...cloneBoard(source),
          id: copyId,
          name: `${source.name} (Copy)`,
        };
        const nextProjects = { ...state.sandboxProjects, [copyId]: copyBoard };
        persistSandboxProjects(nextProjects, copyId);
        return {
          sandboxProjects: nextProjects,
          activeSandboxProjectId: copyId,
          board: state.mode === 'sandbox' ? cloneBoard(copyBoard) : state.board,
          historyPast: [],
          historyFuture: [],
          selectedComponentIds: [],
          selectedWireId: null,
          inspectionStack: [],
        };
      }),

    deleteSandboxProject: (projectId) =>
      set((state) => {
        const ids = Object.keys(state.sandboxProjects);
        if (ids.length <= 1) return state;
        const nextProjects = { ...state.sandboxProjects };
        delete nextProjects[projectId];
        const nextActiveId =
          state.activeSandboxProjectId === projectId
            ? Object.keys(nextProjects)[0]
            : state.activeSandboxProjectId;
        persistSandboxProjects(nextProjects, nextActiveId);
        return {
          sandboxProjects: nextProjects,
          activeSandboxProjectId: nextActiveId,
          board:
            state.mode === 'sandbox'
              ? cloneBoard(nextProjects[nextActiveId])
              : state.board,
          historyPast: [],
          historyFuture: [],
          selectedComponentIds: [],
          selectedWireId: null,
          inspectionStack: [],
        };
      }),

    loadBoard: (board, resetHistory = true) =>
      set((state) => {
        const copy = cloneBoard(board);
        const updates: Partial<CircuitStoreState> = {
          board: copy,
          selectedComponentIds: [],
          selectedWireId: null,
          inspectionStack: [],
        };
        if (resetHistory) {
          updates.historyPast = [];
          updates.historyFuture = [];
        }
        if (state.mode === 'sandbox') {
          const activeId = state.activeSandboxProjectId;
          const fixedCopy = { ...copy, id: activeId };
          const nextProjects = { ...state.sandboxProjects, [activeId]: fixedCopy };
          persistSandboxProjects(nextProjects, activeId);
          updates.board = fixedCopy;
          updates.sandboxProjects = nextProjects;
        }
        return updates;
      }),

    commitBoardMutation: (mutator, recordHistory = true) =>
      set((state) => {
        const prev = state.board;
        const next = cloneBoard(prev);
        mutator(next);
        const past = recordHistory
          ? [...state.historyPast.slice(-49), prev]
          : state.historyPast;
        const future = recordHistory ? [] : state.historyFuture;
        if (state.mode === 'sandbox') {
          const nextProjects = {
            ...state.sandboxProjects,
            [state.activeSandboxProjectId]: next,
          };
          persistSandboxProjects(nextProjects, state.activeSandboxProjectId);
          return {
            board: next,
            sandboxProjects: nextProjects,
            historyPast: past,
            historyFuture: future,
          };
        }
        return {
          board: next,
          historyPast: past,
          historyFuture: future,
        };
      }),

    snapshotForHistory: () =>
      set((state) => ({
        historyPast: [...state.historyPast.slice(-49), cloneBoard(state.board)],
        historyFuture: [],
      })),

    addComponent: (comp) => {
      const id = makeId('c');
      const registry = useModuleStore.getState().modules;
      const existing = get().board.components;
      const spot = findNearestFreeSpot(
        { x: comp.x, y: comp.y },
        { kind: comp.kind, rotation: comp.rotation, moduleId: comp.moduleId },
        existing,
        registry,
      );
      get().commitBoardMutation((draft) => {
        draft.components.push({
          ...comp,
          id,
          x: spot.x,
          y: spot.y,
        });
      });
      set({ selectedComponentIds: [id], selectedWireId: null });
      return id;
    },

    moveComponents: (moves, recordHistory = false) =>
      get().commitBoardMutation((draft) => {
        const byId = new Map(moves.map((m) => [m.id, m]));
        for (const comp of draft.components) {
          if (comp.locked) continue;
          const m = byId.get(comp.id);
          if (m) {
            comp.x = snapToGrid(m.x);
            comp.y = snapToGrid(m.y);
          }
        }
      }, recordHistory),

    rotateComponents: (ids) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const registry = useModuleStore.getState().modules;
      get().commitBoardMutation((draft) => {
        for (const comp of draft.components) {
          if (idSet.has(comp.id) && !comp.locked) {
            const nextRot = (((comp.rotation + 90) % 360) as Rotation);
            const free = findNearestFreeSpot(
              { x: comp.x, y: comp.y },
              { kind: comp.kind, rotation: nextRot, moduleId: comp.moduleId },
              draft.components,
              registry,
              new Set([comp.id]),
            );
            comp.rotation = nextRot;
            comp.x = free.x;
            comp.y = free.y;
          }
        }
      });
    },

    renameComponent: (id, label) =>
      get().commitBoardMutation((draft) => {
        const comp = draft.components.find((c) => c.id === id);
        if (comp && !comp.locked) comp.label = label;
      }),

    setClockHalfPeriod: (id, halfPeriod) =>
      get().commitBoardMutation((draft) => {
        const comp = draft.components.find((c) => c.id === id);
        if (comp) comp.clockHalfPeriod = Math.max(1, Math.min(120, Math.round(halfPeriod)));
      }),

    setComponentInitialValue: (id, val) =>
      get().commitBoardMutation((draft) => {
        const comp = draft.components.find((c) => c.id === id);
        if (comp) comp.initialValue = val;
      }, false),

    addWire: (from, to, waypoints = []) => {
      if (from.componentId === to.componentId && from.pinId === to.pinId) return;
      const exists = get().board.wires.some(
        (w) =>
          (w.from.componentId === from.componentId &&
            w.from.pinId === from.pinId &&
            w.to.componentId === to.componentId &&
            w.to.pinId === to.pinId) ||
          (w.from.componentId === to.componentId &&
            w.from.pinId === to.pinId &&
            w.to.componentId === from.componentId &&
            w.to.pinId === from.pinId),
      );
      if (exists) return;

      get().commitBoardMutation((draft) => {
        draft.wires.push({
          id: makeId('w'),
          from: { ...from },
          to: { ...to },
          waypoints: waypoints.map((p) => snapPointToGrid(p)),
        });
      });
    },

    splitWireWithJunction: (wireId, junctionPoint, branchFrom, branchWaypoints = []) => {
      const targetWire = get().board.wires.find((w) => w.id === wireId);
      if (!targetWire) return null;
      const jId = makeId('jnc');
      const snapped = snapPointToGrid(junctionPoint);

      get().commitBoardMutation((draft) => {
        const idx = draft.wires.findIndex((w) => w.id === wireId);
        if (idx === -1) return;
        const orig = draft.wires[idx];
        draft.components.push({
          id: jId,
          kind: 'JUNCTION',
          x: snapped.x,
          y: snapped.y,
          rotation: 0,
        });
        draft.wires.splice(
          idx,
          1,
          {
            id: makeId('w'),
            from: { ...orig.from },
            to: { componentId: jId, pinId: 'j' },
            waypoints: [],
          },
          {
            id: makeId('w'),
            from: { componentId: jId, pinId: 'j' },
            to: { ...orig.to },
            waypoints: [],
          },
        );
        if (branchFrom && branchFrom.componentId !== jId) {
          draft.wires.push({
            id: makeId('w'),
            from: { ...branchFrom },
            to: { componentId: jId, pinId: 'j' },
            waypoints: branchWaypoints.map((p) => snapPointToGrid(p)),
          });
        }
      });

      return jId;
    },

    updateWireWaypoints: (wireId, waypoints, recordHistory = true) =>
      get().commitBoardMutation((draft) => {
        const w = draft.wires.find((item) => item.id === wireId);
        if (w) {
          w.waypoints = waypoints.map((p) => snapPointToGrid(p));
        }
      }, recordHistory),

    deleteSelection: () => {
      const { selectedComponentIds, selectedWireId, board } = get();
      if (selectedComponentIds.length === 0 && !selectedWireId) return;
      const removableIds = new Set(
        board.components
          .filter((c) => selectedComponentIds.includes(c.id) && !c.locked)
          .map((c) => c.id),
      );
      if (removableIds.size === 0 && !selectedWireId) return;

      get().commitBoardMutation((draft) => {
        draft.components = draft.components.filter((c) => !removableIds.has(c.id));
        draft.wires = draft.wires.filter(
          (w) =>
            w.id !== selectedWireId &&
            !removableIds.has(w.from.componentId) &&
            !removableIds.has(w.to.componentId),
        );
        // Clean up orphan JUNCTION nodes left with <= 1 wire
        let pruned = true;
        while (pruned) {
          pruned = false;
          for (let i = draft.components.length - 1; i >= 0; i--) {
            const c = draft.components[i];
            if (c.kind !== 'JUNCTION') continue;
            const attached = draft.wires.filter(
              (w) => w.from.componentId === c.id || w.to.componentId === c.id,
            );
            if (attached.length <= 1) {
              draft.components.splice(i, 1);
              draft.wires = draft.wires.filter(
                (w) => w.from.componentId !== c.id && w.to.componentId !== c.id,
              );
              pruned = true;
            } else if (attached.length === 2) {
              // Heal 2-wire inline junction back into 1 wire
              const [wA, wB] = attached;
              const endA = wA.from.componentId === c.id ? wA.to : wA.from;
              const endB = wB.from.componentId === c.id ? wB.to : wB.from;
              draft.components.splice(i, 1);
              draft.wires = draft.wires.filter((w) => w.id !== wA.id && w.id !== wB.id);
              draft.wires.push({
                id: makeId('w'),
                from: endA,
                to: endB,
                waypoints: [],
              });
              pruned = true;
            }
          }
        }
      });
      set({ selectedComponentIds: [], selectedWireId: null });
    },

    setSelectedComponents: (ids) =>
      set({ selectedComponentIds: ids, selectedWireId: null }),

    selectWire: (wireId) =>
      set({ selectedWireId: wireId, selectedComponentIds: [] }),

    clearSelection: () =>
      set({ selectedComponentIds: [], selectedWireId: null }),

    copySelection: () => {
      const { selectedComponentIds, board } = get();
      if (selectedComponentIds.length === 0) return;
      const selSet = new Set(selectedComponentIds);
      const comps = board.components
        .filter((c) => selSet.has(c.id))
        .map((c) => ({ ...c, locked: false }));
      const wires = board.wires
        .filter((w) => selSet.has(w.from.componentId) && selSet.has(w.to.componentId))
        .map((w) => ({
          ...w,
          from: { ...w.from },
          to: { ...w.to },
          waypoints: w.waypoints.map((p) => ({ ...p })),
        }));
      set({ clipboard: { components: comps, wires } });
    },

    pasteClipboard: (offsetX = 40, offsetY = 40) => {
      const { clipboard } = get();
      if (!clipboard || clipboard.components.length === 0) return;
      const registry = useModuleStore.getState().modules;

      const idMap = new Map<string, string>();
      const newIds: string[] = [];

      get().commitBoardMutation((draft) => {
        for (const c of clipboard.components) {
          const nid = makeId('c');
          idMap.set(c.id, nid);
          newIds.push(nid);
          const spot = findNearestFreeSpot(
            { x: c.x + offsetX, y: c.y + offsetY },
            { kind: c.kind, rotation: c.rotation, moduleId: c.moduleId },
            draft.components,
            registry,
          );
          draft.components.push({
            ...c,
            id: nid,
            x: spot.x,
            y: spot.y,
            locked: false,
            portKey: undefined,
          });
        }
        for (const w of clipboard.wires) {
          const fromId = idMap.get(w.from.componentId);
          const toId = idMap.get(w.to.componentId);
          if (fromId && toId) {
            draft.wires.push({
              id: makeId('w'),
              from: { componentId: fromId, pinId: w.from.pinId },
              to: { componentId: toId, pinId: w.to.pinId },
              waypoints: w.waypoints.map((p) => ({
                x: snapToGrid(p.x + offsetX),
                y: snapToGrid(p.y + offsetY),
              })),
            });
          }
        }
      });

      set({ selectedComponentIds: newIds, selectedWireId: null });
    },

    undo: () =>
      set((state) => {
        if (state.historyPast.length === 0) return state;
        const previous = state.historyPast[state.historyPast.length - 1];
        const nextPast = state.historyPast.slice(0, -1);
        const nextFuture = [cloneBoard(state.board), ...state.historyFuture.slice(0, 49)];
        if (state.mode === 'sandbox') {
          const nextProjects = {
            ...state.sandboxProjects,
            [state.activeSandboxProjectId]: previous,
          };
          persistSandboxProjects(nextProjects, state.activeSandboxProjectId);
          return {
            board: previous,
            sandboxProjects: nextProjects,
            historyPast: nextPast,
            historyFuture: nextFuture,
            selectedComponentIds: [],
            selectedWireId: null,
          };
        }
        return {
          board: previous,
          historyPast: nextPast,
          historyFuture: nextFuture,
          selectedComponentIds: [],
          selectedWireId: null,
        };
      }),

    redo: () =>
      set((state) => {
        if (state.historyFuture.length === 0) return state;
        const nextBoard = state.historyFuture[0];
        const nextFuture = state.historyFuture.slice(1);
        const nextPast = [...state.historyPast.slice(-49), cloneBoard(state.board)];
        if (state.mode === 'sandbox') {
          const nextProjects = {
            ...state.sandboxProjects,
            [state.activeSandboxProjectId]: nextBoard,
          };
          persistSandboxProjects(nextProjects, state.activeSandboxProjectId);
          return {
            board: nextBoard,
            sandboxProjects: nextProjects,
            historyPast: nextPast,
            historyFuture: nextFuture,
            selectedComponentIds: [],
            selectedWireId: null,
          };
        }
        return {
          board: nextBoard,
          historyPast: nextPast,
          historyFuture: nextFuture,
          selectedComponentIds: [],
          selectedWireId: null,
        };
      }),

    pushInspection: (frame) =>
      set(() => ({
        inspectionStack: [...get().inspectionStack, frame],
        selectedComponentIds: [],
        selectedWireId: null,
        viewport: { panX: 440, panY: 260, zoom: 1 },
      })),

    popInspectionTo: (index) =>
      set(() => ({
        inspectionStack:
          index < 0 ? [] : get().inspectionStack.slice(0, index + 1),
        selectedComponentIds: [],
        selectedWireId: null,
        viewport: { panX: 440, panY: 260, zoom: 1 },
      })),

    clearInspection: () =>
      set({
        inspectionStack: [],
        selectedComponentIds: [],
        selectedWireId: null,
        viewport: { panX: 440, panY: 260, zoom: 1 },
      }),

    setViewport: (vp) =>
      set({
        viewport: {
          panX: vp.panX,
          panY: vp.panY,
          zoom: Math.max(0.25, Math.min(2.5, vp.zoom)),
        },
      }),

    resetViewport: (canvasW = 920, canvasH = 560) => {
      const activeBoard =
        get().inspectionStack.length > 0
          ? get().inspectionStack[get().inspectionStack.length - 1].definition.board
          : get().board;
      if (activeBoard.components.length === 0) {
        set({ viewport: { panX: canvasW / 2, panY: canvasH / 2, zoom: 1 } });
        return;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of activeBoard.components) {
        minX = Math.min(minX, c.x - 80);
        maxX = Math.max(maxX, c.x + 80);
        minY = Math.min(minY, c.y - 80);
        maxY = Math.max(maxY, c.y + 80);
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const bw = Math.max(200, maxX - minX);
      const bh = Math.max(200, maxY - minY);
      const zoom = Math.max(
        0.4,
        Math.min(1.15, Math.min((canvasW - 100) / bw, (canvasH - 120) / bh)),
      );
      set({
        viewport: {
          panX: canvasW / 2 - cx * zoom,
          panY: canvasH / 2 - cy * zoom,
          zoom,
        },
      });
    },

    exportActiveBoardJson: () => {
      return JSON.stringify({ version: 1, board: get().board }, null, 2);
    },

    importBoardJson: (jsonText) => {
      try {
        const parsed = JSON.parse(jsonText);
        const candidate: BoardState | undefined = parsed?.board ?? parsed;
        if (
          !candidate ||
          !Array.isArray(candidate.components) ||
          !Array.isArray(candidate.wires)
        ) {
          return { ok: false, error: 'Invalid board JSON schema.' };
        }
        get().loadBoard(candidate, true);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to parse JSON.',
        };
      }
    },

    replaceComponentsWithModule: (componentIds, moduleDef) => {
      if (componentIds.length === 0) return;
      const idSet = new Set(componentIds);
      const comps = get().board.components.filter((c) => idSet.has(c.id));
      if (comps.length === 0) return;
      const avgX = snapToGrid(comps.reduce((acc, c) => acc + c.x, 0) / comps.length);
      const avgY = snapToGrid(comps.reduce((acc, c) => acc + c.y, 0) / comps.length);

      const newId = makeId('c');
      get().commitBoardMutation((draft) => {
        draft.components = draft.components.filter((c) => !idSet.has(c.id) || c.locked);
        draft.wires = draft.wires.filter(
          (w) => !idSet.has(w.from.componentId) && !idSet.has(w.to.componentId),
        );
        draft.components.push({
          id: newId,
          kind: 'CUSTOM_MODULE',
          moduleId: moduleDef.id,
          x: avgX,
          y: avgY,
          rotation: 0,
          label: moduleDef.name,
        });
      });
      set({ selectedComponentIds: [newId], selectedWireId: null });
    },
  };
});
