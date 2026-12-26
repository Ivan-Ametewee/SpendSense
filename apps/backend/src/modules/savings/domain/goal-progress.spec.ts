import { describe, expect, it } from 'vitest';
import { goalProgress } from './goal-progress.js';

describe('goalProgress', () => {
  it('starts at zero', () => {
    expect(goalProgress(2_000_000n, 0n)).toEqual({
      savedAmount: 0n,
      remainingAmount: 2_000_000n,
      percentComplete: 0,
      achieved: false,
    });
  });

  it('rounds the percentage down so 99.9% is not shown as done', () => {
    expect(goalProgress(1000n, 999n)).toMatchObject({
      percentComplete: 99,
      achieved: false,
    });
    expect(goalProgress(3n, 1n).percentComplete).toBe(33);
  });

  it('is achieved at the target, and caps beyond it', () => {
    expect(goalProgress(1000n, 1000n)).toMatchObject({
      percentComplete: 100,
      remainingAmount: 0n,
      achieved: true,
    });
    expect(goalProgress(1000n, 2500n)).toMatchObject({
      savedAmount: 2500n,
      percentComplete: 100,
      remainingAmount: 0n,
      achieved: true,
    });
  });

  it('works beyond Number precision', () => {
    const target = 900_000_000_000_000_000n;
    expect(goalProgress(target, target / 2n).percentComplete).toBe(50);
  });

  it('rejects impossible inputs', () => {
    expect(() => goalProgress(0n, 0n)).toThrow(RangeError);
    expect(() => goalProgress(10n, -1n)).toThrow(RangeError);
  });
});
