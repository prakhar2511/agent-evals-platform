import { Rng } from './bayes/rng';

export function bootstrapDiff(
  perTask: { a: number; b: number }[],
  alpha = 0.05,
  iterations = 10_000,
  seed = 20260502,
): { point: number; lower: number; upper: number } {
  const T = perTask.length;
  if (T === 0 || iterations < 1 || alpha <= 0 || alpha >= 1) {
    throw new Error('bootstrap requires tasks, iterations, and alpha in valid ranges');
  }
  const rng = new Rng(seed);
  const point = perTask.reduce((s, x) => s + (x.a - x.b), 0) / T;
  const samples = new Array<number>(iterations);
  for (let it = 0; it < iterations; it++) {
    let s = 0;
    for (let i = 0; i < T; i++) {
      const idx = Math.floor(rng.next() * T);
      s += perTask[idx].a - perTask[idx].b;
    }
    samples[it] = s / T;
  }
  samples.sort((x, y) => x - y);
  const lo = Math.max(0, Math.floor(iterations * (alpha / 2)) - 1);
  const hi = Math.min(iterations - 1, Math.ceil(iterations * (1 - alpha / 2)));
  return { point, lower: samples[lo], upper: samples[hi] };
}

export function signFlipPermutation(diffs: number[], iterations = 10_000, seed = 20260503): number {
  if (diffs.length === 0 || iterations < 1) {
    throw new Error('permutation test requires paired differences and iterations');
  }
  const observed = Math.abs(diffs.reduce((s, x) => s + x, 0) / diffs.length);
  if (diffs.length <= 20) {
    const total = 2 ** diffs.length;
    let extreme = 0;
    for (let mask = 0; mask < total; mask++) {
      let sum = 0;
      for (let i = 0; i < diffs.length; i++) {
        sum += (mask & (2 ** i)) === 0 ? diffs[i] : -diffs[i];
      }
      if (Math.abs(sum / diffs.length) >= observed) extreme++;
    }
    return extreme / total;
  }
  const rng = new Rng(seed);
  let extreme = 0;
  for (let i = 0; i < iterations; i++) {
    let s = 0;
    for (const d of diffs) s += rng.next() < 0.5 ? d : -d;
    if (Math.abs(s / diffs.length) >= observed) extreme++;
  }
  return (extreme + 1) / (iterations + 1);
}