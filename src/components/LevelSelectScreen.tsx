import React from 'react';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_LEVELS } from '../data/levels';
import { useCampaignStore } from '../store/useCampaignStore';
import { useCircuitStore } from '../store/useCircuitStore';
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  Play,
  Unlock,
} from 'lucide-react';

export const LevelSelectScreen: React.FC = () => {
  const activeLevelIndex = useCampaignStore((s) => s.activeLevelIndex);
  const completedChallengeIds = useCampaignStore((s) => s.completedChallengeIds);
  const unlockAllLevels = useCampaignStore((s) => s.unlockAllLevels);
  const isLevelCompleted = useCampaignStore((s) => s.isLevelCompleted);
  const isLevelUnlocked = useCampaignStore((s) => s.isLevelUnlocked);

  const totalCompleted = CAMPAIGN_LEVELS.filter((_, idx) =>
    isLevelCompleted(idx),
  ).length;

  const launchLevel = (idx: number) => {
    if (!isLevelUnlocked(idx)) return;
    useCampaignStore.getState().selectLevel(idx, 0);
    const cStore = useCircuitStore.getState();
    cStore.setMode('campaign');
    cStore.setScreen('workspace');
  };

  return (
    <div
      className="w-screen h-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Strict 52px Single-Row Header */}
      <header
        className="h-[52px] px-4 border-b flex items-center justify-between gap-3 shrink-0"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => useCircuitStore.getState().setScreen('menu')}
            className="px-2.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Menu</span>
          </button>
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-serif-editorial text-lg font-semibold">
              Campaign — Chapter &amp; Level Select
            </h1>
            <span
              className="text-xs font-mono-label hidden sm:inline"
              style={{ color: 'var(--text-secondary)' }}
            >
              {totalCompleted} / {CAMPAIGN_LEVELS.length} Completed
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            useCampaignStore.getState().setUnlockAllLevels(!unlockAllLevels)
          }
          className="px-3 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 hover:opacity-85 shrink-0"
          style={{
            backgroundColor: unlockAllLevels
              ? 'var(--accent-crimson-soft)'
              : 'var(--bg-elevated)',
            borderColor: unlockAllLevels
              ? 'var(--accent-crimson)'
              : 'var(--border-subtle)',
            color: unlockAllLevels
              ? 'var(--accent-crimson)'
              : 'var(--text-secondary)',
          }}
        >
          {unlockAllLevels ? (
            <Unlock className="w-3.5 h-3.5" />
          ) : (
            <Lock className="w-3.5 h-3.5" />
          )}
          <span>{unlockAllLevels ? 'Free Browse: ON' : 'Unlock All Levels'}</span>
        </button>
      </header>

      {/* Scrollable 4-Chapter Level Grid */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto space-y-7">
          {CAMPAIGN_CHAPTERS.map((chapter) => {
            const chapterLevels = CAMPAIGN_LEVELS.filter(
              (l) => l.chapterNumber === chapter.number,
            );
            return (
              <section key={chapter.id} className="space-y-3">
                <div
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <h2 className="font-serif-editorial text-xl font-semibold">
                      {chapter.title}
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {chapter.subtitle}
                    </p>
                  </div>
                  <span
                    className="text-xs font-mono-label"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {chapter.chapterRef}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {chapterLevels.map((lvl) => {
                    const idx = CAMPAIGN_LEVELS.findIndex((l) => l.id === lvl.id);
                    const unlocked = isLevelUnlocked(idx);
                    const completed = isLevelCompleted(idx);
                    const isCurrent = idx === activeLevelIndex;
                    const doneParts = lvl.challenges.filter((c) =>
                      completedChallengeIds.includes(c.id),
                    ).length;

                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => launchLevel(idx)}
                        className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          unlocked
                            ? 'hover:shadow-md cursor-pointer group'
                            : 'opacity-55 cursor-not-allowed'
                        }`}
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: completed
                            ? 'var(--accent-emerald)'
                            : isCurrent && unlocked
                              ? 'var(--accent-crimson)'
                              : 'var(--border-subtle)',
                        }}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="px-2 py-0.5 rounded font-mono-label text-[10px] font-bold uppercase"
                              style={{
                                backgroundColor: 'var(--bg-panel)',
                                color: isCurrent
                                  ? 'var(--accent-crimson)'
                                  : 'var(--text-secondary)',
                              }}
                            >
                              Level {lvl.number}
                            </span>

                            {completed ? (
                              <CheckCircle2
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--accent-emerald)' }}
                              />
                            ) : !unlocked ? (
                              <Lock
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                            ) : (
                              <Play
                                className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity"
                                style={{ color: 'var(--accent-crimson)' }}
                              />
                            )}
                          </div>

                          <div className="font-semibold text-sm leading-snug">
                            {lvl.title}
                          </div>
                          <div
                            className="text-[11px] line-clamp-2"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {lvl.unlocksText}
                          </div>
                        </div>

                        {lvl.challenges.length > 1 && (
                          <div
                            className="text-[10px] font-mono-label pt-1 border-t"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {doneParts}/{lvl.challenges.length} parts completed
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
};
