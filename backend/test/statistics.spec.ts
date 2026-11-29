import { bootstrapDiff, signFlipPermutation } from '../src/modules/analysis/bootstrap';
import { holmBonferroni } from '../src/modules/analysis/correction';
import { sampleHierarchical } from '../src/modules/analysis/bayes/hierarchical';
import { AnalysisService } from '../src/modules/analysis/analysis.service';
import { summarizeEffect, posteriorPredictiveCheck, posteriorPredictivePassK } from '../src/modules/analysis/bayes/posterior-predictive';
import type { HierarchicalPosterior } from '../src/modules/analysis/bayes/hierarchical';

describe('reproducible statistical diagnostics', () => {
  it('returns the same bootstrap interval for the same input', () => {
    const data = [{ a: 1, b: 0 }, { a: 0, b: 1 }, { a: 1, b: 1 }];
    expect(bootstrapDiff(data)).toEqual(bootstrapDiff(data));
  });

  describe('simulation calibration of paired hierarchical comparisons', () => {
    it('keeps a heterogeneous null inconclusive and detects known effects in both directions', () => {
      const rates = [2, 3, 4, 5, 6, 7];
      const nullEvidence = Array.from({ length: 24 }, (_, i) => {
        const passes = rates[i % rates.length];
        return { taskId: `null-${i}`, aPasses: passes, aValid: 10, bPasses: passes, bValid: 10 };
      });
      const positiveEvidence = Array.from({ length: 24 }, (_, i) => {
        const bPasses = rates[i % rates.length];
        return { taskId: `positive-${i}`, aPasses: bPasses + 2, aValid: 10, bPasses, bValid: 10 };
      });
      const analysis = new AnalysisService();
      const nullResult = analysis.compare(nullEvidence, 5, { skipPriorSensitivity: true });
      const positiveResult = analysis.compare(positiveEvidence, 5, { skipPriorSensitivity: true });
      const negativeEvidence = positiveEvidence.map(({ aPasses, aValid, bPasses, bValid, ...task }) => ({
        ...task, aPasses: bPasses, aValid: bValid, bPasses: aPasses, bValid: aValid,
      }));
      const negativeResult = analysis.compare(negativeEvidence, 5, { skipPriorSensitivity: true });

      expect(nullResult.verdict).toBe('INCONCLUSIVE');
      expect(nullResult.detail.hdiLower).toBeLessThan(0);
      expect(nullResult.detail.hdiUpper).toBeGreaterThan(0);
      expect(nullResult.detail.reason).toBeUndefined();
      expect(positiveResult.verdict).toBe('A_BETTER');
      expect(positiveResult.detail.hdiLower).toBeGreaterThan(0);
      expect(positiveResult.detail.probABetter).toBeGreaterThan(0.99);
      expect(positiveResult.detail.essSigmaDelta).toBeGreaterThanOrEqual(400);
      expect(negativeResult.verdict).toBe('B_BETTER');
      expect(negativeResult.detail.hdiUpper).toBeLessThan(0);
      expect(negativeResult.detail.probABetter).toBeLessThan(0.01);
      expect(negativeResult.detail.essSigmaDelta).toBeGreaterThanOrEqual(400);
    });
  });

  it('enumerates exact sign flips for small paired samples', () => {
    expect(signFlipPermutation([1, 1, 1])).toBe(0.25);
  });

  it('keeps Holm adjusted p-values monotone in sorted order', () => {
    const result = holmBonferroni([0.03, 0.04, 0.9]);
    expect(result.adjusted).toEqual([0.09, 0.09, 0.9]);
  });

  it('rejects a Holm-adjusted p-value on the alpha boundary', () => {
    expect(holmBonferroni([0.05]).rejected).toEqual([true]);
  });

  it('samples reproducibly and retains hierarchy diagnostics by chain', () => {
    const tasks = Array.from({ length: 10 }, (_, i) => ({
      taskId: `task-${i}`,
      counts: [
        { passes: i < 7 ? 3 : 1, valid: 3 },
        { passes: i < 5 ? 3 : 0, valid: 3 },
      ],
    }));
    const options = { chains: 2, warmup: 20, draws: 30, thin: 1, seed: 17 };
    const first = sampleHierarchical(tasks, options);
    const second = sampleHierarchical(tasks, options);

    expect(first.alpha).toEqual(second.alpha);
    expect(first.delta).toEqual(second.delta);
    expect(first.drawCount).toBe(60);
    expect(first.muAlphaByChain).toHaveLength(2);
    expect(first.sigmaAlphaByChain[0]).toHaveLength(30);
  });

  it('rejects invalid sampler options', () => {
    expect(() => sampleHierarchical(
      [{ taskId: 'task', counts: [{ passes: 1, valid: 1 }, { passes: 0, valid: 1 }] }],
      { chains: 0 },
    )).toThrow('sampler options');
  });

  it('handles separated outcomes without producing a sign-reversed effect', () => {
    const tasks = Array.from({ length: 12 }, (_, i) => ({
      taskId: `separated-${i}`,
      counts: [
        { passes: i % 2 === 0 ? 5 : 5, valid: 5 },
        { passes: i % 2 === 0 ? 0 : 0, valid: 5 },
      ],
    }));
    const post = sampleHierarchical(tasks, { chains: 2, warmup: 100, draws: 100, thin: 1, seed: 1234 });
    const effect = summarizeEffect(post, 0, 1);
    expect(effect.median).toBeGreaterThan(0);
    expect(effect.probABetter).toBeGreaterThan(0.95);
  });

  it('produces a finite posterior predictive check for synthetic draws', () => {
    const post: HierarchicalPosterior = {
      alpha: [[0, 0]],
      delta: [[0]],
      alphaByChain: [[[0, 0]]],
      deltaByChain: [[[0]]],
      muAlphaByChain: [[0]],
      sigmaAlphaByChain: [[1]],
      sigmaDeltaByChain: [[1]],
      muAlpha: [0],
      sigmaAlpha: [1],
      sigmaDelta: [1],
      acceptance: { alpha: 1, delta: 1, logSigmaDelta: 1 },
      configIds: [], taskIds: ['t'],
      drawCount: 1,
      chainCount: 1,
    };
    const check = posteriorPredictiveCheck(post, [{
      taskId: 't',
      counts: [{ passes: 2, valid: 4 }, { passes: 2, valid: 4 }],
    }]);
    expect(check.totalCount).toBe(2);
    expect(Number.isFinite(check.outsideCount)).toBe(true);
    expect(() => posteriorPredictivePassK(post, 0, 0)).toThrow('positive integer');
    expect(() => posteriorPredictivePassK(post, 2, 5)).toThrow('out of bounds');
  });
});
