export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

export function normalLogPdf(x: number, mu: number, sigma: number): number {
  const z = (x - mu) / sigma;
  return -0.5 * z * z - Math.log(sigma) - 0.9189385332046727;
}

export function halfNormalLogPdf(x: number, sigma: number): number {
  if (x <= 0) return -Infinity;
  return normalLogPdf(x, 0, sigma) + Math.log(2);
}

export function binomialLogPmf(y: number, n: number, p: number): number {
  const logChoose = logGamma(n + 1) - logGamma(y + 1) - logGamma(n - y + 1);
  return binomialLogPmfWithLogChoose(y, n, p, logChoose);
}

export function binomialLogPmfWithLogChoose(y: number, n: number, p: number, logChoose: number): number {
  if (p <= 0) return y === 0 ? 0 : -Infinity;
  if (p >= 1) return y === n ? 0 : -Infinity;
  return logChoose + y * Math.log(p) + (n - y) * Math.log(1 - p);
}

export function logGamma(z: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}