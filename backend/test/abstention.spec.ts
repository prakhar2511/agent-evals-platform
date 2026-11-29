import { AnalysisService } from '../src/modules/analysis/analysis.service';

describe('abstention handling', () => {
  const svc = new AnalysisService();

  it('excludes tasks with zero valid reps on either side', () => {
    const evidence = Array.from({ length: 12 }, (_, i) => ({
      taskId: `t${i}`,
      aPasses: i === 0 ? 0 : 5, aValid: i === 0 ? 0 : 5,
      bPasses: 5, bValid: 5,
    }));
    const r = svc.compare(evidence, 5);
    expect(r.detail.excludedTasks).toBe(1);
    expect(r.detail.effectiveTasks).toBe(11);
  });

  it('treats partial-abstention tasks as paired using their valid reps', () => {
    const evidence = Array.from({ length: 12 }, (_, i) => ({
      taskId: `t${i}`,
      aPasses: i === 0 ? 4 : 5, aValid: i === 0 ? 4 : 5,
      bPasses: 5, bValid: 5,
    }));
    const r = svc.compare(evidence, 5);
    expect(r.detail.excludedTasks).toBe(0);
    expect(r.detail.effectiveTasks).toBe(12);
  });

  it('returns DATA_INSUFFICIENT below ten paired tasks', () => {
    const evidence = Array.from({ length: 9 }, (_, i) => ({
      taskId: `t${i}`,
      aPasses: 5, aValid: 5, bPasses: 4, bValid: 5,
    }));
    expect(svc.compare(evidence, 5).verdict).toBe('DATA_INSUFFICIENT');
  });
});