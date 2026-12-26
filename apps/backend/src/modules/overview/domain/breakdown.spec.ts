import { describe, expect, it } from 'vitest';
import { withPercentages } from './breakdown.js';

const row = (name: string, amount: bigint) => ({
  categoryId: name,
  name,
  amount,
});

describe('withPercentages', () => {
  it('matches the spec example', () => {
    const r = withPercentages([
      row('Food', 100_000n),
      row('Transport', 50_000n),
      row('Rent', 200_000n),
    ]);
    expect(r.total).toBe(350_000n);
    expect(r.categories.map((c) => c.percentage)).toEqual([
      28.57, 14.29, 57.14,
    ]);
  });

  it('a single category is 100%', () => {
    expect(withPercentages([row('Food', 3n)]).categories[0].percentage).toBe(
      100,
    );
  });

  it('is empty with no rows', () => {
    expect(withPercentages([])).toEqual({ total: 0n, categories: [] });
  });
});
