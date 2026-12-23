import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { readLiveChallengeSnapshot } from '../engine/verifier';
import { useCampaignStore } from '../store/useCampaignStore';
import { useCircuitStore } from '../store/useCircuitStore';
import { useSimulationStore } from '../store/useSimulationStore';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  Package,
  Play,
  Square,
  X,
  XCircle,
} from 'lucide-react';

interface MissionOverlayDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpen: () => void;
  onRunVisualTests: () => void;
  onAbortVisualTests: () => void;
  onSuggestPackage: (name: string, shortLabel: string) => void;
}

const HINT_TIERS = [
  { key: 'concept' as const, label: 'Hint 1: Concept', sub: 'Electrical intuition' },
  { key: 'structure' as const, label: 'Hint 2: Structure', sub: 'Paths & pins' },
  { key: 'blueprint' as const, label: 'Hint 3: Blueprint', sub: 'Step-by-step wiring' },
];

export const MissionOverlayDrawer: React.FC<MissionOverlayDrawerProps> = ({
  isOpen,
  onClose,
  onOpen,
  onRunVisualTests,
  onAbortVisualTests,
  onSuggestPackage,
}) => {
  const activeLevelIndex = useCampaignStore((s) => s.activeLevelIndex);
  const activeChallengeIndex = useCampaignStore((s) => s.activeChallengeIndex);
  const completedIds = useCampaignStore((s) => s.completedChallengeIds);
  const lastVerification = useCampaignStore((s) => s.lastVerification);
  const isVerifying = useCampaignStore((s) => s.isVerifying);
  const revealedHints = useCampaignStore((s) => s.revealedHintsByLevel);

  const board = useCircuitStore((s) => s.board);
  const session = useSimulationStore((s) => s.session);
  const tick = useSimulationStore((s) => s.tick);

  const [hintsOpen, setHintsOpen] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const level = CAMPAIGN_LEVELS[activeLevelIndex] ?? CAMPAIGN_LEVELS[0];
  const challenge = level.challenges[activeChallengeIndex] ?? level.challenges[0];
  const hintsShown = revealedHints[level.id] ?? 0;
  const isDone = completedIds.includes(challenge.id);

  // Dismiss drawer on Escape key (capture phase, stable ref)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.code === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [isOpen]);

  // Reset hints accordion collapsed when switching level
  useEffect(() => {
    setHintsOpen(false);
  }, [activeLevelIndex, activeChallengeIndex]);

  const liveSnapshot = useMemo(
    () => readLiveChallengeSnapshot(session, board, challenge),
    [session, board, challenge, tick],
  );

  const liveTableData = useMemo(() => {
    const spec = challenge.verification;
    if (spec.kind === 'earth_return_lamp') {
      return {
        inputCols: [spec.switchPortKey],
        outputCols: [spec.lampPortKey],
        rows: [
          {
            inputs: { [spec.switchPortKey]: 0 as const },
            expected: { [spec.lampPortKey]: 0 as const },
          },
          {
            inputs: { [spec.switchPortKey]: 1 as const },
            expected: { [spec.lampPortKey]: 1 as const },
          },
        ],
      };
    }
    if (spec.kind === 'truth_table' && spec.cases.length > 0) {
      return {
        inputCols: Object.keys(spec.cases[0].inputs),
        outputCols: Object.keys(spec.cases[0].expectedOutputs),
        rows: spec.cases.map((c) => ({
          inputs: c.inputs,
          expected: c.expectedOutputs,
        })),
      };
    }
    return null;
  }, [challenge]);

  const hasNext =
    activeChallengeIndex < level.challenges.length - 1 ||
    activeLevelIndex < CAMPAIGN_LEVELS.length - 1;

  const goNext = () => {
    if (activeChallengeIndex < level.challenges.length - 1) {
      useCampaignStore
        .getState()
        .selectLevel(activeLevelIndex, activeChallengeIndex + 1);
    } else {
      useCampaignStore.getState().selectLevel(activeLevelIndex + 1, 0);
    }
    onClose();
  };

  return (
    <>
      {/* Slim 1-Line Floating Goal Pill at Top-Center of Canvas */}
      {!isOpen && (
        <button
          type="button"
          onClick={onOpen}
          title="Click to open Mission Drawer, Truth Table & Hints"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[90%] px-3.5 py-1.5 rounded-full border shadow-sm flex items-center gap-2 text-xs hover:shadow transition-shadow"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: isDone
                ? 'var(--accent-emerald)'
                : liveSnapshot.activeRowIndex >= 0
                  ? liveSnapshot.matchesActiveRow
                    ? 'var(--accent-emerald)'
                    : 'var(--accent-crimson)'
                  : 'var(--accent-amber)',
            }}
          />
          <span className="truncate font-medium">
            <strong className="font-semibold">Goal:</strong> {challenge.subtitle}
          </span>
          {isDone && (
            <span
              className="text-[10px] font-mono-label font-bold px-1.5 py-0.2 rounded shrink-0"
              style={{
                backgroundColor: 'rgba(21, 128, 61, 0.14)',
                color: 'var(--accent-emerald)',
              }}
            >
              SOLVED
            </span>
          )}
        </button>
      )}

      {/* Click-outside backdrop to dismiss right overlay drawer */}
      {isOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/10"
          onClick={onClose}
        />
      )}

      {/* Fixed-Width Right-Hand Overlay Drawer (360px, never crushes canvas!) */}
      {isOpen && (
        <aside
          className="absolute top-0 right-0 bottom-0 z-30 w-[360px] max-w-[92vw] border-l shadow-2xl flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-ink)',
            color: 'var(--text-primary)',
          }}
        >
          {/* Drawer Header */}
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="min-w-0">
              <div
                className="text-[10px] font-mono-label uppercase tracking-wider"
                style={{ color: 'var(--accent-crimson)' }}
              >
                {level.chapterRef}
              </div>
              <h3 className="font-serif-editorial text-base font-semibold truncate">
                {challenge.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Close Drawer (Esc)"
              className="p-1 rounded hover:bg-black/5 shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Vertically Stacked Drawer Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* 1. Brief Chapter Intro & Goal */}
            <section
              className="p-3 rounded-lg border space-y-2"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {level.conceptIntro}
              </p>
              <div
                className="pt-2 border-t text-xs font-semibold"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Goal: {challenge.subtitle}
              </div>

              <div className="flex items-center gap-2 pt-1">
                {isVerifying ? (
                  <button
                    type="button"
                    onClick={onAbortVisualTests}
                    className="flex-1 py-1.5 px-3 rounded-md text-xs font-bold text-white flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: 'var(--accent-amber)' }}
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop Tests</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRunVisualTests}
                    className="flex-1 py-1.5 px-3 rounded-md text-xs font-bold text-white flex items-center justify-center gap-1.5 hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent-crimson)' }}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Automated Tests</span>
                  </button>
                )}

                {isDone && hasNext && (
                  <button
                    type="button"
                    onClick={goNext}
                    className="py-1.5 px-3 rounded-md text-xs font-bold text-white flex items-center gap-1 hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent-emerald)' }}
                  >
                    <span>
                      {activeChallengeIndex < level.challenges.length - 1
                        ? 'Next Part'
                        : `Level ${activeLevelIndex + 2}`}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </section>

            {/* 2. Full-Width Live Interactive Truth Table */}
            {liveTableData && (
              <section
                className="rounded-lg border overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="px-3 py-2 border-b flex items-center justify-between text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span>Live Interactive Truth Table</span>
                  <span
                    className="font-mono-label text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {liveSnapshot.activeRowIndex >= 0
                      ? liveSnapshot.matchesActiveRow
                        ? '✅ Match'
                        : '❌ Mismatch'
                      : 'Live'}
                  </span>
                </div>
                <div className="overflow-x-auto max-h-56 overflow-y-auto">
                  <table className="w-full text-xs font-mono-label text-center border-collapse">
                    <thead>
                      <tr
                        className="border-b"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {liveTableData.inputCols.map((col) => (
                          <th key={col} className="py-1.5 px-2 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                        {liveTableData.outputCols.map((col) => (
                          <th
                            key={col}
                            className="py-1.5 px-2 border-l whitespace-nowrap"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            Expected {col}
                          </th>
                        ))}
                        <th
                          className="py-1.5 px-2 border-l whitespace-nowrap"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          Actual
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {liveTableData.rows.map((row, idx) => {
                        const isActive = idx === liveSnapshot.activeRowIndex;
                        const matches =
                          isActive &&
                          liveTableData.outputCols.every(
                            (k) => liveSnapshot.outputs[k] === row.expected[k],
                          );
                        const actualStr = liveTableData.outputCols
                          .map((c) => liveSnapshot.outputs[c] ?? 0)
                          .join(', ');
                        return (
                          <tr
                            key={idx}
                            className="border-b last:border-b-0"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: isActive
                                ? matches
                                  ? 'rgba(21, 128, 61, 0.14)'
                                  : 'var(--accent-crimson-soft)'
                                : 'transparent',
                            }}
                          >
                            {liveTableData.inputCols.map((col) => (
                              <td key={col} className="py-1.5 px-2">
                                {row.inputs[col]}
                              </td>
                            ))}
                            {liveTableData.outputCols.map((col) => (
                              <td
                                key={col}
                                className="py-1.5 px-2 border-l font-semibold"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                {row.expected[col]}
                              </td>
                            ))}
                            <td
                              className="py-1.5 px-2 border-l font-bold whitespace-nowrap"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              {isActive ? (
                                <span
                                  style={{
                                    color: matches
                                      ? 'var(--accent-emerald)'
                                      : 'var(--accent-crimson)',
                                  }}
                                >
                                  {actualStr} {matches ? '✅' : '❌'}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 3. Full-Width Test Results Panel */}
            {lastVerification && (
              <section
                className="rounded-lg border overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: isVerifying
                    ? 'var(--accent-cobalt)'
                    : lastVerification.passed
                      ? 'var(--accent-emerald)'
                      : 'var(--accent-crimson)',
                }}
              >
                <div
                  className="px-3 py-2 flex flex-col gap-1.5 text-xs font-bold"
                  style={{
                    backgroundColor: isVerifying
                      ? 'rgba(29, 78, 216, 0.1)'
                      : lastVerification.passed
                        ? 'rgba(21, 128, 61, 0.12)'
                        : 'var(--accent-crimson-soft)',
                    color: isVerifying
                      ? 'var(--accent-cobalt)'
                      : lastVerification.passed
                        ? 'var(--accent-emerald)'
                        : 'var(--accent-crimson)',
                  }}
                >
                  <div className="flex items-start gap-2">
                    {lastVerification.passed ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug break-words">
                      {lastVerification.summary}
                    </span>
                  </div>

                  {!isVerifying &&
                    lastVerification.passed &&
                    challenge.suggestPackageModule &&
                    challenge.allowCustomModules && (
                      <button
                        type="button"
                        onClick={() =>
                          onSuggestPackage(
                            challenge.suggestPackageModule!.suggestedName,
                            challenge.suggestPackageModule!.suggestedShortLabel,
                          )
                        }
                        className="self-start px-2.5 py-1 rounded text-white text-[11px] font-semibold flex items-center gap-1"
                        style={{ backgroundColor: 'var(--accent-emerald)' }}
                      >
                        <Package className="w-3 h-3" />
                        <span>
                          Package as {challenge.suggestPackageModule.suggestedShortLabel}
                        </span>
                      </button>
                    )}
                </div>

                <div
                  className="divide-y max-h-56 overflow-y-auto"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {lastVerification.rows.map((row, idx) => (
                    <div
                      key={idx}
                      className="px-3 py-2 text-[11px] font-mono-label space-y-1"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold leading-snug break-words">
                          {row.label}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0"
                          style={{
                            backgroundColor: row.passed
                              ? 'rgba(21, 128, 61, 0.12)'
                              : 'var(--accent-crimson-soft)',
                            color: row.passed
                              ? 'var(--accent-emerald)'
                              : 'var(--accent-crimson)',
                          }}
                        >
                          {row.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>

                      {row.details && (
                        <div
                          className="text-[10.5px] leading-snug break-words"
                          style={{
                            color: row.passed
                              ? 'var(--text-muted)'
                              : 'var(--accent-crimson)',
                          }}
                        >
                          {row.details}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 4. Collapsible 3-Tier Hints Accordion */}
            <section
              className="rounded-lg border overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  const next = !hintsOpen;
                  setHintsOpen(next);
                  if (next && hintsShown === 0) {
                    useCampaignStore.getState().revealNextHint(level.id);
                  }
                }}
                className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-semibold hover:bg-black/5"
                style={{ backgroundColor: 'var(--bg-panel)' }}
              >
                <span className="flex items-center gap-1.5">
                  <Lightbulb
                    className="w-3.5 h-3.5"
                    style={{ color: 'var(--accent-amber)' }}
                  />
                  <span>3-Tier Hints ({hintsShown}/3)</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${hintsOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {hintsOpen && (
                <div className="p-3 space-y-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  {HINT_TIERS.slice(0, Math.max(1, hintsShown)).map((tier) => (
                    <div
                      key={tier.key}
                      className="p-2.5 rounded border text-xs space-y-0.5"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div
                        className="font-mono-label text-[10px] font-bold uppercase"
                        style={{ color: 'var(--accent-amber)' }}
                      >
                        {tier.label} • {tier.sub}
                      </div>
                      <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {level.hints[tier.key]}
                      </p>
                    </div>
                  ))}

                  {hintsShown < 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        useCampaignStore.getState().revealNextHint(level.id)
                      }
                      className="w-full py-1.5 rounded border text-xs font-semibold hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--accent-cobalt)',
                      }}
                    >
                      Reveal {HINT_TIERS[hintsShown].label}
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        </aside>
      )}
    </>
  );
};
