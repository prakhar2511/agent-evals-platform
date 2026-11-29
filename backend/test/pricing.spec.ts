import { totalEstimatedCost } from '../src/modules/analysis/pricing';

describe('experiment cost estimates', () => {
  it('sums known run costs, including zero-cost runs', () => {
    expect(totalEstimatedCost([{ computedCostUsd: 0 }, { computedCostUsd: 0.25 }])).toBe(0.25);
  });

  it('does not present a partial or unavailable estimate as a total', () => {
    expect(totalEstimatedCost([])).toBeNull();
    expect(totalEstimatedCost([{ computedCostUsd: 0.25 }, { computedCostUsd: null }])).toBeNull();
    expect(totalEstimatedCost([null])).toBeNull();
  });
});
