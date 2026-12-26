/**
 * Amounts kept apart by currency: GH₵ and US$ are never added together
 * (no exchange rates are involved anywhere in the overview).
 */
export type CurrencyTotals = ReadonlyMap<string, bigint>;

/** Sums amounts per currency; currencies are returned in code order. */
export function sumByCurrency(
  items: Iterable<{ currency: string; amount: bigint }>,
): CurrencyTotals {
  const totals = new Map<string, bigint>();
  for (const { currency, amount } of items) {
    totals.set(currency, (totals.get(currency) ?? 0n) + amount);
  }
  return new Map([...totals].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** `a - b` per currency; a currency missing on one side counts as zero. */
export function subtractByCurrency(
  a: CurrencyTotals,
  b: CurrencyTotals,
): CurrencyTotals {
  return sumByCurrency([
    ...[...a].map(([currency, amount]) => ({ currency, amount })),
    ...[...b].map(([currency, amount]) => ({ currency, amount: -amount })),
  ]);
}
