import { useEffect, useMemo, useRef, useState } from 'react';
import { CAMPAIGN_LEVELS } from './data/levels';
import { BoardState } from './types/circuit';
import { CustomModuleDefinition, ModulePinConfig } from './types/module';
import { extractPackageCandidate } from './engine/modulePackager';
import { verifyChallengeVisual } from './engine/verifier';
import { playSuccessChime } from './utils/sound';
import { useCampaignStore } from './store/useCampaignStore';
import { useCircuitStore } from './store/useCircuitStore';
import { useModuleStore } from './store/useModuleStore';
import { useSimulationStore } from './store/useSimulationStore';
import { CircuitCanvas, ContextMenuTarget } from './canvas/CircuitCanvas';
import { MainMenu } from './components/MainMenu';
import { LevelSelectScreen } from './components/LevelSelectScreen';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { PaletteSidebar } from './components/PaletteSidebar';
import { PeekBreadcrumbBar } from './components/PeekBreadcrumbBar';
import { FloatingSimDock } from './components/FloatingSimDock';
import { MissionOverlayDrawer } from './components/MissionOverlayDrawer';
import { AbstractionUnlockedModal } from './components/AbstractionUnlockedModal';
import { OscilloscopePanel } from './components/OscilloscopePanel';
import { ModuleStudioModal } from './components/ModuleStudioModal';
import { ContextMenu } from './components/ContextMenu';

interface StudioState {
  isOpen: boolean;
  editingModule?: CustomModuleDefinition;
  candidate?: {
    board: BoardState;
    pins: ModulePinConfig[];
    warnings: string[];
    suggestedName?: string;
    suggestedShortLabel?: string;
    selectedComponentIds?: string[];
  };
}

