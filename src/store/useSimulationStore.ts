import { create } from 'zustand';
import {
  Bit,
  BoardState,
  OscilloscopeChannel,
  OscilloscopeSample,
  SimSpeedMode,
} from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import {
  createSimulation,
  getPinValue,
  rebuildSimulationPreservingState,
  setInteractiveInput,
  SimulationSession,
  stepSimulationTick,
} from '../engine/simulator';
import { getComponentPins } from '../canvas/geometry';

const MAX_SCOPE_SAMPLES = 140;

const CHANNEL_COLORS = [
  '#d92b2b',
  '#1d4ed8',
  '#15803d',
  '#b45309',
  '#7c3aed',
  '#0891b2',
];

function sampleChannels(
  session: SimulationSession,
  channels: OscilloscopeChannel[],
): OscilloscopeSample {
  const values: Record<string, Bit> = {};
  for (const ch of channels) {
    values[ch.id] = getPinValue(session.root, ch.componentId, ch.pinId);
  }
  return { tick: session.tick, values };
}

interface SimulationStoreState {
  session: SimulationSession | null;
  tick: number;
  speedMode: SimSpeedMode;
  slowTicksPerSec: number;
  oscilloscopeChannels: OscilloscopeChannel[];
  oscilloscopeSamples: OscilloscopeSample[];

  syncBoard: (board: BoardState, registry: Record<string, CustomModuleDefinition>) => void;
  resetSimulation: (board: BoardState, registry: Record<string, CustomModuleDefinition>) => void;
  stepTick: () => void;
  stepMultipleTicks: (count: number) => void;
  setSpeedMode: (mode: SimSpeedMode) => void;
  setSlowTicksPerSec: (tps: number) => void;
  toggleInteractivePin: (componentId: string, value: Bit) => void;

  autoPopulateScope: (board: BoardState, registry: Record<string, CustomModuleDefinition>) => void;
  addScopeChannel: (componentId: string, pinId: string, label: string) => void;
  removeScopeChannel: (channelId: string) => void;
  clearScopeSamples: () => void;
}

export const useSimulationStore = create<SimulationStoreState>((set) => ({
  session: null,
  tick: 0,
  speedMode: 'normal',
  slowTicksPerSec: 4,
  oscilloscopeChannels: [],
  oscilloscopeSamples: [],

  syncBoard: (board, registry) =>
    set((state) => {
      const nextSession = rebuildSimulationPreservingState(state.session, board, registry);
      // Prune channels whose components were deleted
      const compIds = new Set(board.components.map((c) => c.id));
      const validChannels = state.oscilloscopeChannels.filter((ch) =>
        compIds.has(ch.componentId),
      );
      return {
        session: nextSession,
        tick: nextSession.tick,
        oscilloscopeChannels: validChannels,
      };
    }),

  resetSimulation: (board, registry) =>
    set((state) => {
      const fresh = createSimulation(board, registry);
      const initialSample = sampleChannels(fresh, state.oscilloscopeChannels);
      return {
        session: fresh,
        tick: 0,
        oscilloscopeSamples: state.oscilloscopeChannels.length > 0 ? [initialSample] : [],
      };
    }),

  stepTick: () =>
    set((state) => {
      if (!state.session) return state;
      stepSimulationTick(state.session);
      const nextSamples =
        state.oscilloscopeChannels.length > 0
          ? [
              ...state.oscilloscopeSamples.slice(-(MAX_SCOPE_SAMPLES - 1)),
              sampleChannels(state.session, state.oscilloscopeChannels),
            ]
          : state.oscilloscopeSamples;
      return {
        tick: state.session.tick,
        oscilloscopeSamples: nextSamples,
      };
    }),

  stepMultipleTicks: (count) =>
    set((state) => {
      if (!state.session || count <= 0) return state;
      let samples = state.oscilloscopeSamples;
      const hasCh = state.oscilloscopeChannels.length > 0;
      const recordEvery = count > 20 ? Math.ceil(count / 12) : 1;

      for (let i = 0; i < count; i++) {
        stepSimulationTick(state.session);
        if (hasCh && (i % recordEvery === 0 || i === count - 1)) {
          samples = [
            ...samples.slice(-(MAX_SCOPE_SAMPLES - 1)),
            sampleChannels(state.session, state.oscilloscopeChannels),
          ];
        }
      }
      return {
        tick: state.session.tick,
        oscilloscopeSamples: samples,
      };
    }),

  setSpeedMode: (speedMode) => set({ speedMode }),
  setSlowTicksPerSec: (slowTicksPerSec) =>
    set({ slowTicksPerSec: Math.max(1, Math.min(20, slowTicksPerSec)) }),

  toggleInteractivePin: (componentId, value) =>
    set((state) => {
      if (!state.session) return state;
      setInteractiveInput(state.session, componentId, value);
      return { tick: state.session.tick };
    }),

  autoPopulateScope: (board, registry) =>
    set((state) => {
      const probeKinds = new Set([
        'CLOCK',
        'INPUT_SWITCH',
        'SPST_SWITCH',
        'MODULE_INPUT',
        'LED',
        'LIGHTBULB',
        'MODULE_OUTPUT',
      ]);
      const channels: OscilloscopeChannel[] = [];
      let colorIdx = 0;

      for (const comp of board.components) {
        if (!probeKinds.has(comp.kind)) continue;
        const pins = getComponentPins(comp, registry);
        const primaryPin = pins[0];
        if (!primaryPin) continue;
        channels.push({
          id: `${comp.id}:${primaryPin.id}`,
          componentId: comp.id,
          pinId: primaryPin.id,
          label: comp.label?.trim() || comp.kind.replace('_', ' '),
          color: CHANNEL_COLORS[colorIdx++ % CHANNEL_COLORS.length],
        });
        if (channels.length >= 6) break;
      }

      const samples =
        state.session && channels.length > 0
          ? [sampleChannels(state.session, channels)]
          : [];
      return {
        oscilloscopeChannels: channels,
        oscilloscopeSamples: samples,
      };
    }),

  addScopeChannel: (componentId, pinId, label) =>
    set((state) => {
      const id = `${componentId}:${pinId}`;
      if (state.oscilloscopeChannels.some((c) => c.id === id)) return state;
      const ch: OscilloscopeChannel = {
        id,
        componentId,
        pinId,
        label,
        color:
          CHANNEL_COLORS[state.oscilloscopeChannels.length % CHANNEL_COLORS.length],
      };
      return {
        oscilloscopeChannels: [...state.oscilloscopeChannels, ch],
      };
    }),

  removeScopeChannel: (channelId) =>
    set((state) => ({
      oscilloscopeChannels: state.oscilloscopeChannels.filter((c) => c.id !== channelId),
    })),

  clearScopeSamples: () => set({ oscilloscopeSamples: [] }),
}));
