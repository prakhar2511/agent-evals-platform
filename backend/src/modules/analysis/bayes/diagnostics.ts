export function splitRHat(chains: number[][]): number {
  const m = chains.length;
  if (m < 2) return NaN;
  if (chains.some((c) => c.length < 4 || c.some((x) => !Number.isFinite(x)))) return NaN;
  const n = Math.floor(Math.min(...chains.map((c) => c.length)) / 2);
  if (n < 2) return NaN;
  const split = chains.map((c) => [c.slice(0, n), c.slice(c.length - n)]).flat();
  const means = split.map((c) => c.reduce((a, b) => a + b, 0) / n);
  const grand = means.reduce((a, b) => a + b, 0) / split.length;
  const B = (n / (split.length - 1)) * means.reduce((a, m) => a + (m - grand) ** 2, 0);
  const W = split.reduce((acc, c) => {
    const mu = c.reduce((a, b) => a + b, 0) / n;
    return acc + c.reduce((a, x) => a + (x - mu) ** 2, 0) / (n - 1);
  }, 0) / split.length;
  if (W === 0) return NaN;
  const varHat = ((n - 1) / n) * W + B / n;
  return Math.sqrt(varHat / W);
}

export function ess(chain: number[]): number {
  const n = chain.length;
  if (n < 1 || chain.some((x) => !Number.isFinite(x))) return NaN;
  if (n === 1) return 1;
  const mean = chain.reduce((a, b) => a + b, 0) / n;
  const v = chain.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  if (v === 0) return 1;
  let rhoSum = 0;
  for (let lag = 1; lag < Math.min(200, n - 1); lag++) {
    let r = 0;
    for (let i = 0; i < n - lag; i++) r += (chain[i] - mean) * (chain[i + lag] - mean);
    r /= (n - lag) * v;
    if (r <= 0) break;
    rhoSum += r;
  }
  return Math.max(1, n / (1 + 2 * rhoSum));
}

export function hdi(samples: number[], level = 0.95): { lower: number; upper: number } {
  if (!Number.isFinite(level) || level <= 0 || level >= 1) {
    throw new Error('HDI level must be a finite probability strictly between 0 and 1');
  }
  if (samples.length === 0 || samples.some((x) => !Number.isFinite(x))) {
    throw new Error('HDI requires at least one finite sample');
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const n = sorted.length;
  const k = Math.ceil(level * n) - 1;
  let best = { lower: sorted[0], upper: sorted[n - 1], width: Infinity };
  for (let i = 0; i + k < n; i++) {
    const w = sorted[i + k] - sorted[i];
    if (w < best.width) best = { lower: sorted[i], upper: sorted[i + k], width: w };
  }
  return { lower: best.lower, upper: best.upper };
}

export function parameterDiagnostics(chainDraws: number[][]): { rHat: number; ess: number } {
  const rHat = splitRHat(chainDraws);
  const totalEss = chainDraws.reduce((acc, c) => acc + ess(c), 0);
  return { rHat, ess: totalEss };
}