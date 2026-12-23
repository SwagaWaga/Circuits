import React, { useEffect, useRef } from 'react';
import { useCircuitStore } from '../store/useCircuitStore';
import { useModuleStore } from '../store/useModuleStore';
import { useSimulationStore } from '../store/useSimulationStore';
import { Activity, RefreshCw, Trash2, X } from 'lucide-react';

interface OscilloscopePanelProps {
  onClose: () => void;
}

export const OscilloscopePanel: React.FC<OscilloscopePanelProps> = ({ onClose }) => {
  const board = useCircuitStore((s) => s.board);
  const theme = useCircuitStore((s) => s.theme);
  const modules = useModuleStore((s) => s.modules);
  const channels = useSimulationStore((s) => s.oscilloscopeChannels);
  const samples = useSimulationStore((s) => s.oscilloscopeSamples);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isPcb = theme === 'pcb';
    ctx.fillStyle = isPcb ? '#081014' : '#f4efe2';
    ctx.fillRect(0, 0, w, h);

    if (channels.length === 0) return;

    const rowH = Math.min(34, Math.max(22, (h - 20) / channels.length));
    const labelW = 92;
    const plotW = w - labelW - 12;

    // Subtle vertical tick grid
    ctx.strokeStyle = isPcb ? '#14232d' : '#e2dac6';
    ctx.lineWidth = 1;
    const maxPts = 100;
    const visible = samples.slice(-maxPts);
    const dx = visible.length > 1 ? plotW / (maxPts - 1) : 6;

    for (let g = 0; g < maxPts; g += 10) {
      const gx = labelW + g * dx;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }

    channels.forEach((ch, idx) => {
      const topY = 12 + idx * rowH;
      const highY = topY + 4;
      const lowY = topY + rowH - 8;

      // Divider
      ctx.strokeStyle = isPcb ? '#152530' : '#e4dcc9';
      ctx.beginPath();
      ctx.moveTo(0, topY + rowH - 2);
      ctx.lineTo(w, topY + rowH - 2);
      ctx.stroke();

      // Label
      ctx.fillStyle = isPcb ? '#cde0eb' : '#1e1b18';
      ctx.font = '600 10.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label.slice(0, 11), 8, (highY + lowY) / 2);

      if (visible.length === 0) return;

      ctx.strokeStyle = ch.color || '#d92b2b';
      ctx.lineWidth = 2;
      ctx.beginPath();

      visible.forEach((s, si) => {
        const val = s.values[ch.id] ?? 0;
        const x = labelW + si * dx;
        const y = val === 1 ? highY : lowY;
        if (si === 0) {
          ctx.moveTo(x, y);
        } else {
          const prevVal = visible[si - 1].values[ch.id] ?? 0;
          const prevY = prevVal === 1 ? highY : lowY;
          if (prevY !== y) {
            ctx.lineTo(x, prevY);
          }
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
    });
  }, [channels, samples, theme]);

  return (
    <section
      className="h-44 border-t flex flex-col shrink-0"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="px-3 py-1.5 border-b flex items-center justify-between text-xs"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5" style={{ color: 'var(--accent-crimson)' }} />
          <span className="font-semibold">Timing Diagram / Logic Oscilloscope</span>
          <div className="flex items-center gap-1 ml-2 flex-wrap">
            {channels.map((ch) => (
              <span
                key={ch.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono-label"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: ch.color,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: ch.color }}
                />
                <span>{ch.label}</span>
                <button
                  type="button"
                  onClick={() => useSimulationStore.getState().removeScopeChannel(ch.id)}
                  className="hover:opacity-70 ml-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => useSimulationStore.getState().autoPopulateScope(board, modules)}
            className="px-2 py-1 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <RefreshCw className="w-3 h-3 shrink-0" />
            <span>Auto-Probe I/O</span>
          </button>
          <button
            type="button"
            onClick={() => useSimulationStore.getState().clearScopeSamples()}
            className="p-1 rounded border hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
            title="Clear Traces"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:opacity-75"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 relative">
        {channels.length === 0 ? (
          <div
            className="h-full flex items-center justify-center text-xs gap-2"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              Click <strong>Auto-Probe I/O</strong> or right-click any component pin →{' '}
              <strong>Probe Pin in Oscilloscope</strong>.
            </span>
          </div>
        ) : (
          <canvas ref={canvasRef} className="w-full h-full block" />
        )}
      </div>
    </section>
  );
};
