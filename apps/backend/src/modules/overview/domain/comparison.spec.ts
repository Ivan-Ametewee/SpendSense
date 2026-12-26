import { describe, expect, it } from 'vitest';
import { compareTotals } from './comparison.js';

const m = (o: Record<string, bigint>) => new Map(Object.entries(o));

describe('compareTotals', () => {
  it('reports the change and percent change per currency', () => {
    expect(
      compareTotals(m({ GHS: 350_000n }), m({ GHS: 300_000n })).get('GHS'),
    ).toEqual({
      current: 350_000n,
      previous: 300_000n,
      change: 50_000n,
      changePercent: 16.67,
    });
  });

  it('handles decreases and rounding', () => {
    expect(
      compareTotals(m({ GHS: 2n }), m({ GHS: 3n })).get('GHS')?.changePercent,
    ).toBe(-33.33);
    expect(
      compareTotals(m({ GHS: 0n }), m({ GHS: 8n })).get('GHS')?.changePercent,
    ).toBe(-100);
  });

  it('has no percent when the previous period was empty', () => {
    expect(compareTotals(m({ GHS: 500n }), m({})).get('GHS')).toEqual({
      current: 500n,
      previous: 0n,
      change: 500n,
      changePercent: null,
    });
  });

  it('includes currencies present on either side, never mixing them', () => {
    const r = compareTotals(m({ GHS: 1n }), m({ USD: 4n }));
    expect([...r.keys()]).toEqual(['GHS', 'USD']);
    expect(r.get('USD')).toMatchObject({
      current: 0n,
      change: -4n,
      changePercent: -100,
    });
  });
});
