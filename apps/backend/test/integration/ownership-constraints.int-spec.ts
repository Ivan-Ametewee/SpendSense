import request from 'supertest';
import { createApiApp } from './api-app.js';

/**
 * Task 16.1.5: the database itself refuses rows that reference another
 * user's records, even when written directly (bypassing the API).
 */
let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
const DENIED =
  /must (reference a .* row of the same user|belong to the same user)/;

/** Prisma reports the trigger as P2003, with the database's message. */
async function refused(write: Promise<unknown>) {
  const error = (await write.then(
    () => undefined,
    (e: unknown) => e,
  )) as { code?: string; meta?: unknown } | undefined;
  expect(error?.code).toBe('P2003');
  expect(JSON.stringify(error?.meta)).toMatch(DENIED);
}

async function person() {
  const u = await ctx.newUser();
  const as = (r: request.Test) => r.set('Authorization', `Bearer ${u.token}`);
  await as(http().post('/api/v1/users/me')).send({}).expect(201);
  const account = (
    await as(http().post('/api/v1/accounts'))
      .send({
        name: 'Cash',
        accountType: 'CASH',
        currency: 'GHS',
        openingBalance: '1000',
      })
      .expect(201)
  ).body.data.id as string;
  await as(http().post('/api/v1/cash-flow/forecast'))
    .send({ horizonDays: 30 })
    .expect(201);
  const p = ctx.prisma;
  const ledger = await p.ledgerAccount.findFirstOrThrow({
    where: { userId: u.id, financialAccountId: account },
  });
  const category = await p.transactionCategory.findFirstOrThrow({
    where: { userId: u.id },
  });
  const snapshot = await p.financialSnapshot.findFirstOrThrow({
    where: { userId: u.id },
  });
  return {
    id: u.id,
    account,
    ledger: ledger.id,
    category: category.id,
    snapshot: snapshot.id,
  };
}

describe('Cross-table ownership constraints (Task 16.1.5)', () => {
  let alice: Awaited<ReturnType<typeof person>>;
  let bob: Awaited<ReturnType<typeof person>>;
  beforeAll(async () => {
    alice = await person();
    bob = await person();
  });

  const draft = (accountId: string, categoryId?: string) =>
    ctx.prisma.transaction.create({
      data: {
        userId: alice.id,
        accountId,
        categoryId,
        type: 'EXPENSE',
        amount: 100n,
        currency: 'GHS',
        transactionDate: new Date(),
      },
    });

  it("refuses a transaction on another user's account or category", async () => {
    await refused(draft(bob.account));
    await refused(draft(alice.account, bob.category));
    await expect(draft(alice.account, alice.category)).resolves.toBeDefined();
  });

  it('refuses moving a record onto another user', async () => {
    const t = await draft(alice.account);
    await refused(
      ctx.prisma.transaction.update({
        where: { id: t.id },
        data: { userId: bob.id },
      }),
    );
  });

  it("refuses journal lines on another user's ledger account", async () => {
    const t = await draft(alice.account);
    const entry = await ctx.prisma.journalEntry.create({
      data: {
        userId: alice.id,
        transactionId: t.id,
        currency: 'GHS',
        entryDate: new Date(),
      },
    });
    const line = (ledgerAccountId: string) =>
      ctx.prisma.journalLine.create({
        data: {
          journalEntryId: entry.id,
          ledgerAccountId,
          currency: 'GHS',
          debitAmount: 100n,
        },
      });
    await refused(line(bob.ledger));
    await expect(line(alice.ledger)).resolves.toBeDefined();
  });

  it("refuses a scenario or forecast built on another user's snapshot", async () => {
    await refused(
      ctx.prisma.scenario.create({
        data: {
          userId: alice.id,
          name: 'X',
          snapshotId: bob.snapshot,
          currency: 'GHS',
        },
      }),
    );
    const forecast = await ctx.prisma.forecast.findFirstOrThrow({
      where: { userId: alice.id },
    });
    await refused(
      ctx.prisma.forecast.update({
        where: { id: forecast.id },
        data: { snapshotId: bob.snapshot },
      }),
    );
  });
});
