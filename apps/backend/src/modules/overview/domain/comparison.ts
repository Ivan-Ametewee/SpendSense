import type { CurrencyTotals } from './currency-totals.js';

export interface Comparison {
  current: bigint;
  previous: bigint;
  /** current - previous. */
  change: bigint;
  /** Percent change, 2 decimals; null when there is nothing to compare with. */
  changePercent: number | null;
}

/** Compares two periods' totals per currency (missing = zero). */
export function compareTotals(
  current: CurrencyTotals,
  previous: CurrencyTotals,
): Map<string, Comparison> {
  const currencies = [
    ...new Set([...current.keys(), ...previous.keys()]),
  ].sort();
  return new Map(
    currencies.map((c) => {
      const now = current.get(c) ?? 0n;
      const before = previous.get(c) ?? 0n;
      return [c, compare(now, before)] as const;
    }),
  );
}

function compare(current: bigint, previous: bigint): Comparison {
  const change = current - previous;
  return {
    current,
    previous,
    change,
    changePercent: previous === 0n ? null : percent(change, previous),
  };
}

/** change / base as a percentage rounded half away from zero to 2 dp. */
function percent(change: bigint, base: bigint): number {
  const abs = (n: bigint) => (n < 0n ? -n : n);
  const scaled = (abs(change) * 20000n) / abs(base); // basis points * 2
  const rounded = (scaled + 1n) / 2n;
  const sign = change < 0n !== base < 0n ? -1 : 1;
  return (sign * Number(rounded)) / 100;
}
