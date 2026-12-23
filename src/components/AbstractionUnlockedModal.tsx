import React from 'react';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { useCampaignStore } from '../store/useCampaignStore';
import { ArrowRight, Sparkles, X } from 'lucide-react';

function SymbolIcon({ badge }: { badge: string }) {
  return (
    <div
      className="px-3 py-2 rounded-lg border-2 flex items-center justify-center font-mono-label text-xs font-bold shadow-sm"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--accent-crimson)',
        color: 'var(--accent-crimson)',
      }}
    >
      {badge}
    </div>
  );
}

export const AbstractionUnlockedModal: React.FC = () => {
  const celebratingId = useCampaignStore((s) => s.celebratingRewardLevelId);
  const activeLevelIndex = useCampaignStore((s) => s.activeLevelIndex);
  const dismiss = useCampaignStore((s) => s.dismissRewardModal);

  if (!celebratingId) return null;
  const levelIdx = CAMPAIGN_LEVELS.findIndex((l) => l.id === celebratingId);
  const level = CAMPAIGN_LEVELS[levelIdx];
  const reward = level?.unlockReward;
  if (!level || !reward) return null;

  const hasNext = levelIdx >= 0 && levelIdx < CAMPAIGN_LEVELS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4">
      <div
        className="w-full max-w-lg rounded-xl border-2 shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--accent-crimson)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--accent-crimson-soft)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5" style={{ color: 'var(--accent-crimson)' }} />
            <span
              className="text-xs font-mono-label font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-crimson)' }}
            >
              Abstraction Unlocked!
            </span>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="p-1 rounded hover:opacity-75"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <h2 className="font-serif-editorial text-xl font-semibold">
            {reward.headline}
          </h2>

          {/* Physical -> Abstract Visual Transition Card */}
          <div
            className="p-4 rounded-lg border flex flex-col items-center gap-3 text-center"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div
              className="font-mono-label text-xs font-semibold px-3 py-1 rounded border"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {reward.transformationLabel}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap justify-center">
              {reward.symbolBadges.map((badge) => (
                <SymbolIcon key={badge} badge={badge} />
              ))}
            </div>
          </div>

          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {reward.takeaway}
          </p>
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-end gap-2.5"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={dismiss}
            className="px-3.5 py-1.5 rounded-md border text-xs font-medium hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            Inspect Board
          </button>
          {hasNext && (
            <button
              type="button"
              onClick={() => {
                dismiss();
                useCampaignStore
                  .getState()
                  .selectLevel(Math.max(levelIdx + 1, activeLevelIndex + 1), 0);
              }}
              className="px-4 py-1.5 rounded-md text-xs font-bold text-white flex items-center gap-1.5 hover:opacity-90"
              style={{ backgroundColor: 'var(--accent-emerald)' }}
            >
              <span>Continue to Level {levelIdx + 2}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
