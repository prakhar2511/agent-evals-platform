import { AnalysisService } from '../src/modules/analysis/analysis.service';
import * as diagnostics from '../src/modules/analysis/bayes/diagnostics';
import * as hierarchical from '../src/modules/analysis/bayes/hierarchical';

describe('analysis convergence gate', () => {
  afterEach(() => jest.restoreAllMocks());

  it('rejects a non-finite task diagnostic even when all other diagnostics pass', () => {
    const draws = [[0, 0], [1, 1], [0, 0], [1, 1]];
    const taskDraws = draws.map(() => Array(10).fill(0));
    jest.spyOn(hierarchical, 'sampleHierarchical').mockReturnValue({
      alpha: [], delta: [], alphaByChain: [draws, draws], deltaByChain: [taskDraws, taskDraws],
      muAlphaByChain: [[], []], sigmaAlphaByChain: [[], []], sigmaDeltaByChain: [[], []],
      muAlpha: [], sigmaAlpha: [], sigmaDelta: [],
      acceptance: { alpha: 0, delta: 0, logSigmaDelta: 0 },
      configIds: [], taskIds: [], drawCount: 0, chainCount: 2,
    });
    const diagnostic = jest.spyOn(diagnostics, 'parameterDiagnostics')
      .mockReturnValue({ rHat: 1, ess: 500 });
    for (let i = 0; i < 5; i++) diagnostic.mockReturnValueOnce({ rHat: 1, ess: 500 });
    diagnostic.mockReturnValueOnce({ rHat: NaN, ess: 500 });

    const evidence = Array.from({ length: 10 }, (_, i) => ({
      taskId: `t${i}`, aPasses: 1, aValid: 1, bPasses: 1, bValid: 1,
    }));
    const result = new AnalysisService().compare(evidence, 1);
    expect(result.verdict).toBe('DATA_INSUFFICIENT');
    expect(result.detail.reason).toBe('convergence_failure');
  });
});
