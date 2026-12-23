import React, { useEffect, useRef, useState } from 'react';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { useCampaignStore } from '../store/useCampaignStore';
import { useCircuitStore } from '../store/useCircuitStore';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Cpu,
  FilePlus2,
  Sliders,
} from 'lucide-react';

interface MainMenuProps {
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({ onOpenSettings }) => {
  const theme = useCircuitStore((s) => s.theme);
  const animationsEnabled = useCircuitStore((s) => s.animationsEnabled);
  const sandboxProjects = useCircuitStore((s) => s.sandboxProjects);
  const activeSandboxProjectId = useCircuitStore((s) => s.activeSandboxProjectId);
  const isLevelCompleted = useCampaignStore((s) => s.isLevelCompleted);

  const [showSandboxPicker, setShowSandboxPicker] = useState(false);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);

  const completedCount = CAMPAIGN_LEVELS.filter((_, i) =>
    isLevelCompleted(i),
  ).length;
  const projectList = Object.values(sandboxProjects);

  // Subtle animated schematic blueprint backdrop
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    let rafId = 0;

    const traces: Array<{ pts: Array<[number, number]>; speed: number; offset: number }> = [
      { pts: [[0.05, 0.2], [0.22, 0.2], [0.22, 0.36], [0.42, 0.36]], speed: 0.06, offset: 0 },
      { pts: [[0.08, 0.78], [0.28, 0.78], [0.28, 0.62], [0.45, 0.62]], speed: 0.045, offset: 0.4 },
      { pts: [[0.95, 0.24], [0.76, 0.24], [0.76, 0.42], [0.58, 0.42]], speed: 0.055, offset: 0.2 },
      { pts: [[0.92, 0.74], [0.72, 0.74], [0.72, 0.56], [0.56, 0.56]], speed: 0.05, offset: 0.7 },
      { pts: [[0.14, 0.05], [0.14, 0.48], [0.32, 0.48]], speed: 0.04, offset: 0.5 },
      { pts: [[0.86, 0.94], [0.86, 0.48], [0.68, 0.48]], speed: 0.05, offset: 0.15 },
    ];

    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const isPcb = theme === 'pcb';

        ctx.fillStyle = isPcb ? '#0b1318' : '#f7f3e9';
        ctx.fillRect(0, 0, w, h);

        // Subtle grid
        const step = 28;
        ctx.strokeStyle = isPcb ? 'rgba(56, 189, 248, 0.06)' : 'rgba(30, 27, 24, 0.055)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x < w; x += step) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        }
        for (let y = 0; y < h; y += step) {
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
        ctx.stroke();

        // Decorative traces & animated pulses
        const lineColor = isPcb ? 'rgba(79, 109, 125, 0.4)' : 'rgba(43, 38, 35, 0.14)';
        const pulseColor = isPcb ? '#ff4757' : '#d92b2b';

        for (const tr of traces) {
          const pxPts = tr.pts.map(([nx, ny]) => ({ x: nx * w, y: ny * h }));
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(pxPts[0].x, pxPts[0].y);
          for (let i = 1; i < pxPts.length; i++) ctx.lineTo(pxPts[i].x, pxPts[i].y);
          ctx.stroke();

          // Endpoints
          for (const end of [pxPts[0], pxPts[pxPts.length - 1]]) {
            ctx.fillStyle = isPcb ? '#16242d' : '#efe9da';
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(end.x, end.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          if (animationsEnabled) {
            // Compute point along polyline
            let totalLen = 0;
            const segLens: number[] = [];
            for (let i = 0; i < pxPts.length - 1; i++) {
              const l = Math.hypot(pxPts[i + 1].x - pxPts[i].x, pxPts[i + 1].y - pxPts[i].y);
              segLens.push(l);
              totalLen += l;
            }
            const t = ((now * 0.00018 * (tr.speed / 0.05) + tr.offset) % 1) * totalLen;
            let acc = 0;
            for (let i = 0; i < segLens.length; i++) {
              if (acc + segLens[i] >= t) {
                const frac = (t - acc) / Math.max(1, segLens[i]);
                const px = pxPts[i].x + (pxPts[i + 1].x - pxPts[i].x) * frac;
                const py = pxPts[i].y + (pxPts[i + 1].y - pxPts[i].y) * frac;
                ctx.save();
                ctx.fillStyle = pulseColor;
                ctx.shadowColor = pulseColor;
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.arc(px, py, 3.6, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
                break;
              }
              acc += segLens[i];
            }
          }
        }
      }
      if (animationsEnabled) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [theme, animationsEnabled]);

  const enterSandbox = (projectId?: string) => {
    const store = useCircuitStore.getState();
    if (projectId) store.selectSandboxProject(projectId);
    store.setMode('sandbox');
    store.setScreen('workspace');
  };

  const createNewAndEnterSandbox = () => {
    const store = useCircuitStore.getState();
    store.createSandboxProject();
    store.setMode('sandbox');
    store.setScreen('workspace');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden flex items-center justify-center p-4 select-none">
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      <div
        className="relative z-10 w-full max-w-md rounded-2xl border-2 p-7 shadow-2xl space-y-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-ink)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Editorial Title */}
        <div className="text-center space-y-2">
          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] font-mono-label uppercase tracking-widest"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-crimson)',
            }}
          >
            <span>Inspired by Charles Petzold</span>
          </div>

