export function passAtK(n: number, c: number, k: number): number {
  let fail = 1;
  for (let i = 0; i < k; i++) fail *= (n - c - i) / (n - i);
  return 1 - fail;
}

export function passHatK(n: number, c: number, k: number): number {
  let ok = 1;
  for (let i = 0; i < k; i++) ok *= (c - i) / (n - i);
  return ok;
}

export function wilson(p: number, n: number, z = 1.96) {
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / d;
  return { lower: Math.max(0, centre - half), upper: Math.min(1, centre + half) };
}