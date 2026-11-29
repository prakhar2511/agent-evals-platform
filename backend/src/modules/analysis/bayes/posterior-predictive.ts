import { sigmoid } from './math';
import { Rng } from './rng';
import { hdi } from './diagnostics';
import type { HierarchicalPosterior } from './hierarchical';

export interface EffectSummary {
  median: number; hdiLower: number; hdiUpper: number;
  probABetter: number; probWithinRope: number;
  probabilityScaleA: number; probabilityScaleB: number;
  probabilityDifference: number;
  probabilityDiffHdiLower: number; probabilityDiffHdiUpper: number;
}

export interface ReliabilitySummary { k: number; median: number; hdiLower: number; hdiUpper: number; }

function quantile(sorted: number[], probability: number): number {
  const index = Math.max(0, Math.min(sorted.length - 1, Math.round(probability * (sorted.length - 1))));
  return sorted[index];
}

export function summarizeEffect(
  post: HierarchicalPosterior, a: number, b: number,
  rope: [number, number] = [-0.1, 0.1], hdiLevel = 0.95,
): EffectSummary {
  const diffs: number[] = [];
  const pDiffs: number[] = [];
  const pA: number[] = [];
  const pB: number[] = [];
  for (let s = 0; s < post.drawCount; s++) {
    diffs.push(post.alpha[s][a] - post.alpha[s][b]);
    const deltas = post.delta[s];
    let aSum = 0, bSum = 0;
    for (const d of deltas) {
      aSum += sigmoid(post.alpha[s][a] - d);
      bSum += sigmoid(post.alpha[s][b] - d);
    }
    const aRate = aSum / deltas.length;
    const bRate = bSum / deltas.length;
    pA.push(aRate); pB.push(bRate); pDiffs.push(aRate - bRate);
  }
  const logHdi = hdi(diffs, hdiLevel);
  const probHdi = hdi(pDiffs, hdiLevel);
  const n = diffs.length;
  return {
    median: [...diffs].sort((x, y) => x - y)[Math.floor(n / 2)],
    hdiLower: logHdi.lower, hdiUpper: logHdi.upper,
    probABetter: diffs.filter((d) => d > 0).length / n,
    probWithinRope: diffs.filter((d) => d >= rope[0] && d <= rope[1]).length / n,
    probabilityScaleA: pA.reduce((x, y) => x + y, 0) / n,
    probabilityScaleB: pB.reduce((x, y) => x + y, 0) / n,
    probabilityDifference: pDiffs.reduce((x, y) => x + y, 0) / n,
    probabilityDiffHdiLower: probHdi.lower,
    probabilityDiffHdiUpper: probHdi.upper,
  };
}

export function posteriorPredictivePassK(
  post: HierarchicalPosterior, configIndex: number, K: number,
  hdiLevel = 0.95,
): ReliabilitySummary[] {
  if (!Number.isInteger(K) || K < 1) throw new Error('posterior predictive K must be a positive integer');
  if (!Number.isInteger(configIndex) || configIndex < 0) {
    throw new Error('posterior predictive configuration index must be a non-negative integer');
  }
  if (post.alpha.some((draw) => configIndex >= draw.length)) {
    throw new Error('posterior predictive configuration index is out of bounds');
  }
  const perDraw: number[][] = Array.from({ length: K }, () => []);
  for (let s = 0; s < post.drawCount; s++) {
    const alphas = post.alpha[s][configIndex];
    const deltas = post.delta[s];
    for (let k = 1; k <= K; k++) {
      let sum = 0;
      for (const d of deltas) {
        const p = sigmoid(alphas - d);
        sum += p ** k;
      }
      perDraw[k - 1].push(sum / deltas.length);
    }
  }
  return perDraw.map((draws, i) => {
    const h = hdi(draws, hdiLevel);
    const sorted = [...draws].sort((a, b) => a - b);
    return { k: i + 1, median: sorted[Math.floor(sorted.length / 2)], hdiLower: h.lower, hdiUpper: h.upper };
  });
}

export function posteriorPredictiveCheck(
  post: HierarchicalPosterior,
  tasks: Array<{ taskId: string; counts: Array<{ passes: number; valid: number }> }>,
  seed = 777,
): { outsideCount: number; totalCount: number; misspecified: boolean } {
  const rng = new Rng(seed);
  let outside = 0, total = 0;
  for (let j = 0; j < tasks.length; j++) {
    for (let c = 0; c < tasks[j].counts.length; c++) {
      const { passes, valid } = tasks[j].counts[c];
      if (valid === 0) continue;
      const sims: number[] = [];
      for (let s = 0; s < post.drawCount; s++) {
        const p = sigmoid(post.alpha[s][c] - post.delta[s][j]);
        let y = 0;
        for (let r = 0; r < valid; r++) if (rng.next() < p) y++;
        sims.push(y);
      }
      sims.sort((a, b) => a - b);
      const lo = quantile(sims, 0.025);
      const hi = quantile(sims, 0.975);
      total++;
      if (passes < lo || passes > hi) outside++;
    }
  }
  return { outsideCount: outside, totalCount: total, misspecified: total > 0 && outside / total > 0.1 };
}