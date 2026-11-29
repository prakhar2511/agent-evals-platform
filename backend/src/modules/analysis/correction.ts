export function holmBonferroni(pValues: number[], alpha = 0.05): { adjusted: number[]; rejected: boolean[] } {
  const order = pValues.map((p, i) => ({ p, i })).sort((x, y) => x.p - y.p);
  const m = pValues.length;
  const adjusted = new Array<number>(m).fill(1);
  const rejected = new Array<boolean>(m).fill(false);
  let runningAdjusted = 0;
  for (let k = 0; k < m; k++) {
    const { p, i } = order[k];
    runningAdjusted = Math.max(runningAdjusted, Math.min(1, p * (m - k)));
    adjusted[i] = runningAdjusted;
    rejected[i] = adjusted[i] <= alpha;
  }
  return { adjusted, rejected };
}