export function App() {
  const screen = useCircuitStore((s) => s.screen);
  const mode = useCircuitStore((s) => s.mode);
  const theme = useCircuitStore((s) => s.theme);
  const board = useCircuitStore((s) => s.board);
  const selectedComponentIds = useCircuitStore((s) => s.selectedComponentIds);
  const inspectionStack = useCircuitStore((s) => s.inspectionStack);

  const modules = useModuleStore((s) => s.modules);
  const speedMode = useSimulationStore((s) => s.speedMode);
  const slowTicksPerSec = useSimulationStore((s) => s.slowTicksPerSec);

  const activeLevelIndex = useCampaignStore((s) => s.activeLevelIndex);
  const activeChallengeIndex = useCampaignStore((s) => s.activeChallengeIndex);

  const [showScope, setShowScope] = useState(false);
  const [missionDrawerOpen, setMissionDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [contextTarget, setContextTarget] = useState<ContextMenuTarget | null>(null);
  const [studio, setStudio] = useState<StudioState>({ isOpen: false });

  const activeLevel = CAMPAIGN_LEVELS[activeLevelIndex] ?? CAMPAIGN_LEVELS[0];
  const activeChallenge =
    activeLevel.challenges[activeChallengeIndex] ?? activeLevel.challenges[0];

  const loadedChallengeRef = useRef<string | null>(null);
  const verifyAbortRef = useRef<boolean>(false);

  // Apply theme CSS variables on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Abort visual test run and hide Scope when returning to Campaign or leaving workspace
  useEffect(() => {
    if (screen !== 'workspace' || mode !== 'campaign') {
      verifyAbortRef.current = true;
      useCampaignStore.getState().setVerifying(false);
      setMissionDrawerOpen(false);
    }
    if (mode === 'campaign') {
      setShowScope(false);
    }
  }, [screen, mode]);

  // Load campaign board when entering workspace in campaign mode or switching level/challenge
  useEffect(() => {
    if (screen !== 'workspace' || mode !== 'campaign') {
      loadedChallengeRef.current = null;
      return;
    }
    verifyAbortRef.current = true;
    setMissionDrawerOpen(false);
    const ch = activeChallenge;
    const saved = useCampaignStore.getState().savedBoards[ch.id];
    const targetBoard = saved ?? ch.starterBoard;
    loadedChallengeRef.current = ch.id;
    useCircuitStore.getState().loadBoard(targetBoard, true);
    useSimulationStore.getState().resetSimulation(targetBoard, modules);
    useSimulationStore.getState().autoPopulateScope(targetBoard, modules);
  }, [screen, mode, activeChallenge]);

  // Auto-save active challenge board edits in campaign mode
  useEffect(() => {
    if (
      screen === 'workspace' &&
      mode === 'campaign' &&
      loadedChallengeRef.current === activeChallenge.id
    ) {
      if (board.id === activeChallenge.starterBoard.id) {
        useCampaignStore.getState().saveChallengeBoard(activeChallenge.id, board);
      }
    }
  }, [screen, mode, board, activeChallenge]);

  // Re-sync simulation graph whenever board or custom module registry updates
  useEffect(() => {
    if (screen !== 'workspace') return;
    useSimulationStore.getState().syncBoard(board, modules);
  }, [screen, board, modules]);

  // Discrete-tick simulation loop (only active inside workspace)
  useEffect(() => {
    if (screen !== 'workspace' || speedMode === 'paused') return;
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;

    const tickRate =
      speedMode === 'slow' ? slowTicksPerSec : speedMode === 'normal' ? 24 : 240;
    const stepMs = 1000 / tickRate;

    const loop = (now: number) => {
      const dt = Math.min(100, now - lastTime);
      lastTime = now;
      accumulator += dt;

      let ticks = Math.floor(accumulator / stepMs);
      if (ticks > 0) {
        accumulator -= ticks * stepMs;
        ticks = Math.min(ticks, speedMode === 'fast' ? 12 : 4);
        if (ticks === 1) {
          useSimulationStore.getState().stepTick();
        } else {
          useSimulationStore.getState().stepMultipleTicks(ticks);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, speedMode, slowTicksPerSec]);

  // Global keyboard shortcuts inside workspace
  useEffect(() => {
    if (screen !== 'workspace') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const cStore = useCircuitStore.getState();
      const isPeeking = cStore.inspectionStack.length > 0;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) cStore.redo();
        else cStore.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        cStore.redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !isPeeking) {
        e.preventDefault();
        cStore.copySelection();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !isPeeking) {
        e.preventDefault();
        cStore.pasteClipboard();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isPeeking) {
        e.preventDefault();
        cStore.deleteSelection();
        return;
      }
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !isPeeking) {
        e.preventDefault();
        cStore.rotateComponents(cStore.selectedComponentIds);
        return;
      }
      if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const sim = useSimulationStore.getState();
        sim.setSpeedMode(sim.speedMode === 'paused' ? 'normal' : 'paused');
        return;
      }
      if (e.key === '.') {
        e.preventDefault();
        const sim = useSimulationStore.getState();
        sim.setSpeedMode('paused');
        sim.stepTick();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen]);

  const handleRunVisualTests = async () => {
    const campStore = useCampaignStore.getState();
    if (campStore.isVerifying) return;
    verifyAbortRef.current = false;
    setMissionDrawerOpen(true);
    campStore.setVerifying(true);
    campStore.setVerificationProgress({
      passed: false,
      summary: 'Running automated tests…',
      rows: [],
      errors: [],
    });

    const prevSpeed = useSimulationStore.getState().speedMode;
    useSimulationStore.getState().setSpeedMode('paused');
    useSimulationStore.getState().resetSimulation(board, modules);

    const result = await verifyChallengeVisual(board, activeChallenge, modules, {
      applyLiveInputs: (updates) => {
        const sim = useSimulationStore.getState();
        const cStore = useCircuitStore.getState();
        for (const u of updates) {
          sim.toggleInteractivePin(u.componentId, u.value);
          cStore.setComponentInitialValue(u.componentId, u.value);
        }
      },
      advanceLiveTicks: (ticks) => {
        useSimulationStore.getState().stepMultipleTicks(ticks);
      },
      onProgress: (partial) => {
        if (!verifyAbortRef.current) {
          useCampaignStore.getState().setVerificationProgress(partial);
        }
      },
      shouldAbort: () => verifyAbortRef.current,
    });

    if (!verifyAbortRef.current) {
      useCampaignStore
        .getState()
        .recordVerificationFinal(activeChallenge.id, result);
      if (result.passed) {
        playSuccessChime(useCircuitStore.getState().soundEnabled);
      }
    } else {
      useCampaignStore.getState().setVerifying(false);
    }
    useSimulationStore
      .getState()
      .setSpeedMode(prevSpeed === 'paused' ? 'normal' : prevSpeed);
  };

  const openPackageStudio = (suggestedName?: string, suggestedShortLabel?: string) => {
    const selSet = new Set(selectedComponentIds);
    const candidate = extractPackageCandidate(board, selSet, modules);
    setStudio({
      isOpen: true,
      editingModule: undefined,
      candidate: {
        ...candidate,
        suggestedName,
        suggestedShortLabel,
        selectedComponentIds:
          selectedComponentIds.length > 0 ? [...selectedComponentIds] : undefined,
      },
    });
  };

  const openEditModuleStudio = (mod: CustomModuleDefinition) => {
    setStudio({
      isOpen: true,
      editingModule: mod,
      candidate: undefined,
    });
  };

  const allowedPrimitives = useMemo(
    () => (mode === 'campaign' ? activeChallenge.allowedPrimitives : undefined),
    [mode, activeChallenge],
  );

  const allowCustomModules =
    mode === 'sandbox' ? true : activeChallenge.allowCustomModules;

  if (screen === 'menu') {
    return (
      <>
        <MainMenu onOpenSettings={() => setSettingsOpen(true)} />
        <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
      </>
    );
  }

  if (screen === 'level_select') {
    return <LevelSelectScreen />;
  }

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden">
      <TopBar
        customModulesUnlocked={allowCustomModules}
        missionDrawerOpen={missionDrawerOpen}
        onToggleMissionDrawer={() => setMissionDrawerOpen((v) => !v)}
        onRunVisualTests={handleRunVisualTests}
        onAbortVisualTests={() => {
          verifyAbortRef.current = true;
          useCampaignStore.getState().setVerifying(false);
        }}
        onOpenPackageStudio={() => openPackageStudio()}
        showScope={showScope}
        onToggleScope={() => setShowScope((v) => !v)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {inspectionStack.length > 0 && <PeekBreadcrumbBar />}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PaletteSidebar
          allowedPrimitives={allowedPrimitives}
          allowCustomModules={allowCustomModules}
          onEditModule={openEditModuleStudio}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative">
          <div className="flex-1 relative min-h-0">
            <CircuitCanvas
              onOpenContextMenu={(target) => setContextTarget(target)}
            />

            <FloatingSimDock />

            {mode === 'campaign' && (
              <MissionOverlayDrawer
                isOpen={missionDrawerOpen}
                onClose={() => setMissionDrawerOpen(false)}
                onOpen={() => setMissionDrawerOpen(true)}
                onRunVisualTests={handleRunVisualTests}
                onAbortVisualTests={() => {
                  verifyAbortRef.current = true;
                  useCampaignStore.getState().setVerifying(false);
                }}
                onSuggestPackage={(name, shortLabel) =>
                  openPackageStudio(name, shortLabel)
                }
              />
            )}
          </div>

          {mode === 'sandbox' && showScope && (
            <OscilloscopePanel onClose={() => setShowScope(false)} />
          )}
        </main>
      </div>

      <ContextMenu
        target={contextTarget}
        onClose={() => setContextTarget(null)}
        customModulesUnlocked={allowCustomModules}
        onPackageBoardOrSelection={() => openPackageStudio()}
        onEditModule={openEditModuleStudio}
      />

      <ModuleStudioModal
        isOpen={studio.isOpen}
        onClose={() => setStudio({ isOpen: false })}
        initialCandidate={studio.candidate}
        editingModule={studio.editingModule}
      />

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <AbstractionUnlockedModal />
    </div>
  );
}

export default App;
