import React, { useEffect, useRef, useState } from 'react';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { useCampaignStore } from '../store/useCampaignStore';
import { useCircuitStore } from '../store/useCircuitStore';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Check,
  CopyPlus,
  Download,
  FilePlus2,
  Map,
  Moon,
  MoreHorizontal,
  Package,
  Pencil,
  Play,
  Redo2,
  RotateCcw,
  Sliders,
  Square,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Zap,
} from 'lucide-react';

interface TopBarProps {
  customModulesUnlocked: boolean;
  missionDrawerOpen: boolean;
  onToggleMissionDrawer: () => void;
  onRunVisualTests: () => void;
  onAbortVisualTests: () => void;
  onOpenPackageStudio: () => void;
  showScope: boolean;
  onToggleScope: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  customModulesUnlocked,
  missionDrawerOpen,
  onToggleMissionDrawer,
  onRunVisualTests,
  onAbortVisualTests,
  onOpenPackageStudio,
  showScope,
  onToggleScope,
  onOpenSettings,
}) => {
  const mode = useCircuitStore((s) => s.mode);
  const theme = useCircuitStore((s) => s.theme);
  const showHiddenRails = useCircuitStore((s) => s.showHiddenRails);
  const board = useCircuitStore((s) => s.board);
  const sandboxProjects = useCircuitStore((s) => s.sandboxProjects);
  const activeSandboxProjectId = useCircuitStore((s) => s.activeSandboxProjectId);
  const selectedComponentIds = useCircuitStore((s) => s.selectedComponentIds);
  const canUndo = useCircuitStore((s) => s.historyPast.length > 0);
  const canRedo = useCircuitStore((s) => s.historyFuture.length > 0);

  const activeLevelIndex = useCampaignStore((s) => s.activeLevelIndex);
  const activeChallengeIndex = useCampaignStore((s) => s.activeChallengeIndex);
  const completedIds = useCampaignStore((s) => s.completedChallengeIds);
  const isVerifying = useCampaignStore((s) => s.isVerifying);

  const [moreOpen, setMoreOpen] = useState(false);
  const [renamingProj, setRenamingProj] = useState(false);
  const [projNameInput, setProjNameInput] = useState('');
  const moreRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const level = CAMPAIGN_LEVELS[activeLevelIndex] ?? CAMPAIGN_LEVELS[0];
  const challenge = level.challenges[activeChallengeIndex] ?? level.challenges[0];
  const isSandbox = mode === 'sandbox';
  const projectList = Object.values(sandboxProjects);

  useEffect(() => {
    if (!moreOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [moreOpen]);

  const handleExportBoard = () => {
    const json = useCircuitStore.getState().exportActiveBoardJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(board.name || 'circuit').toLowerCase().replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMoreOpen(false);
  };

  const handleImportBoard = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      const res = useCircuitStore.getState().importBoardJson(txt);
      if (!res.ok) alert(res.error);
    });
    e.target.value = '';
    setMoreOpen(false);
  };

  const handleResetLevel = () => {
    setMoreOpen(false);
    if (
      confirm(
        'Reset this level back to its starter fixtures? Saved custom modules remain intact.',
      )
    ) {
      useCampaignStore.getState().clearChallengeBoard(challenge.id);
      useCircuitStore.getState().loadBoard(challenge.starterBoard, true);
    }
  };

  const submitProjectRename = (e: React.FormEvent) => {
    e.preventDefault();
    useCircuitStore
      .getState()
      .renameSandboxProject(activeSandboxProjectId, projNameInput);
    setRenamingProj(false);
  };

  return (
    <header
      className="h-[52px] px-3 border-b flex items-center justify-between gap-2 shrink-0 select-none whitespace-nowrap relative z-30"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Left: <- Menu + Context Title */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => useCircuitStore.getState().setScreen('menu')}
          className="px-2.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1 shrink-0 hover:opacity-80"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Menu</span>
        </button>

        {isSandbox ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="px-1.5 py-0.5 rounded font-mono-label text-[10px] font-bold uppercase hidden lg:inline-flex"
              style={{
                backgroundColor: 'rgba(29, 78, 216, 0.12)',
                color: 'var(--accent-cobalt)',
              }}
            >
              Sandbox
            </span>
            {renamingProj ? (
              <form onSubmit={submitProjectRename}>
                <input
                  autoFocus
                  type="text"
                  value={projNameInput}
                  onChange={(e) => setProjNameInput(e.target.value)}
                  onBlur={() => setRenamingProj(false)}
                  className="px-2 py-1 rounded border text-xs w-40 outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--accent-cobalt)',
                  }}
                />
              </form>
            ) : (
              <>
                <select
                  value={activeSandboxProjectId}
                  onChange={(e) =>
                    useCircuitStore.getState().selectSandboxProject(e.target.value)
                  }
                  className="px-2 py-1 rounded-md border text-xs font-semibold max-w-[175px] outline-none truncate"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {projectList.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  title="New Blank Sandbox Project"
                  onClick={() => useCircuitStore.getState().createSandboxProject()}
                  className="p-1.5 rounded-md border hover:opacity-80 shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => useCircuitStore.getState().setScreen('level_select')}
              title="Open Chapter & Level Select"
              className="px-2 py-1 rounded-md border text-xs font-semibold flex items-center gap-1.5 min-w-0 hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <span
                className="font-mono-label text-[11px] shrink-0"
                style={{ color: 'var(--accent-crimson)' }}
              >
                Ch.{level.chapterNumber} • Lvl {level.number}
              </span>
              <span className="truncate max-w-[140px] sm:max-w-[210px]">
                {level.title}
              </span>
            </button>

            {level.challenges.length > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                {level.challenges.map((ch, idx) => {
                  const active = idx === activeChallengeIndex;
                  const done = completedIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        useCampaignStore.getState().selectLevel(activeLevelIndex, idx)
                      }
                      className="px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-crimson-soft)'
                          : 'var(--bg-canvas)',
                        borderColor: active
                          ? 'var(--accent-crimson)'
                          : 'var(--border-subtle)',
                        color: active
                          ? 'var(--accent-crimson)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {done && (
                        <Check
                          className="w-3 h-3"
                          style={{ color: 'var(--accent-emerald)' }}
                        />
                      )}
                      <span>
                        {ch.title
                          .replace(/^Part \d+:\s*/, '')
                          .replace(' Circuit', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Center: Primary Action Only */}
      <div className="flex items-center gap-2 shrink-0">
        {isSandbox ? (
          <button
            type="button"
            onClick={onOpenPackageStudio}
            className="px-3.5 py-1.5 rounded-md text-xs font-bold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90"
            style={{ backgroundColor: 'var(--accent-crimson)' }}
          >
            <Package className="w-3.5 h-3.5" />
            <span>
              {selectedComponentIds.length > 0
                ? `Package (${selectedComponentIds.length})`
                : 'Package Module'}
            </span>
          </button>
        ) : (
          <>
            {isVerifying ? (
              <button
                type="button"
                onClick={onAbortVisualTests}
                className="px-3.5 py-1.5 rounded-md text-xs font-bold text-white flex items-center gap-1.5 shadow-sm"
                style={{ backgroundColor: 'var(--accent-amber)' }}
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Tests</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRunVisualTests}
                className="px-3.5 py-1.5 rounded-md text-xs font-bold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90"
                style={{ backgroundColor: 'var(--accent-crimson)' }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Tests</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMissionDrawer}
              className="px-3 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 hover:opacity-85"
              style={{
                backgroundColor: missionDrawerOpen
                  ? 'var(--accent-crimson-soft)'
                  : 'var(--bg-elevated)',
                borderColor: missionDrawerOpen
                  ? 'var(--accent-crimson)'
                  : 'var(--border-subtle)',
                color: missionDrawerOpen
                  ? 'var(--accent-crimson)'
                  : 'var(--text-primary)',
              }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Mission &amp; Hints</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Undo, Redo, Theme, More (...) */}
      <div className="flex items-center gap-1 shrink-0" ref={moreRef}>
        <button
          type="button"
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          onClick={() => useCircuitStore.getState().undo()}
          className="p-1.5 rounded-md border disabled:opacity-35 hover:opacity-80"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          onClick={() => useCircuitStore.getState().redo()}
          className="p-1.5 rounded-md border disabled:opacity-35 hover:opacity-80"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          title={
            theme === 'petzold'
              ? 'Switch to Dark PCB Lab Theme'
              : 'Switch to Petzold Paper Theme'
          }
          onClick={() => useCircuitStore.getState().toggleTheme()}
          className="p-1.5 rounded-md border hover:opacity-80"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {theme === 'petzold' ? (
            <Moon className="w-3.5 h-3.5" />
          ) : (
            <Sun className="w-3.5 h-3.5" />
          )}
        </button>

        {/* More Dropdown */}
        <div className="relative">
          <button
            type="button"
            title="More Tools & Options"
            onClick={() => setMoreOpen((v) => !v)}
            className="p-1.5 rounded-md border hover:opacity-80"
            style={{
              backgroundColor: moreOpen ? 'var(--bg-hover)' : 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>

          {moreOpen && (
            <div
              className="absolute right-0 mt-1.5 w-56 rounded-lg border shadow-xl py-1.5 text-xs z-50"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-ink)',
                color: 'var(--text-primary)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  useCircuitStore.getState().toggleHiddenRails();
                  setMoreOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-black/5"
              >
                <span className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5" style={{ color: 'var(--accent-crimson)' }} />
                  <span>Show Hidden +V / GND</span>
                </span>
                {showHiddenRails && (
                  <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent-emerald)' }} />
                )}
              </button>

              {isSandbox && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleScope();
                    setMoreOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-black/5"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5" style={{ color: 'var(--accent-cobalt)' }} />
                    <span>Oscilloscope / Scope</span>
                  </span>
                  {showScope && (
                    <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent-emerald)' }} />
                  )}
                </button>
              )}

              {!isSandbox && customModulesUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPackageStudio();
                    setMoreOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                >
                  <Package className="w-3.5 h-3.5" style={{ color: 'var(--accent-crimson)' }} />
                  <span>Package as Custom Module</span>
                </button>
              )}

              {!isSandbox && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    useCircuitStore.getState().setScreen('level_select');
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                >
                  <Map className="w-3.5 h-3.5" />
                  <span>Chapter &amp; Level Map</span>
                </button>
              )}

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

              {isSandbox ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setProjNameInput(board.name || 'Sandbox Workbench');
                      setRenamingProj(true);
                      setMoreOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Rename Sandbox Project</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      useCircuitStore
                        .getState()
                        .duplicateSandboxProject(activeSandboxProjectId);
                      setMoreOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                    <span>Duplicate Project</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBoard}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Board JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import Board JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      if (
                        board.components.length === 0 ||
                        confirm('Clear all components and wires on this sandbox project?')
                      ) {
                        useCircuitStore.getState().loadBoard({
                          id: activeSandboxProjectId,
                          name: board.name || 'Sandbox Workbench',
                          components: [],
                          wires: [],
                        });
                      }
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                    style={{ color: 'var(--accent-crimson)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Sandbox Board</span>
                  </button>
                  {projectList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        if (confirm(`Delete sandbox project "${board.name}"?`)) {
                          useCircuitStore
                            .getState()
                            .deleteSandboxProject(activeSandboxProjectId);
                        }
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                      style={{ color: 'var(--accent-crimson)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Project</span>
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleResetLevel}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
                  style={{ color: 'var(--accent-crimson)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Level Fixtures</span>
                </button>
              )}

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSettings();
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Settings &amp; Preferences</span>
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportBoard}
          className="hidden"
        />
      </div>
    </header>
  );
};
