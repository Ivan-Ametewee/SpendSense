interface StoredAssessment {
  id: string;
  snapshotId: string | null;
  purchaseAmount: bigint;
  currency: string;
  projectedPostPurchaseBalance: bigint;
  safetyBuffer: bigint;
  lowestProjectedBalance: bigint;
  status: string;
  assessmentData: unknown;
  calculatedAt: Date;
}

interface AssessmentData {
  description: string | null;
  purchaseDate: string;
  horizonDays: number;
  currentAvailableFunds: string;
  lowestBalanceDate: string;
  nextCriticalObligation: {
    name: string;
    amount: string;
    dueDate: string;
  } | null;
  uncoveredObligations: unknown[];
  assumptions: unknown;
  explanations: string[];
}

/** An assessment as in api-specification.md §18.1. */
export function toAssessmentView(a: StoredAssessment) {
  const d = a.assessmentData as AssessmentData;
  const next = d.nextCriticalObligation;
  return {
    assessmentId: a.id,
    status: a.status,
    currency: a.currency,
    purchaseAmount: a.purchaseAmount.toString(),
    description: d.description,
    purchaseDate: d.purchaseDate,
    horizonDays: d.horizonDays,
    currentAvailableFunds: d.currentAvailableFunds,
    projectedPostPurchaseBalance: a.projectedPostPurchaseBalance.toString(),
    lowestProjectedBalance: a.lowestProjectedBalance.toString(),
    lowestBalanceDate: d.lowestBalanceDate,
    safetyBuffer: a.safetyBuffer.toString(),
    safetyBufferBreached: a.lowestProjectedBalance < a.safetyBuffer,
    nextCriticalObligation: next
      ? { name: next.name, amount: next.amount, dueDate: next.dueDate }
      : null,
    uncoveredObligations: d.uncoveredObligations,
    explanations: d.explanations,
    assumptions: d.assumptions,
    snapshotId: a.snapshotId,
    calculatedAt: a.calculatedAt,
  };
}
