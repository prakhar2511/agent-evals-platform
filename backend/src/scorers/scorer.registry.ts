import { Injectable } from '@nestjs/common';
import type { GradeResult } from '@evals/types';
import { DeterministicScorer } from './deterministic.scorer';
import { JudgeScorer } from './judge.scorer';

export interface ScorerInput {
  taskId: string;
  scoringConfig: Record<string, unknown>;
  workdir: string;
  finalText: string;
}

@Injectable()
export class ScorerRegistry {
  constructor(private readonly det: DeterministicScorer, private readonly judge: JudgeScorer) {}

  async score(scoringType: 'DETERMINISTIC' | 'JUDGE', input: ScorerInput): Promise<GradeResult & { raw: unknown }> {
    return scoringType === 'DETERMINISTIC' ? this.det.score(input) : this.judge.score(input);
  }
}