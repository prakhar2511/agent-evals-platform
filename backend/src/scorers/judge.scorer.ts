import { Injectable } from '@nestjs/common';
import type { GradeResult } from '@evals/types';
import type { ScorerInput } from './scorer.registry';

@Injectable()
export class JudgeScorer {
  async score(input: ScorerInput): Promise<GradeResult & { raw: unknown }> {
    const cfg = input.scoringConfig as { calibrationKappa?: number; threshold?: number };
    if (cfg.calibrationKappa == null || cfg.calibrationKappa < 0.6) {
      return {
        pass: false, score: 0,
        details: { error: 'judge_not_calibrated', calibrationKappa: cfg.calibrationKappa ?? null },
        raw: null,
      };
    }
    return { pass: false, score: 0, details: { error: 'judge_scorer_not_wired_in_demo' }, raw: null };
  }
}