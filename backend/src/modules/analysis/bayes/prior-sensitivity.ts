import { sampleHierarchical, TaskBinomial } from './hierarchical';
import { summarizeEffect } from './posterior-predictive';

export function priorSensitivity(
  tasks: TaskBinomial[],
  base: { probABetter: number; median: number },
  opts: { muAlphaSigma?: number; sigmaScale?: number } = {},
): { deltaProb: number; deltaMedian: number; sensitive: boolean } {
  const wider = sampleHierarchical(tasks, {
    chains: 4, warmup: 2000, draws: 4000, thin: 2,
    priors: { muAlphaSigma: opts.muAlphaSigma ?? 3, sigmaScale: opts.sigmaScale ?? 2 },
  });
  const e = summarizeEffect(wider, 0, 1);
  const deltaProb = Math.abs(e.probABetter - base.probABetter);
  const deltaMedian = Math.abs(e.median - base.median);
  return { deltaProb, deltaMedian, sensitive: deltaProb > 0.05 };
}