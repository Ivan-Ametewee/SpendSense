import { ConfigService } from '@nestjs/config';
import { AppException } from '../../src/common/exceptions/app.exception.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { JournalService } from '../../src/modules/accounting/application/services/journal.service.js';
import {
  createTransaction,
  createUser,
  setupLedger,
  withRollback,
  type Tx,
} from './db-helpers.js';

const prisma = new PrismaService(new ConfigService(process.env));
const journal = new JournalService(prisma);
afterAll(() => prisma.$disconnect());

type Ledger = Awaited<ReturnType<typeof setupLedger>>;

const expenseEntry = (l: Ledger, debit = '2550', credit = '2550') => ({
  description: 'Lunch',
  entryDate: new Date('2026-12-26T12:30:00Z'),
  currency: 'GHS',
  lines: [
    { ledgerAccountId: l.expenses.id, debitAmount: debit, currency: 'GHS' },
    { ledgerAccountId: l.cash.id, creditAmount: credit, currency: 'GHS' },
  ],
});

async function postedTotal(tx: Tx, ledgerAccountId: string) {
  const r = await tx.journalLine.aggregate({
    where: { ledgerAccountId, journalEntry: { status: 'POSTED' } },
    _sum: { debitAmount: true, creditAmount: true },
  });
  return (r._sum.debitAmount ?? 0n) - (r._sum.creditAmount ?? 0n);
}

async function rejection(p: Promise<unknown>) {
  const e = await p.catch((x: unknown) => x);
  expect(e).toBeInstanceOf(AppException);
  return e as AppException;
}

describe('JournalService.createDraft', () => {
  it('stores a valid entry as a draft with its lines', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const entry = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      expect(entry).toMatchObject({ status: 'DRAFT', postedAt: null });
      expect(entry.lines).toHaveLength(2);
      expect(
        entry.lines.find((x) => x.ledgerAccountId === l.expenses.id)
          ?.debitAmount,
      ).toBe(2550n);
    }));

  it('does not affect balances while in draft', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      expect(await postedTotal(tx, l.cash.id)).toBe(0n);
      expect(await postedTotal(tx, l.expenses.id)).toBe(0n);
    }));

  it('rejects an unbalanced entry (422 ACCOUNTING_VALIDATION_FAILED)', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const e = await rejection(
        journal.createDraft(
          l.user.id,
          l.transaction.id,
          expenseEntry(l, '2550', '2500'),
          tx,
        ),
      );
      expect(e.code).toBe('ACCOUNTING_VALIDATION_FAILED');
      expect(e.getStatus()).toBe(422);
    }));

  it("rejects lines on another user's ledger account", () =>
    withRollback(prisma, async (tx) => {
      const mine = await setupLedger(tx);
      const theirs = await setupLedger(tx);
      const input = expenseEntry(mine);
      input.lines[1]!.ledgerAccountId = theirs.cash.id;
      const e = await rejection(
        journal.createDraft(mine.user.id, mine.transaction.id, input, tx),
      );
      expect(e.code).toBe('ACCOUNTING_VALIDATION_FAILED');
    }));

  it("refuses to attach an entry to another user's transaction", () =>
    withRollback(prisma, async (tx) => {
      const mine = await setupLedger(tx);
      const other = await createUser(tx);
      const theirTransaction = await createTransaction(tx, other.id);
      const e = await rejection(
        journal.createDraft(
          mine.user.id,
          theirTransaction.id,
          expenseEntry(mine),
          tx,
        ),
      );
      expect(e.code).toBe('RESOURCE_NOT_FOUND');
    }));
});
