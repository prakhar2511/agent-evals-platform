import type { ComparisonResult, ScoringType, TraceEvent, Usage } from '@evals/types';

export interface TaskRecord {
  id: string;
  name: string;
  instruction: string;
  category: string;
  difficulty: string;
  scoringType: ScoringType;
  scoringConfig: Record<string, unknown>;
  timeoutSeconds: number;
  taskDir: string | null;
  createdAt: string;
}

export interface ConfigRecord {
  id: string;
  name: string;
  version: number;
  model: string;
  provider: string;
  toolsets: string[];
  skills: string[];
  memoryEnabled: boolean;
  terminalBackend: string;
  extra: Record<string, unknown>;
  createdAt: string;
}

export interface ExperimentRecord {
  id: string;
  name: string;
  taskIds: string[];
  configIds: string[];
  repetitionsPerTask: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  totalCostUsd: number | null;
  createdAt: string;
}

export interface ComparisonRecord extends ComparisonResult {
  id: string;
  configAId: string;
  configBId: string;
}

export interface RunRecord {
  id: string;
  experimentId: string;
  repetitionIndex: number;
  status: string;
  score: number | null;
  latencyMs: number | null;
  errorMessage: string | null;
  traceDegraded: boolean;
  tracePayload: TraceEvent[] | null;
  scorerOutput: unknown;
  usage: Usage | null;
  startedAt: string;
  finishedAt: string | null;
  task: { name: string };
  config: { name: string; version?: number };
}
