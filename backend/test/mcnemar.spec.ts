import { mcnemarExact, mcnemarMidP } from '../src/modules/analysis/mcnemar';

describe('McNemar', () => {
  it('returns 1 with no discordant pairs', () => {
    expect(mcnemarExact(0, 0)).toBe(1);
    expect(mcnemarMidP(0, 0)).toBe(1);
  });
  it('matches known exact two-sided values', () => {
    expect(mcnemarExact(1, 9)).toBeCloseTo(0.0215, 3);
    expect(mcnemarExact(0, 10)).toBeCloseTo(0.00195, 4);
  });
  it('mid-p is strictly less than exact', () => {
    expect(mcnemarMidP(1, 9)).toBeLessThan(mcnemarExact(1, 9));
  });
  it('is symmetric in b and c', () => {
    expect(mcnemarExact(3, 8)).toBeCloseTo(mcnemarExact(8, 3), 10);
  });
});