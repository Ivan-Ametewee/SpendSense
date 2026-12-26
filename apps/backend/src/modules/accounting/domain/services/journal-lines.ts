import { ASSET_GROUP_BY_ACCOUNT_TYPE } from '../chart-of-accounts.js';
import { AccountingValidationError } from '../accounting.errors.js';
import type { JournalLineSpec } from '../journal-line.js';
import {
  Currency,
  InvalidCurrencyError,
} from '../value-objects/currency.vo.js';
import { Money } from '../value-objects/money.vo.js';

export interface RawJournalLine {
  ledgerAccountId: string;
  debitAmount?: string | bigint | null;
  creditAmount?: string | bigint | null;
  currency: string;
}

/** The ledger-account facts needed to validate a line. */
export interface LedgerAccountRef {
  id: string;
  currency: string;
  isActive: boolean;
  isSystem: boolean;
  code: string;
}

const GROUP_CODES: ReadonlySet<string> = new Set(
  Object.values(ASSET_GROUP_BY_ACCOUNT_TYPE),
);

const INVALID = Symbol('invalid');

function toMinor(
  value: string | bigint | null | undefined,
): bigint | null | typeof INVALID {
  if (value === undefined || value === null) return null;
  if (typeof value === 'bigint') return value;
  return /^-?\d+$/.test(value) ? BigInt(value) : INVALID;
}

/**
 * Converts raw lines into validated specs: each line has exactly one side
 * with a positive integer amount in minor units and a valid currency.
 */
export function parseJournalLines(
  lines: readonly RawJournalLine[],
): JournalLineSpec[] {
  return lines.map((line, i) => {
    const field = `lines.${i}`;
    const fail = (message: string) =>
      new AccountingValidationError('A journal line is invalid.', [
        { field, message },
      ]);

    const debit = toMinor(line.debitAmount);
    const credit = toMinor(line.creditAmount);
    if (debit === INVALID || credit === INVALID) {
      throw fail('Amounts must be whole minor units.');
    }
    const hasDebit = debit !== null && debit !== 0n;
    const hasCredit = credit !== null && credit !== 0n;
    if (hasDebit === hasCredit) {
      throw fail('Each line needs exactly one of a debit or a credit.');
    }
    const amount = (hasDebit ? debit : credit)!;
    if (amount <= 0n) throw fail('Amounts must be greater than zero.');

    let currency: Currency;
    try {
      currency = Currency.of(line.currency);
    } catch (e) {
      if (e instanceof InvalidCurrencyError) throw fail('Invalid currency.');
      throw e;
    }
    return {
      ledgerAccountId: line.ledgerAccountId,
      side: hasDebit ? 'DEBIT' : 'CREDIT',
      amount: Money.of(amount, currency),
    };
  });
}

/**
 * Checks every line against the user's ledger accounts (already loaded,
 * scoped to the user): it must exist, be active, accept postings and match
 * the line's currency.
 */
export function assertLedgerReferences(
  lines: readonly JournalLineSpec[],
  accounts: readonly LedgerAccountRef[],
): void {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const details = lines.flatMap((line, i) => {
    const field = `lines.${i}.ledgerAccountId`;
    const account = byId.get(line.ledgerAccountId);
    if (!account) return [{ field, message: 'Unknown ledger account.' }];
    if (!account.isActive)
      return [{ field, message: 'Ledger account is inactive.' }];
    if (account.isSystem && GROUP_CODES.has(account.code)) {
      return [{ field, message: 'Group accounts cannot receive postings.' }];
    }
    if (account.currency !== line.amount.currency.code) {
      return [
        { field, message: 'Line currency must match the ledger account.' },
      ];
    }
    return [];
  });
  if (details.length > 0) {
    throw new AccountingValidationError('A journal line is invalid.', details);
  }
}
