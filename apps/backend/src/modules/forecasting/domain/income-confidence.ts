import type {
  ConfidenceLevel,
  FinancialEventStatus,
} from '../../../generated/prisma/enums.js';

/**
 * What each confidence level means for expected income (Task 5.4.1).
 * The user picks one when recording expected income (default MEDIUM).
 */
export const INCOME_CONFIDENCE: Record<ConfidenceLevel, string> = {
  HIGH: 'Arrives reliably on a known date, such as a regular salary.',
  MEDIUM:
    'Likely, but the amount or date may vary, such as regular freelance work.',
  LOW: 'Possible but uncertain, such as an unconfirmed payment or a hoped-for job.',
};

const LEVELS: readonly ConfidenceLevel[] = ['LOW', 'MEDIUM', 'HIGH'];

/**
 * How much a forecast may rely on an expected income, given its state:
 * - CONFIRMED by the user (e.g. payer confirmed it): HIGH;
 * - DELAYED: one level below what the user stated;
 * - OVERDUE, or its date has passed without receipt: LOW;
 * - otherwise: as stated (LOW when not stated).
 */
export function effectiveConfidence(
  income: {
    status: FinancialEventStatus;
    confidence: ConfidenceLevel | null;
    date: Date;
  },
  today: Date,
): ConfidenceLevel {
  const stated = income.confidence ?? 'LOW';
  if (income.status === 'OVERDUE' || income.date < today) return 'LOW';
  if (income.status === 'CONFIRMED') return 'HIGH';
  if (income.status === 'DELAYED') {
    return LEVELS[Math.max(0, LEVELS.indexOf(stated) - 1)];
  }
  return stated;
}
