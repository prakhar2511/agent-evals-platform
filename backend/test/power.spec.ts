import { mcnemarPower, minDetectablePi } from '../src/modules/analysis/power';

describe('power', () => {
  it('power at pi=0.5 is approximately alpha', () => {
    expect(mcnemarPower(20, 0.5, 0.05)).toBeLessThanOrEqual(0.06);
  });
  it('power increases with true effect', () => {
    expect(mcnemarPower(20, 0.8, 0.05)).toBeGreaterThan(mcnemarPower(20, 0.65, 0.05));
  });
  it('MDE is null for tiny discordant count', () => {
    expect(minDetectablePi(3)).toBeNull();
  });
  it('MDE is defined for usable discordant count', () => {
    const mde = minDetectablePi(20);
    expect(mde).not.toBeNull();
    expect(mde!).toBeGreaterThan(0.5);
  });
});