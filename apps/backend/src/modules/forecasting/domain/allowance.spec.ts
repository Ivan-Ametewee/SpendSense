import { describe, expect, it } from 'vitest';
import { discretionaryFunds } from './allowance.js';

describe('discretionaryFunds (5.5.1)', () => {
  it('is the lowest projected balance above the safety buffer', () => {
    expect(
      discretionaryFunds({ lowestProjectedBalance: 50_000n }, 20_000n),
    ).toBe(30_000n);
  });

  it('is zero when the forecast already reaches the buffer or a shortfall', () => {
    expect(
      discretionaryFunds({ lowestProjectedBalance: 20_000n }, 20_000n),
    ).toBe(0n);
    expect(discretionaryFunds({ lowestProjectedBalance: -5_000n }, 0n)).toBe(
      0n,
    );
  });
});
