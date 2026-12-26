import request from 'supertest';
import { createApiApp } from './api-app.js';

// Task 2.6.12 and the Phase 2 acceptance criteria, end to end through the API.
let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const when = { currency: 'GHS', transactionDate: '2026-12-19T10:30:00Z' };

async function setup() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const account = async (
    name: string,
    accountType: string,
    openingBalance: string,
  ) =>
    (
      await as(me, http().post('/api/v1/accounts'))
        .send({ name, accountType, currency: 'GHS', openingBalance })
        .expect(201)
    ).body.data.id as string;
  return {
    me,
    momo: await account('MoMo', 'MOBILE_MONEY', '100000'),
    bank: await account('Bank', 'BANK', '250000'),
    cash: await account('Cash', 'CASH', '0'),
  };
}

const balance = async (u: User, id: string) =>
  BigInt(
    (await as(u, http().get(`/api/v1/accounts/${id}`)).expect(200)).body.data
      .balance,
  );

describe('Concurrent transaction posting (Task 2.6.12)', () => {
  it('keeps an exact balance when many transactions hit one account at once', async () => {
    const { me, momo } = await setup();
    const amounts = Array.from({ length: 12 }, (_, i) => 100 + i * 7);
    const results = await Promise.all(
      amounts.map((amount, i) =>
        as(me, http().post('/api/v1/transactions')).send({
          ...when,
          accountId: momo,
          type: i % 3 === 0 ? 'INCOME' : 'EXPENSE',
          amount: String(amount),
        }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual(amounts.map(() => 201));
    const delta = amounts.reduce(
      (sum, a, i) => sum + (i % 3 === 0 ? BigInt(a) : -BigInt(a)),
      0n,
    );
    expect(await balance(me, momo)).toBe(100000n + delta);
  }, 90_000);

  it('applies concurrent transfers in both directions exactly', async () => {
    const { me, momo, bank } = await setup();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        as(me, http().post('/api/v1/transactions/transfers')).send({
          ...when,
          sourceAccountId: i % 2 ? momo : bank,
          destinationAccountId: i % 2 ? bank : momo,
          amount: String(1000 * (i + 1)),
        }),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    // Odd i: momo -> bank (2+4+6+8 = 20k); even i: bank -> momo (1+3+5+7 = 16k).
    expect(await balance(me, momo)).toBe(100000n - 20000n + 16000n);
    expect(await balance(me, bank)).toBe(250000n + 20000n - 16000n);
  }, 90_000);
});

describe('Phase 2 acceptance: the ledger reconstructs every balance', () => {
  it('stays balanced and consistent after a mix of operations', async () => {
    const { me, momo, bank, cash } = await setup();
    const post = (path: string, body: object) =>
      as(me, http().post(`/api/v1/transactions${path}`)).send({
        ...when,
        ...body,
      });

    await post('', {
      accountId: bank,
      type: 'INCOME',
      amount: '500000',
    }).expect(201);
    const lunch = (
      await post('', {
        accountId: momo,
        type: 'EXPENSE',
        amount: '2500',
      }).expect(201)
    ).body.data;
    await post('', { accountId: cash, type: 'EXPENSE', amount: '700' }).expect(
      201,
    );
    await post('/transfers', {
      sourceAccountId: bank,
      destinationAccountId: cash,
      amount: '20000',
    }).expect(201);
    await as(me, http().post(`/api/v1/transactions/${lunch.id}/correct`))
      .send({
        reason: 'Wrong amount',
        replacement: {
          ...when,
          accountId: momo,
          type: 'EXPENSE',
          amount: '3500',
        },
      })
      .expect(201);
    // A draft must not count anywhere.
    await ctx.prisma.transaction.create({
      data: {
        userId: me.id,
        accountId: momo,
        type: 'EXPENSE',
        amount: 99_999n,
        currency: 'GHS',
        transactionDate: new Date(),
      },
    });

    // 1. Trial balance: posted debits equal posted credits.
    const posted = {
      journalEntry: { userId: me.id, status: 'POSTED' as const },
    };
    const totals = await ctx.prisma.journalLine.aggregate({
      where: posted,
      _sum: { debitAmount: true, creditAmount: true },
    });
    expect(totals._sum.debitAmount).toBe(totals._sum.creditAmount);

    // 2. Each account's balance equals its posted ledger activity, and the
    //    expected business outcome.
    const expected = {
      [momo]: 100000n - 3500n,
      [bank]: 250000n + 500000n - 20000n,
      [cash]: -700n + 20000n,
    };
    for (const [accountId, amount] of Object.entries(expected)) {
      const ledger = await ctx.prisma.ledgerAccount.findUniqueOrThrow({
        where: { financialAccountId: accountId },
      });
      const sums = await ctx.prisma.journalLine.aggregate({
        where: { ...posted, ledgerAccountId: ledger.id },
        _sum: { debitAmount: true, creditAmount: true },
      });
      const fromLedger =
        (sums._sum.debitAmount ?? 0n) - (sums._sum.creditAmount ?? 0n);
      expect(fromLedger).toBe(amount);
      expect(await balance(me, accountId)).toBe(amount);
    }

    // 3. Accounting equation: assets = liabilities + equity + income - expenses.
    const byType = await ctx.prisma.ledgerAccount.findMany({
      where: { userId: me.id },
      select: { id: true, accountType: true },
    });
    const lines = await ctx.prisma.journalLine.findMany({
      where: posted,
      select: { ledgerAccountId: true, debitAmount: true, creditAmount: true },
    });
    const typeOf = new Map(byType.map((l) => [l.id, l.accountType]));
    const net: Record<string, bigint> = {};
    for (const l of lines) {
      const t = typeOf.get(l.ledgerAccountId)!;
      net[t] = (net[t] ?? 0n) + l.debitAmount - l.creditAmount;
    }
    const debitNet = (t: string) => net[t] ?? 0n;
    const creditNet = (t: string) => -(net[t] ?? 0n);
    expect(debitNet('ASSET')).toBe(
      creditNet('LIABILITY') +
        creditNet('EQUITY') +
        creditNet('INCOME') -
        debitNet('EXPENSE'),
    );
    expect(creditNet('INCOME')).toBe(500000n);
    expect(debitNet('EXPENSE')).toBe(700n + 3500n);
    expect(creditNet('EQUITY')).toBe(350000n);
  }, 120_000);
});
