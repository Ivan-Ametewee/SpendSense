/** One category's share of a total. */
export interface CategoryShare {
  categoryId: string | null;
  name: string;
  amount: bigint;
  /** Presentation only: percent of the total, 2 dp. */
  percentage: number;
}

/**
 * Each category's percentage of the total (amounts stay exact; percentages
 * are rounded half up to 2 dp, so they may not add to exactly 100).
 */
export function withPercentages(
  rows: readonly { categoryId: string | null; name: string; amount: bigint }[],
): { total: bigint; categories: CategoryShare[] } {
  const total = rows.reduce((n, r) => n + r.amount, 0n);
  return {
    total,
    categories: rows.map((r) => ({
      categoryId: r.categoryId,
      name: r.name,
      amount: r.amount,
      percentage:
        total <= 0n ? 0 : Number(((r.amount * 20000n) / total + 1n) / 2n) / 100,
    })),
  };
}
