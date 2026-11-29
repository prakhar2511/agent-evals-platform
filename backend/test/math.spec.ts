import { binomialLogPmf, binomialLogPmfWithLogChoose, logGamma } from '../src/modules/analysis/bayes/math';
import { ess, hdi, splitRHat, parameterDiagnostics } from '../src/modules/analysis/bayes/diagnostics';

describe('cached binomial likelihood', () => {
  it('matches the regular PMF for interior probabilities and boundary outcomes', () => {
    for (const [passes, valid, probability] of [
      [0, 0, 0.5],
      [0, 8, 0.2],
      [3, 8, 0.4],
      [8, 8, 0.8],
    ]) {
      const logChoose = logGamma(valid + 1) - logGamma(passes + 1) - logGamma(valid - passes + 1);
      expect(binomialLogPmfWithLogChoose(passes, valid, probability, logChoose))
        .toBeCloseTo(binomialLogPmf(passes, valid, probability), 12);
    }

    expect(binomialLogPmfWithLogChoose(0, 3, 0, 0)).toBe(0);
    expect(binomialLogPmfWithLogChoose(3, 3, 1, 0)).toBe(0);
    expect(binomialLogPmfWithLogChoose(1, 3, 0, 0)).toBe(-Infinity);
  });
});

describe('Bayesian diagnostics edge cases', () => {
  it('fails closed for identical or differently stuck constant chains', () => {
    expect(splitRHat([[1, 1, 1, 1], [1, 1, 1, 1]])).toBeNaN();
    expect(splitRHat([[1, 1, 1, 1], [2, 2, 2, 2]])).toBeNaN();
    expect(ess([1, 1, 1, 1])).toBe(1);
    expect(parameterDiagnostics([[1, 1, 1, 1], [1, 1, 1, 1]])).toEqual({
      rHat: NaN,
      ess: 2,
    });
  });

  it('rejects short or invalid R-hat and HDI inputs', () => {
    expect(splitRHat([[1, 2], [1, 2]])).toBeNaN();
    expect(() => hdi([1, 2, 3], 1)).toThrow('HDI level');
    expect(() => hdi([], 0.95)).toThrow('finite sample');
  });

  it('uses the smallest interval containing the requested fraction of draws', () => {
    expect(hdi(Array.from({ length: 20 }, (_, i) => i), 0.95)).toEqual({ lower: 0, upper: 18 });
  });
});
