import * as Db from '../../../generated/prisma/enums.js';
import {
  EntrySide,
  JournalEntryStatus,
  LedgerAccountType,
  NORMAL_BALANCE,
} from './accounting.enums.js';

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
// Compile-time: domain enums must equal the database enums.
const checks: [
  Same<LedgerAccountType, Db.LedgerAccountType>,
  Same<EntrySide, Db.NormalBalance>,
  Same<JournalEntryStatus, Db.JournalEntryStatus>,
] = [true, true, true];

describe('accounting enums', () => {
  it('match the database enums', () => {
    expect(checks).toEqual([true, true, true]);
    expect(Object.values(LedgerAccountType).sort()).toEqual(
      Object.values(Db.LedgerAccountType).sort(),
    );
    expect(Object.values(EntrySide).sort()).toEqual(
      Object.values(Db.NormalBalance).sort(),
    );
    expect(Object.values(JournalEntryStatus).sort()).toEqual(
      Object.values(Db.JournalEntryStatus).sort(),
    );
  });

  it('assigns debit-normal to assets/expenses and credit-normal to the rest', () => {
    expect(NORMAL_BALANCE).toEqual({
      ASSET: 'DEBIT',
      EXPENSE: 'DEBIT',
      LIABILITY: 'CREDIT',
      EQUITY: 'CREDIT',
      INCOME: 'CREDIT',
    });
  });
});
