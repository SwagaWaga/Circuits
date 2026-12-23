import React from 'react';
import { SimSpeedMode } from '../types/circuit';
import { useCircuitStore } from '../store/useCircuitStore';
import { useModuleStore } from '../store/useModuleStore';
import { useSimulationStore } from '../store/useSimulationStore';
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';

export const FloatingSimDock: React.FC = () => {
  const board = useCircuitStore((s) => s.board);
  const modules = useModuleStore((s) => s.modules);
  const tick = useSimulationStore((s) => s.tick);
  const speedMode = useSimulationStore((s) => s.speedMode);

  const cycleSpeed = () => {
    const order: SimSpeedMode[] = ['slow', 'normal', 'fast'];
    const currIdx = order.indexOf(speedMode === 'paused' ? 'normal' : speedMode);
    const nextMode = order[(currIdx + 1) % order.length];
    useSimulationStore.getState().setSpeedMode(nextMode);
  };

  const speedLabel =
    speedMode === 'slow'
      ? '0.2×'
      : speedMode === 'fast'
        ? '10×'
        : '1×';

  const showTick = speedMode === 'paused' || speedMode === 'slow';

  return (
    <div
      className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1 rounded-full border shadow-md whitespace-nowrap z-10 select-none"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <button
        type="button"
        title="Play / Pause Simulation (P)"
        onClick={() =>
          useSimulationStore
            .getState()
            .setSpeedMode(speedMode === 'paused' ? 'normal' : 'paused')
        }
        className="w-7 h-7 rounded-full flex items-center justify-center text-white transition-opacity hover:opacity-90"
        style={{
          backgroundColor:
            speedMode === 'paused' ? 'var(--accent-emerald)' : 'var(--accent-crimson)',
        }}
      >
        {speedMode === 'paused' ? (
          <Play className="w-3.5 h-3.5 ml-0.5" />
        ) : (
          <Pause className="w-3.5 h-3.5" />
        )}
      </button>

      <button
        type="button"
        title="Single-Tick Step (.)"
        onClick={() => {
          useSimulationStore.getState().setSpeedMode('paused');
          useSimulationStore.getState().stepTick();
        }}
        className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5"
        style={{ color: 'var(--text-primary)' }}
      >
        <StepForward className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title={`Speed: ${speedMode === 'paused' ? 'Normal' : speedMode} (click to cycle Slow → 1× → Fast)`}
        onClick={cycleSpeed}
        className="px-2.5 h-7 rounded-full font-mono-label text-[11px] font-bold hover:opacity-85 transition-colors"
        style={{
          backgroundColor:
            speedMode === 'slow' || speedMode === 'fast'
              ? 'var(--accent-crimson-soft)'
              : 'var(--bg-panel)',
          color:
            speedMode === 'slow' || speedMode === 'fast'
              ? 'var(--accent-crimson)'
              : 'var(--text-primary)',
        }}
      >
        {speedLabel}
      </button>

      {showTick && (
        <div
          className="flex items-center gap-1 pl-1.5 pr-1 border-l"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span
            className="font-mono-label text-[10px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            T:{tick}
          </span>
          <button
            type="button"
            title="Reset Simulation Ticks"
            onClick={() => useSimulationStore.getState().resetSimulation(board, modules)}
            className="p-1 rounded-full hover:bg-black/5"
            style={{ color: 'var(--text-muted)' }}
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
