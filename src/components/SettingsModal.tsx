import React from 'react';
import { useCircuitStore } from '../store/useCircuitStore';
import { Moon, Sparkles, Sun, Volume2, VolumeX, X } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const theme = useCircuitStore((s) => s.theme);
  const soundEnabled = useCircuitStore((s) => s.soundEnabled);
  const animationsEnabled = useCircuitStore((s) => s.animationsEnabled);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
      <div
        className="w-full max-w-md rounded-xl border-2 shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-ink)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <h2 className="font-serif-editorial text-lg font-semibold">
            Settings &amp; Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:opacity-75"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Theme */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Schematic Theme
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => useCircuitStore.getState().setTheme('petzold')}
                className="p-3 rounded-lg border-2 text-left space-y-1 transition-all"
                style={{
                  backgroundColor: '#f7f3e9',
                  color: '#1e1b18',
                  borderColor:
                    theme === 'petzold' ? 'var(--accent-crimson)' : '#cfc5ae',
                }}
              >
                <div className="flex items-center justify-between">
                  <Sun className="w-4 h-4" />
                  {theme === 'petzold' && (
                    <span className="text-[10px] font-mono-label font-bold text-[#d92b2b]">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold">Petzold Paper</div>
                <div className="text-[10px] opacity-75">Warm archival blueprint</div>
              </button>

              <button
                type="button"
                onClick={() => useCircuitStore.getState().setTheme('pcb')}
                className="p-3 rounded-lg border-2 text-left space-y-1 transition-all"
                style={{
                  backgroundColor: '#0b1318',
                  color: '#e6f0f5',
                  borderColor:
                    theme === 'pcb' ? 'var(--accent-cobalt)' : '#213542',
                }}
              >
                <div className="flex items-center justify-between">
                  <Moon className="w-4 h-4" />
                  {theme === 'pcb' && (
                    <span className="text-[10px] font-mono-label font-bold text-[#38bdf8]">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold">Dark PCB Lab</div>
                <div className="text-[10px] opacity-75">Late-night circuit bench</div>
              </button>
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => useCircuitStore.getState().toggleAnimations()}
              className="w-full p-3 rounded-lg border flex items-center justify-between text-left"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-crimson)' }} />
                <div>
                  <div className="text-xs font-semibold">Signal Pulse Animations</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Show traveling current markers on energized wires
                  </div>
                </div>
              </div>
              <span
                className="px-2 py-0.5 rounded font-mono-label text-[10px] font-bold"
                style={{
                  backgroundColor: animationsEnabled
                    ? 'rgba(21, 128, 61, 0.14)'
                    : 'var(--bg-panel)',
                  color: animationsEnabled
                    ? 'var(--accent-emerald)'
                    : 'var(--text-muted)',
                }}
              >
                {animationsEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => useCircuitStore.getState().toggleSound()}
              className="w-full p-3 rounded-lg border flex items-center justify-between text-left"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2.5">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4" style={{ color: 'var(--accent-cobalt)' }} />
                ) : (
                  <VolumeX className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                )}
                <div>
                  <div className="text-xs font-semibold">Relay &amp; Verification Audio</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Subtle switch clicks and level-clear chimes
                  </div>
                </div>
              </div>
              <span
                className="px-2 py-0.5 rounded font-mono-label text-[10px] font-bold"
                style={{
                  backgroundColor: soundEnabled
                    ? 'rgba(21, 128, 61, 0.14)'
                    : 'var(--bg-panel)',
                  color: soundEnabled
                    ? 'var(--accent-emerald)'
                    : 'var(--text-muted)',
                }}
              >
                {soundEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        <div
          className="px-5 py-3 border-t flex justify-end"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--accent-crimson)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