          <h1 className="font-serif-editorial text-5xl font-semibold tracking-tight">
            CODE
          </h1>
          <p
            className="text-xs leading-relaxed max-w-xs mx-auto"
            style={{ color: 'var(--text-secondary)' }}
          >
            The Hidden Language of Computer Hardware &amp; Software — from telegraph switches
            and relays to counters and memory.
          </p>
        </div>

        {/* Three Primary Menu Actions */}
        <div className="space-y-3">
          {/* 1. Campaign */}
          <button
            type="button"
            onClick={() => useCircuitStore.getState().setScreen('level_select')}
            className="w-full p-4 rounded-xl border-2 text-left transition-all hover:shadow-md flex items-center justify-between gap-3 group"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--accent-crimson)',
            }}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: 'var(--accent-crimson)' }}
              >
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-base">Campaign</div>
                <div
                  className="text-xs font-mono-label"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {completedCount} / {CAMPAIGN_LEVELS.length} Levels Completed
                </div>
              </div>
            </div>
            <ArrowRight
              className="w-5 h-5 shrink-0 transition-transform group-hover:translate-x-0.5"
              style={{ color: 'var(--accent-crimson)' }}
            />
          </button>

          {/* 2. Sandbox Lab */}
          <div
            className="rounded-xl border overflow-hidden transition-all"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => enterSandbox(activeSandboxProjectId)}
                className="flex-1 p-4 text-left flex items-center gap-3.5 hover:opacity-85 min-w-0"
              >
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-white"
                  style={{ backgroundColor: 'var(--accent-cobalt)' }}
                >
                  <Cpu className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-base">Sandbox Lab</div>
                  <div
                    className="text-xs truncate"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {sandboxProjects[activeSandboxProjectId]?.name ?? 'Freeform Workbench'}
                  </div>
                </div>
              </button>
              <button
                type="button"
                title="Choose or create a Sandbox project"
                onClick={() => setShowSandboxPicker((v) => !v)}
                className="px-3 py-5 border-l hover:opacity-80"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showSandboxPicker ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {showSandboxPicker && (
              <div
                className="px-3 py-2.5 border-t space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[10px] font-mono-label uppercase" style={{ color: 'var(--text-muted)' }}>
                  <span>Saved Workbenches</span>
                  <button
                    type="button"
                    onClick={createNewAndEnterSandbox}
                    className="font-semibold flex items-center gap-1 hover:underline"
                    style={{ color: 'var(--accent-cobalt)' }}
                  >
                    <FilePlus2 className="w-3 h-3" />
                    <span>New Project</span>
                  </button>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {projectList.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => enterSandbox(proj.id)}
                      className="w-full px-2.5 py-1.5 rounded border text-left text-xs flex items-center justify-between hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor:
                          proj.id === activeSandboxProjectId
                            ? 'var(--accent-cobalt)'
                            : 'var(--border-subtle)',
                      }}
                    >
                      <span className="font-medium truncate">{proj.name}</span>
                      <span
                        className="text-[10px] font-mono-label"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {proj.components.length} parts
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Settings / Theme */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full p-3.5 rounded-xl border text-left transition-all hover:shadow-sm flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-3.5">
              <div
                className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-sm">Settings &amp; Theme</div>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {theme === 'petzold' ? 'Petzold Paper Edition' : 'Dark PCB Lab'} • Audio &amp;
                  Animations
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>
      </div>
    </div>
  );
};
