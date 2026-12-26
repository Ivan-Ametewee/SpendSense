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

describe('JournalService.post', () => {
  it('posts a valid draft and its effect appears in posted totals', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      const posted = await journal.post(l.user.id, draft.id, tx);
      expect(posted.status).toBe('POSTED');
      expect(posted.postedAt).toBeInstanceOf(Date);
      expect(await postedTotal(tx, l.expenses.id)).toBe(2550n);
      expect(await postedTotal(tx, l.cash.id)).toBe(-2550n);
    }));

  it('refuses to post an invalid entry (e.g. lines tampered into imbalance)', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      await tx.journalLine.updateMany({
        where: { journalEntryId: draft.id, ledgerAccountId: l.cash.id },
        data: { creditAmount: 1n },
      });
      const e = await rejection(journal.post(l.user.id, draft.id, tx));
      expect(e.code).toBe('ACCOUNTING_VALIDATION_FAILED');
      const still = await tx.journalEntry.findUniqueOrThrow({
        where: { id: draft.id },
      });
      expect(still.status).toBe('DRAFT');
    }));

  it('refuses to post twice', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      await journal.post(l.user.id, draft.id, tx);
      const e = await rejection(journal.post(l.user.id, draft.id, tx));
      expect(e.code).toBe('TRANSACTION_ALREADY_POSTED');
    }));

  it("cannot post another user's entry", () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const other = await createUser(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      const e = await rejection(journal.post(other.id, draft.id, tx));
      expect(e.code).toBe('RESOURCE_NOT_FOUND');
    }));
});

describe('JournalService.updateDraft', () => {
  it('replaces the content of a draft', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      const updated = await journal.updateDraft(
        l.user.id,
        draft.id,
        { ...expenseEntry(l, '9000', '9000'), description: 'Dinner' },
        tx,
      );
      expect(updated.description).toBe('Dinner');
      expect(updated.lines.map((x) => x.debitAmount + x.creditAmount)).toEqual([
        9000n,
        9000n,
      ]);
    }));

  it('cannot modify a posted entry', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      await journal.post(l.user.id, draft.id, tx);
      const e = await rejection(
        journal.updateDraft(l.user.id, draft.id, expenseEntry(l, '1', '1'), tx),
      );
      expect(e.code).toBe('TRANSACTION_ALREADY_POSTED');
      expect(await postedTotal(tx, l.expenses.id)).toBe(2550n);
    }));

  it("cannot modify another user's draft", () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const other = await setupLedger(tx);
      const draft = await journal.createDraft(
        l.user.id,
        l.transaction.id,
        expenseEntry(l),
        tx,
      );
      const e = await rejection(
        journal.updateDraft(other.user.id, draft.id, expenseEntry(other), tx),
      );
      expect(e.code).toBe('RESOURCE_NOT_FOUND');
    }));
});

describe('JournalService.reverse', () => {
  async function postedExpense(tx: Tx) {
    const l = await setupLedger(tx);
    const draft = await journal.createDraft(
      l.user.id,
      l.transaction.id,
      expenseEntry(l),
      tx,
    );
    const entry = await journal.post(l.user.id, draft.id, tx);
    const reversalTx = await createTransaction(tx, l.user.id, {
      accountId: l.account.id,
    });
    return { l, entry, reversalTx };
  }

  it('creates a posted entry that exactly offsets the original', () =>
    withRollback(prisma, async (tx) => {
      const { l, entry, reversalTx } = await postedExpense(tx);
      const reversal = await journal.reverse(
        l.user.id,
        entry.id,
        reversalTx.id,
        {},
        tx,
      );
      expect(reversal).toMatchObject({
        status: 'POSTED',
        reversalOfId: entry.id,
      });
      const lines = await tx.journalLine.findMany({
        where: { journalEntryId: reversal.id },
      });
      const original = await tx.journalLine.findMany({
        where: { journalEntryId: entry.id },
      });
      for (const o of original) {
        const r = lines.find((x) => x.ledgerAccountId === o.ledgerAccountId)!;
        expect([r.debitAmount, r.creditAmount]).toEqual([
          o.creditAmount,
          o.debitAmount,
        ]);
      }
      expect(await postedTotal(tx, l.cash.id)).toBe(0n);
      expect(await postedTotal(tx, l.expenses.id)).toBe(0n);
    }));

  it('leaves the original entry unchanged', () =>
    withRollback(prisma, async (tx) => {
      const { l, entry, reversalTx } = await postedExpense(tx);
      const before = await tx.journalEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: { lines: { orderBy: { id: 'asc' } } },
      });
      await journal.reverse(l.user.id, entry.id, reversalTx.id, {}, tx);
      const after = await tx.journalEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: { lines: { orderBy: { id: 'asc' } } },
      });
      expect(after).toEqual(before);
    }));

  it('prevents a duplicate reversal', () =>
    withRollback(prisma, async (tx) => {
      const { l, entry, reversalTx } = await postedExpense(tx);
      await journal.reverse(l.user.id, entry.id, reversalTx.id, {}, tx);
      const another = await createTransaction(tx, l.user.id, {
        accountId: l.account.id,
      });
      const e = await rejection(
        journal.reverse(l.user.id, entry.id, another.id, {}, tx),
      );
      expect(e.code).toBe('TRANSACTION_ALREADY_REVERSED');
    }));

  it('refuses to reverse a draft or a reversal', () =>
    withRollback(prisma, async (tx) => {
      const { l, entry, reversalTx } = await postedExpense(tx);
      const reversal = await journal.reverse(
        l.user.id,
        entry.id,
        reversalTx.id,
        {},
        tx,
      );
      const t3 = await createTransaction(tx, l.user.id, {
        accountId: l.account.id,
      });
      const e1 = await rejection(
        journal.reverse(l.user.id, reversal.id, t3.id, {}, tx),
      );
      expect(e1.code).toBe('INVALID_REVERSAL');

      const t4 = await createTransaction(tx, l.user.id, {
        accountId: l.account.id,
      });
      const draft = await journal.createDraft(
        l.user.id,
        t4.id,
        expenseEntry(l),
        tx,
      );
      const e2 = await rejection(
        journal.reverse(l.user.id, draft.id, t3.id, {}, tx),
      );
      expect(e2.code).toBe('INVALID_REVERSAL');
    }));
});
