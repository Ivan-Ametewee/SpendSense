export interface ComparableResult {
  scenarioId: string;
  snapshotId: string;
  horizonDays: number;
}

/**
 * Scenarios are comparable only when their results share one baseline:
 * the same snapshot and horizon (spec §17.7). Returns what differs, or
 * nothing when they are comparable.
 */
export function baselineDifferences(
  results: readonly ComparableResult[],
): { field: string; message: string }[] {
  const differences: { field: string; message: string }[] = [];
  const describe = (pick: (r: ComparableResult) => string | number) =>
    results.map((r) => `${r.scenarioId}: ${pick(r)}`).join('; ');
  if (new Set(results.map((r) => r.snapshotId)).size > 1) {
    differences.push({
      field: 'snapshotId',
      message: `The scenarios use different snapshots (${describe((r) => r.snapshotId)}). Recalculate them on a fresh snapshot first.`,
    });
  }
  if (new Set(results.map((r) => r.horizonDays)).size > 1) {
    differences.push({
      field: 'horizonDays',
      message: `The scenarios use different horizons (${describe((r) => r.horizonDays)}).`,
    });
  }
  return differences;
}
