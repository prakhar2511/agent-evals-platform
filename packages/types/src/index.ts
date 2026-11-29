export type ScoringType = 'DETERMINISTIC' | 'JUDGE';
export type RunStatus = 'PASSED' | 'FAILED' | 'ABSTAINED' | 'ERROR';
export type Verdict = 'A_BETTER' | 'B_BETTER' | 'EQUIVALENT' | 'INCONCLUSIVE' | 'DATA_INSUFFICIENT';
export type ScaleConflict = 'none' | 'log_odds_only' | 'probability_only' | 'opposite_directions';

export interface AgentConfigDto {
  id: string; name: string; version: number;
  model: string; provider: string; toolsets: string[]; skills: string[];
  memoryEnabled: boolean; terminalBackend: string;
}

export interface GradeResult { pass: boolean; score: number; details: Record<string, unknown>; }

export interface Usage {
  inputTokens: number; outputTokens: number;
  cacheReadTokens: number; cacheWriteTokens: number;
  hermesEstimatedCostUsd: number | null;
  computedCostUsd: number | null;
  costMismatch: boolean;
}

export type TraceEvent =
  | { kind: 'llm_call'; at: number; model: string; tokensIn: number; tokensOut: number }
  | { kind: 'tool_call'; at: number; tool: string; args: unknown }
  | { kind: 'tool_result'; at: number; tool: string; result: unknown; ok: boolean }
  | { kind: 'message'; at: number; role: 'user' | 'assistant'; text: string }
  | { kind: 'final'; at: number; text: string };

export interface TaskEvidence {
  taskId: string;
  aPasses: number; aValid: number;
  bPasses: number; bValid: number;
}

export interface ReliabilityPoint { k: number; median: number; hdiLower: number; hdiUpper: number; }

export interface VerdictDetail {
  posteriorMedian: number;
  hdiLower: number; hdiUpper: number; hdiLevel: number;
  probABetter: number; probWithinRope: number;
  probabilityScaleA: number; probabilityScaleB: number;
  probabilityDifference: number;
  probabilityDiffHdiLower: number; probabilityDiffHdiUpper: number;
  ropeLogOdds: [number, number]; ropeProbability: [number, number];
  scaleConflict: ScaleConflict;
  rHatAlphaA: number; rHatAlphaB: number; rHatDelta: number;
  rHatMuAlpha: number; rHatSigmaAlpha: number; rHatSigmaDelta: number;
  essAlphaA: number; essAlphaB: number; essDelta: number;
  essMuAlpha: number; essSigmaAlpha: number; essSigmaDelta: number;
  acceptance: Record<string, number>;
  ppcOutsideCount: number; ppcTotalCount: number; ppcMisspecified: boolean;
  priorSensitivityDelta: number | null; priorSensitive: boolean;
  mcnemarMidP: number; mcnemarExact: number; permutationP: number;
  bootstrapLower: number; bootstrapUpper: number;
  frequentistBayesianConflict: boolean;
  effectiveTasks: number; excludedTasks: number;
  discordant: number; minDetectablePi: number | null;
  reliabilityA: ReliabilityPoint[]; reliabilityB: ReliabilityPoint[];
  reason?: string;
}

export interface ComparisonResult {
  metricName: string;
  valueA: number; valueB: number; difference: number;
  ciLower: number; ciUpper: number;
  pValueMid: number; pValueExact: number; pPermutation: number;
  correctedP: number | null;
  verdict: Verdict;
  detail: VerdictDetail;
}