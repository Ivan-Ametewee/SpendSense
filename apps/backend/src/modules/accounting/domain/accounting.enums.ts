/**
 * Accounting domain enums. Values mirror the database enums (see the
 * compile-time check in accounting.enums.spec.ts) so domain code does not
 * depend on the Prisma client.
 */
export const LedgerAccountType = {
  ASSET: 'ASSET',
  LIABILITY: 'LIABILITY',
  EQUITY: 'EQUITY',
  INCOME: 'INCOME',
  EXPENSE: 'EXPENSE',
} as const;
export type LedgerAccountType =
  (typeof LedgerAccountType)[keyof typeof LedgerAccountType];

/** The side of a journal line; also an account's normal balance. */
export const EntrySide = {
  DEBIT: 'DEBIT',
  CREDIT: 'CREDIT',
} as const;
export type EntrySide = (typeof EntrySide)[keyof typeof EntrySide];

export const JournalEntryStatus = {
  DRAFT: 'DRAFT',
  POSTED: 'POSTED',
  REVERSED: 'REVERSED',
} as const;
export type JournalEntryStatus =
  (typeof JournalEntryStatus)[keyof typeof JournalEntryStatus];

/** Normal balance of each account type (debit-normal vs credit-normal). */
export const NORMAL_BALANCE: Record<LedgerAccountType, EntrySide> = {
  ASSET: EntrySide.DEBIT,
  EXPENSE: EntrySide.DEBIT,
  LIABILITY: EntrySide.CREDIT,
  EQUITY: EntrySide.CREDIT,
  INCOME: EntrySide.CREDIT,
};
