import { logChoose, mcnemarExact } from './mcnemar';

export function binomPmf(k: number, n: number, p: number): number {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

export function mcnemarPower(n: number, pi: number, alpha = 0.05): number {
  if (n === 0) return 0;
  let power = 0;
  for (let k = 0; k <= n; k++) {
    if (mcnemarExact(k, n - k) < alpha) power += binomPmf(k, n, pi);
  }
  return power;
}

export function minDetectablePi(n: number, alpha = 0.05, targetPower = 0.8): number | null {
  for (let pi = 0.5; pi <= 0.995; pi += 0.005) {
    if (mcnemarPower(n, pi, alpha) >= targetPower) return Math.round(pi * 1000) / 1000;
  }
  return null;
}