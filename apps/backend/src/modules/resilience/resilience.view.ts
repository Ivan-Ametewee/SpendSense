interface StoredResilience {
  id: string;
  currency: string;
  explanationData: unknown;
  calculatedAt: Date;
}

export interface IndicatorDetail {
  status: string;
  value: number | null;
  formula: string;
  reason: string | null;
}

interface ExplanationData {
  indicators: Record<string, IndicatorDetail>;
  availableLiquidFunds: string | null;
  safetyBuffer: string;
  recommendations: { indicator: string; message: string }[];
}

/**
 * A resilience assessment as in api-specification.md §19.1: headline
 * indicators (months for emergency savings, a status for the others; null
 * or UNAVAILABLE when they cannot be calculated) plus the details behind
 * each.
 */
export function toResilienceView(r: StoredResilience) {
  const d = r.explanationData as ExplanationData;
  const i = d.indicators;
  return {
    resilienceId: r.id,
    currency: r.currency,
    indicators: {
      emergencyFundCoverageMonths:
        i.emergencyFundCoverageMonths.status === 'UNAVAILABLE'
          ? null
          : i.emergencyFundCoverageMonths.value,
      upcomingObligationCoverage: i.upcomingObligationCoverage.status,
      incomeReliability: i.incomeReliability.status,
      debtPressure: i.debtPressure.status,
      cashFlowStability: i.cashFlowStability.status,
    },
    details: i,
    availableLiquidFunds: d.availableLiquidFunds,
    safetyBuffer: d.safetyBuffer,
    recommendations: d.recommendations,
    calculatedAt: r.calculatedAt,
  };
}
