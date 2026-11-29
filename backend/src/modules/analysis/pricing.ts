const TABLE: Record<string, { input: number; output: number; cacheRead?: number; cacheWrite?: number }> = {
  'anthropic/claude-sonnet-4': { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  'anthropic/claude-haiku-4.5': { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1 },
  'openai/gpt-4.1': { input: 2, output: 8 },
  'openai/gpt-4.1-mini': { input: 0.4, output: 1.6 },
};

export function computeCost(
  model: string,
  u: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number },
): number | null {
  const p = TABLE[model];
  if (!p) return null;
  const input = (u.inputTokens / 1e6) * p.input;
  const output = (u.outputTokens / 1e6) * p.output;
  const cacheRead = (u.cacheReadTokens / 1e6) * (p.cacheRead ?? p.input);
  const cacheWrite = (u.cacheWriteTokens / 1e6) * (p.cacheWrite ?? p.input);
  return input + output + cacheRead + cacheWrite;
}

export function totalEstimatedCost(usages: unknown[]): number | null {
  if (usages.length === 0) return null;
  let total = 0;
  for (const usage of usages) {
    if (usage === null || typeof usage !== 'object' || Array.isArray(usage)) return null;
    const cost = 'computedCostUsd' in usage ? usage.computedCostUsd : null;
    if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) return null;
    total += cost;
  }
  return total;
}