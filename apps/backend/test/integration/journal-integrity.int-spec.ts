import {
  createTestClient,
  setupLedger,
  withRollback,
  type Tx,
} from './db-helpers.js';

// Database-level protection that holds even when application validation is
// bypassed (raw SQL / direct Prisma writes). Task 2.3.8.
const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

async function draftWithLines(tx: Tx, debit = 500n, credit = 500n) {
  const l = await setupLedger(tx);
  const entry = await tx.journalEntry.create({
    data: {
      userId: l.user.id,
      transactionId: l.transaction.id,
      currency: 'GHS',
      entryDate: new Date(),
      lines: {
        create: [
          {
            ledgerAccountId: l.expenses.id,
            debitAmount: debit,
            currency: 'GHS',
          },
          { ledgerAccountId: l.cash.id, creditAmount: credit, currency: 'GHS' },
        ],
      },
    },
  });
  return { l, entry };
}

const post = (tx: Tx, id: string) =>
  tx.journalEntry.update({
    where: { id },
    data: { status: 'POSTED', postedAt: new Date() },
  });

/** Deferred constraints run at COMMIT; force them now inside the test tx. */
const checkDeferred = (tx: Tx) =>
  tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');

describe('journal integrity in the database', () => {
  it('refuses entries inserted directly as POSTED', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      await expect(
        tx.journalEntry.create({
          data: {
            userId: l.user.id,
            transactionId: l.transaction.id,
            currency: 'GHS',
            entryDate: new Date(),
            status: 'POSTED',
          },
        }),
      ).rejects.toThrow(/created as DRAFT/);
    }));

  it('accepts posting a balanced draft', () =>
    withRollback(prisma, async (tx) => {
      const { entry } = await draftWithLines(tx);
      await post(tx, entry.id);
      await expect(checkDeferred(tx)).resolves.toBeDefined();
    }));

  it('refuses to post an unbalanced entry', () =>
    withRollback(prisma, async (tx) => {
      const { entry } = await draftWithLines(tx, 500n, 499n);
      await post(tx, entry.id);
      await expect(checkDeferred(tx)).rejects.toThrow(/does not balance/);
    }));

  it('refuses to post an entry with fewer than two lines', () =>
    withRollback(prisma, async (tx) => {
      const l = await setupLedger(tx);
      const entry = await tx.journalEntry.create({
        data: {
          userId: l.user.id,
          transactionId: l.transaction.id,
          currency: 'GHS',
          entryDate: new Date(),
        },
      });
      await post(tx, entry.id);
      await expect(checkDeferred(tx)).rejects.toThrow(/at least two lines/);
    }));

  it('forbids updating or deleting a posted entry', async () => {
    await withRollback(prisma, async (tx) => {
      const { entry } = await draftWithLines(tx);
      await post(tx, entry.id);
      await expect(
        tx.journalEntry.update({
          where: { id: entry.id },
          data: { description: 'edited' },
        }),
      ).rejects.toThrow(/immutable/);
    });
    await withRollback(prisma, async (tx) => {
      const { entry } = await draftWithLines(tx);
      await post(tx, entry.id);
      await expect(
        tx.$executeRaw`DELETE FROM journal_entries WHERE id = ${entry.id}::uuid`,
      ).rejects.toThrow(/immutable/);
    });
  });

  it.each(['update', 'delete', 'insert'] as const)(
    'forbids %s of lines on a posted entry',
    (op) =>
      withRollback(prisma, async (tx) => {
        const { l, entry } = await draftWithLines(tx);
        await post(tx, entry.id);
        const attempt =
          op === 'update'
            ? tx.journalLine.updateMany({
                where: { journalEntryId: entry.id },
                data: { debitAmount: 0n, creditAmount: 1n },
              })
            : op === 'delete'
              ? tx.journalLine.deleteMany({
                  where: { journalEntryId: entry.id },
                })
              : tx.journalLine.create({
                  data: {
                    journalEntryId: entry.id,
                    ledgerAccountId: l.cash.id,
                    debitAmount: 1n,
                    currency: 'GHS',
                  },
                });
        await expect(attempt).rejects.toThrow(/immutable/);
      }),
  );

  it('still lets drafts be edited freely', () =>
    withRollback(prisma, async (tx) => {
      const { entry } = await draftWithLines(tx);
      await tx.journalLine.updateMany({
        where: { journalEntryId: entry.id },
        data: { currency: 'GHS' },
      });
      await tx.journalEntry.update({
        where: { id: entry.id },
        data: { description: 'still a draft' },
      });
    }));

  it('allows maintenance purges only with the explicit transaction flag', () =>
    withRollback(prisma, async (tx) => {
      const { entry } = await draftWithLines(tx);
      await post(tx, entry.id);
      await checkDeferred(tx);
      await tx.$executeRawUnsafe(
        `SET LOCAL spendsense.allow_ledger_purge = 'on'`,
      );
      await tx.journalLine.deleteMany({ where: { journalEntryId: entry.id } });
      await tx.journalEntry.delete({ where: { id: entry.id } });
    }));
});
