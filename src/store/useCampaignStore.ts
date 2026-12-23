import { create } from 'zustand';
import { CAMPAIGN_LEVELS } from '../data/levels';
import { BoardState } from '../types/circuit';
import { CustomModuleDefinition } from '../types/module';
import { LevelChallenge, VerificationResult } from '../types/campaign';
import { verifyChallenge } from '../engine/verifier';

const PROGRESS_KEY = 'code_game_campaign_progress_v2';
const SAVED_BOARDS_KEY = 'code_game_campaign_boards_v2';
const UNLOCK_ALL_KEY = 'code_game_campaign_unlock_all_v1';

function loadCompleted(): string[] {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch {
    // ignore
  }
  return [];
}

function loadSavedBoards(): Record<string, BoardState> {
  try {
    const raw = localStorage.getItem(SAVED_BOARDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function loadUnlockAll(): boolean {
  try {
    return localStorage.getItem(UNLOCK_ALL_KEY) === 'true';
  } catch {
    return false;
  }
}

interface CampaignStoreState {
  activeLevelIndex: number;
  activeChallengeIndex: number;
  completedChallengeIds: string[];
  savedBoards: Record<string, BoardState>;
  lastVerification: VerificationResult | null;
  isVerifying: boolean;
  revealedHintsByLevel: Record<string, number>;
  unlockAllLevels: boolean;
  celebratingRewardLevelId: string | null;

  isLevelCompleted: (levelIdx: number) => boolean;
  isLevelUnlocked: (levelIdx: number) => boolean;
  setUnlockAllLevels: (unlockAll: boolean) => void;
  dismissRewardModal: () => void;

  selectLevel: (levelIdx: number, challengeIdx?: number) => void;
  saveChallengeBoard: (challengeId: string, board: BoardState) => void;
  clearChallengeBoard: (challengeId: string) => void;
  setVerifying: (verifying: boolean) => void;
  setVerificationProgress: (result: VerificationResult) => void;
  recordVerificationFinal: (challengeId: string, result: VerificationResult) => void;
  runChallengeVerify: (
    board: BoardState,
    challenge: LevelChallenge,
    registry: Record<string, CustomModuleDefinition>,
  ) => VerificationResult;
  clearVerification: () => void;
  revealNextHint: (levelId: string) => void;
}

export const useCampaignStore = create<CampaignStoreState>((set, get) => ({
  activeLevelIndex: 0,
  activeChallengeIndex: 0,
  completedChallengeIds: loadCompleted(),
  savedBoards: loadSavedBoards(),
  lastVerification: null,
  isVerifying: false,
  revealedHintsByLevel: {},
  unlockAllLevels: loadUnlockAll(),
  celebratingRewardLevelId: null,

  isLevelCompleted: (levelIdx) => {
    const lvl = CAMPAIGN_LEVELS[levelIdx];
    if (!lvl) return false;
    const done = get().completedChallengeIds;
    return lvl.challenges.every((c) => done.includes(c.id));
  },

  isLevelUnlocked: (levelIdx) => {
    if (levelIdx <= 0 || get().unlockAllLevels) return true;
    return get().isLevelCompleted(levelIdx - 1);
  },

  setUnlockAllLevels: (unlockAll) => {
    try {
      localStorage.setItem(UNLOCK_ALL_KEY, String(unlockAll));
    } catch {
      // ignore
    }
    set({ unlockAllLevels: unlockAll });
  },

  dismissRewardModal: () => set({ celebratingRewardLevelId: null }),

  selectLevel: (levelIdx, challengeIdx = 0) => {
    if (!get().isLevelUnlocked(levelIdx)) return;
    set({
      activeLevelIndex: levelIdx,
      activeChallengeIndex: challengeIdx,
      lastVerification: null,
      isVerifying: false,
      celebratingRewardLevelId: null,
    });
  },

  saveChallengeBoard: (challengeId, board) =>
    set((state) => {
      const next = { ...state.savedBoards, [challengeId]: board };
      try {
        localStorage.setItem(SAVED_BOARDS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return { savedBoards: next };
    }),

  clearChallengeBoard: (challengeId) =>
    set((state) => {
      const next = { ...state.savedBoards };
      delete next[challengeId];
      try {
        localStorage.setItem(SAVED_BOARDS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return { savedBoards: next, lastVerification: null };
    }),

  setVerifying: (isVerifying) => set({ isVerifying }),

  setVerificationProgress: (result) => set({ lastVerification: result }),

  recordVerificationFinal: (challengeId, result) =>
    set((state) => {
      const prevDone = state.completedChallengeIds;
      const wasChallengeAlreadyDone = prevDone.includes(challengeId);
      let completed = prevDone;
      if (result.passed && !wasChallengeAlreadyDone) {
        completed = [...prevDone, challengeId];
        try {
          localStorage.setItem(PROGRESS_KEY, JSON.stringify(completed));
        } catch {
          // ignore
        }
      }

      // Trigger "Abstraction Unlocked!" modal the first time all parts of a milestone level pass
      let rewardLevelId = state.celebratingRewardLevelId;
      if (result.passed && !wasChallengeAlreadyDone) {
        const lvl = CAMPAIGN_LEVELS.find((l) =>
          l.challenges.some((c) => c.id === challengeId),
        );
        if (
          lvl &&
          lvl.unlockReward &&
          lvl.challenges.every((c) => completed.includes(c.id))
        ) {
          rewardLevelId = lvl.id;
        }
      }

      return {
        lastVerification: result,
        completedChallengeIds: completed,
        isVerifying: false,
        celebratingRewardLevelId: rewardLevelId,
      };
    }),

  runChallengeVerify: (board, challenge, registry) => {
    const result = verifyChallenge(board, challenge, registry);
    get().recordVerificationFinal(challenge.id, result);
    return result;
  },

  clearVerification: () => set({ lastVerification: null, isVerifying: false }),

  revealNextHint: (levelId) =>
    set((state) => ({
      revealedHintsByLevel: {
        ...state.revealedHintsByLevel,
        [levelId]: Math.min(3, (state.revealedHintsByLevel[levelId] ?? 0) + 1),
      },
    })),
}));
