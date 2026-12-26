import { createHash } from 'node:crypto';

export interface FingerprintInput {
  currency: string;
  totalLiquidAssets: bigint;
  totalLiabilities: bigint;
  availableFunds: bigint;
  safetyBuffer: bigint;
  accounts: readonly { accountId: string; balance: bigint }[];
  events: readonly {
    eventType: string;
    amount: bigint;
    eventDate: Date;
    status: string;
    confidence: string | null;
    sourceId: string | null;
  }[];
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Fingerprint of the financial data a snapshot captured (its
 * sourceVersion): equal exactly when every captured figure is equal,
 * whatever order rows were read in. The capture time is not part of it.
 */
export function snapshotFingerprint(input: FingerprintInput): string {
  const accounts = input.accounts
    .map((a) => [a.accountId, a.balance.toString()].join('|'))
    .sort(compare);
  const events = input.events
    .map((e) =>
      [
        e.eventType,
        e.amount.toString(),
        e.eventDate.toISOString().slice(0, 10),
        e.status,
        e.confidence ?? '',
        e.sourceId ?? '',
      ].join('|'),
    )
    .sort(compare);
  const canonical = JSON.stringify({
    currency: input.currency,
    totals: [
      input.totalLiquidAssets,
      input.totalLiabilities,
      input.availableFunds,
      input.safetyBuffer,
    ].map(String),
    accounts,
    events,
  });
  return `sha256:${createHash('sha256').update(canonical).digest('hex')}`;
}
