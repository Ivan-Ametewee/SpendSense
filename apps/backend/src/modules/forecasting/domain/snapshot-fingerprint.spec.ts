import { describe, expect, it } from 'vitest';
import {
  snapshotFingerprint,
  type FingerprintInput,
} from './snapshot-fingerprint.js';

const base: FingerprintInput = {
  currency: 'GHS',
  totalLiquidAssets: 250_000n,
  totalLiabilities: 0n,
  availableFunds: 100_000n,
  safetyBuffer: 0n,
  accounts: [
    { accountId: 'a', balance: 200_000n },
    { accountId: 'b', balance: 50_000n },
  ],
  events: [
    {
      eventType: 'COMMITMENT',
      amount: 150_000n,
      eventDate: new Date('2027-01-01'),
      status: 'EXPECTED',
      confidence: null,
      sourceId: 's1',
    },
  ],
};

describe('snapshotFingerprint', () => {
  it('is stable and independent of row order', () => {
    const a = snapshotFingerprint(base);
    expect(a).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(
      snapshotFingerprint({ ...base, accounts: [...base.accounts].reverse() }),
    ).toBe(a);
  });

  it('changes when any captured figure changes', () => {
    const a = snapshotFingerprint(base);
    expect(
      snapshotFingerprint({
        ...base,
        accounts: [base.accounts[0], { accountId: 'b', balance: 1n }],
      }),
    ).not.toBe(a);
    expect(snapshotFingerprint({ ...base, events: [] })).not.toBe(a);
    expect(snapshotFingerprint({ ...base, safetyBuffer: 1n })).not.toBe(a);
  });
});
