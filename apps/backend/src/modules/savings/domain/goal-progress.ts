/** A goal's progress, derived from what has actually been saved. */
export interface GoalProgress {
  /** Minor units saved so far. */
  savedAmount: bigint;
  /** Minor units still to save (never negative). */
  remainingAmount: bigint;
  /** Whole percent, rounded down and capped at 100. */
  percentComplete: number;
  achieved: boolean;
}

export function goalProgress(target: bigint, saved: bigint): GoalProgress {
  if (target <= 0n) throw new RangeError('target must be positive');
  if (saved < 0n) throw new RangeError('saved must not be negative');
  const percent = (saved * 100n) / target;
  return {
    savedAmount: saved,
    remainingAmount: saved >= target ? 0n : target - saved,
    percentComplete: Number(percent > 100n ? 100n : percent),
    achieved: saved >= target,
  };
}
