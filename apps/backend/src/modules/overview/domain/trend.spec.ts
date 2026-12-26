import { describe, expect, it } from 'vitest';
import { trend } from './trend.js';

describe('trend', () => {
  it('rising spending is UP with its fitted change per bucket', () => {
    expect(trend([100_000n, 120_000n, 140_000n, 160_000n])).toEqual({
      direction: 'UP',
      averagePerBucket: 130_000n,
      changePerBucket: 20_000n,
    });
  });

  it('falling spending is DOWN', () => {
    expect(trend([300n, 200n, 100n]).direction).toBe('DOWN');
  });

  it('small wobbles around the average are FLAT', () => {
    expect(trend([100_000n, 101_000n, 99_500n, 100_500n]).direction).toBe(
      'FLAT',
    );
    expect(trend([0n, 0n, 0n]).direction).toBe('FLAT');
  });

  it('one spike does not dominate a long series', () => {
    expect(
      trend([100n, 100n, 100n, 100n, 100n, 100n, 100n, 104n]).direction,
    ).toBe('FLAT');
  });

  it('needs at least three buckets', () => {
    expect(trend([5n, 500n])).toEqual({
      direction: 'INSUFFICIENT_DATA',
      averagePerBucket: 253n,
      changePerBucket: 0n,
    });
    expect(trend([]).direction).toBe('INSUFFICIENT_DATA');
  });
});
