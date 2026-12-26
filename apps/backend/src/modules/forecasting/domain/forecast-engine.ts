import type {
  ConfidenceLevel,
  FinancialEventStatus,
  ForecastEventType,
} from '../../../generated/prisma/enums.js';
import type { ForecastHorizon, ForecastInput } from './forecast-input.js';

const DAY_MS = 86_400_000;

/**
 * The projected days (Task 5.3.1): `horizonDays` consecutive UTC calendar
 * days starting on `startDate` (today), so a 30-day forecast ends on day 29.
 */
export function forecastDays(startDate: Date, horizonDays: number): Date[] {
  const start = Math.floor(startDate.getTime() / DAY_MS) * DAY_MS;
  return Array.from(
    { length: horizonDays },
    (_, i) => new Date(start + i * DAY_MS),
  );
}

/**
 * The forecast's opening balance (Task 5.3.2): the sum of the actual
 * liquid account balances captured in the snapshot. It must match the
 * snapshot's recorded total, or the snapshot is inconsistent.
 */
export function openingBalance(snapshot: {
  totalLiquidAssets: bigint;
  accounts: readonly { balance: bigint }[];
}): bigint {
  const sum = snapshot.accounts.reduce((n, a) => n + a.balance, 0n);
  if (sum !== snapshot.totalLiquidAssets) {
    throw new Error(
      `Snapshot accounts (${sum}) do not add up to its liquid total (${snapshot.totalLiquidAssets})`,
    );
  }
  return sum;
}

const INFLOW_TYPES: ReadonlySet<ForecastEventType> = new Set([
  'CONFIRMED_INCOME',
  'EXPECTED_INCOME',
]);

/** Builds the engine input from a snapshot: nothing else is read. */
export function forecastInputFromSnapshot(
  snapshot: {
    currency: string;
    totalLiquidAssets: bigint;
    accounts: readonly { balance: bigint }[];
    events: readonly {
      eventType: ForecastEventType;
      amount: bigint;
      currency: string;
      eventDate: Date;
      status: FinancialEventStatus;
      confidence: ConfidenceLevel | null;
      sourceId: string | null;
    }[];
  },
  startDate: Date,
  horizonDays: ForecastHorizon,
): ForecastInput {
  return {
    currency: snapshot.currency,
    startDate: forecastDays(startDate, 1)[0],
    horizonDays,
    openingBalance: openingBalance(snapshot),
    events: snapshot.events.map((e) => ({
      type: e.eventType,
      direction: INFLOW_TYPES.has(e.eventType) ? 'INFLOW' : 'OUTFLOW',
      amount: e.amount,
      currency: e.currency,
      date: e.eventDate,
      status: e.status,
      confidence: e.confidence,
      sourceId: e.sourceId,
      description: e.eventType,
    })),
  };
}
