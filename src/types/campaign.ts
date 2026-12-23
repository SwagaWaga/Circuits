import { Bit, BoardState, PrimitiveKind } from './circuit';

export interface TruthTableCase {
  label?: string;
  inputs: Record<string, Bit>;
  expectedOutputs: Record<string, Bit>;
  settleTicks?: number;
}

export interface SequenceStep {
  label: string;
  inputs: Record<string, Bit>;
  ticks: number;
  expectedOutputs?: Record<string, Bit>;
  expectOscillation?: {
    portKey: string;
    minTransitions: number;
  };
}

export interface UnlockReward {
  unlockedKinds: PrimitiveKind[];
  unlocksCustomModules?: boolean;
  headline: string;
  transformationLabel: string;
  takeaway: string;
  symbolBadges: string[];
}

export interface TieredHints {
  concept: string;
  structure: string;
  blueprint: string;
}

export interface CampaignChapter {
  id: string;
  number: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  chapterRef: string;
}

export interface LevelChallenge {
  id: string;
  title: string;
  subtitle: string;
  allowedPrimitives: PrimitiveKind[];
  allowCustomModules: boolean;
  starterBoard: BoardState;
  verification:
    | {
        kind: 'truth_table';
        cases: TruthTableCase[];
        settleTicks: number;
      }
    | {
        kind: 'sequence';
        steps: SequenceStep[];
      }
    | {
        kind: 'earth_return_lamp';
        switchPortKey: string;
        lampPortKey: string;
      }
    | {
        kind: 'binary_counter';
        clkPortKey: string;
        bitPortKeys: string[];
        settleTicks: number;
        pulseHoldTicks: number;
      };
  suggestPackageModule?: {
    suggestedName: string;
    suggestedShortLabel: string;
  };
}

export interface CampaignLevel {
  number: number;
  chapterNumber: 1 | 2 | 3 | 4;
  id: string;
  title: string;
  chapterRef: string;
  conceptIntro: string;
  hints: TieredHints;
  challenges: LevelChallenge[];
  unlockReward?: UnlockReward;
  unlocksText: string;
}

export interface VerificationRowResult {
  label: string;
  inputs: Record<string, Bit>;
  expected: Record<string, Bit>;
  actual: Record<string, Bit>;
  passed: boolean;
  details?: string;
}

export interface VerificationResult {
  passed: boolean;
  summary: string;
  rows: VerificationRowResult[];
  errors: string[];
}
