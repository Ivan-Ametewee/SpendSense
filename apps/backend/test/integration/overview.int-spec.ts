import request from 'supertest';
import { FinancialSummaryService } from '../../src/modules/overview/financial-summary.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
let summary: FinancialSummaryService;
beforeAll(async () => {
  ctx = await createApiApp();
  summary = ctx.app.get(FinancialSummaryService);
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const plain = (m: ReadonlyMap<string, bigint>) => Object.fromEntries(m);

async function userWithProfile() {
  const u = await ctx.newUser();
  await as(u, http().post('/api/v1/users/me')).send({}).expect(201);
  return u;
}

async function account(
  u: User,
  accountType: string,
  openingBalance: string,
  currency = 'GHS',
) {
  return (
    await as(u, http().post('/api/v1/accounts'))
      .send({
        name: `${accountType} ${openingBalance}`,
        accountType,
        currency,
        openingBalance,
      })
      .expect(201)
  ).body.data.id as string;
}

describe('Total liquid balance (Task 4.1.1)', () => {
  it('sums cash, bank and mobile money, excluding savings and other assets', async () => {
    const me = await userWithProfile();
    await account(me, 'CASH', '10000');
    await account(me, 'BANK', '200000');
    await account(me, 'MOBILE_MONEY', '40000');
    await account(me, 'SAVINGS', '50000');
    await account(me, 'OTHER', '99999');
    expect(plain(await summary.liquidBalance(me.id))).toEqual({ GHS: 250000n });
  });

  it('follows posted activity, and still counts deactivated accounts', async () => {
    const me = await userWithProfile();
    const momo = await account(me, 'MOBILE_MONEY', '40000');
    await as(me, http().post('/api/v1/transactions'))
      .send({
        accountId: momo,
        type: 'EXPENSE',
        amount: '15000',
        currency: 'GHS',
        transactionDate: new Date().toISOString(),
      })
      .expect(201);
    await as(me, http().patch(`/api/v1/accounts/${momo}`))
      .send({ isActive: false })
      .expect(200);
    expect(plain(await summary.liquidBalance(me.id))).toEqual({ GHS: 25000n });
  });

  it('is empty for a user without accounts, and never sees other users', async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    await account(other, 'BANK', '500');
    expect(plain(await summary.liquidBalance(me.id))).toEqual({});
  });
});

const record = (
  u: User,
  accountId: string,
  type: string,
  amount: string,
  at: string,
) =>
  as(u, http().post('/api/v1/transactions'))
    .send({ accountId, type, amount, currency: 'GHS', transactionDate: at })
    .expect(201)
    .then((r) => r.body.data.id as string);

const december = {
  from: new Date('2026-12-01T00:00:00Z'),
  to: new Date('2027-01-01T00:00:00Z'),
};

describe('Total income (Task 4.1.2)', () => {
  it('sums posted income dated in the period, boundaries included once', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '0');
    await record(me, bank, 'INCOME', '500000', '2026-12-01T00:00:00.000Z'); // first instant
    await record(me, bank, 'INCOME', '20000', '2026-12-31T23:59:59.999Z'); // last instant
    await record(me, bank, 'INCOME', '70000', '2027-01-01T00:00:00.000Z'); // next period
    await record(me, bank, 'INCOME', '30000', '2026-11-30T23:59:59.999Z'); // previous period
    expect(plain(await summary.income(me.id, december))).toEqual({
      GHS: 520000n,
    });
  });

  it('ignores expenses, transfers and opening balances; reversals cancel out', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '900000');
    const momo = await account(me, 'MOBILE_MONEY', '0');
    await record(me, bank, 'INCOME', '100000', '2026-12-10T10:00:00Z');
    await record(me, bank, 'EXPENSE', '40000', '2026-12-11T10:00:00Z');
    const mistaken = await record(
      me,
      bank,
      'INCOME',
      '60000',
      '2026-12-12T10:00:00Z',
    );
    await as(me, http().post(`/api/v1/transactions/${mistaken}/reverse`))
      .send({})
      .expect(201);
    await as(me, http().post('/api/v1/transactions/transfers'))
      .send({
        sourceAccountId: bank,
        destinationAccountId: momo,
        amount: '50000',
        currency: 'GHS',
        transactionDate: '2026-12-13T10:00:00Z',
      })
      .expect(201);
    const all = { from: new Date('2026-01-01'), to: new Date('2028-01-01') };
    expect(plain(await summary.income(me.id, all))).toEqual({ GHS: 100000n });
  });

  it('includes interest received on money lent, but not the principal', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '100000');
    const debt = (
      await as(me, http().post('/api/v1/debts'))
        .send({
          name: 'Kofi',
          type: 'MONEY_LENT',
          principalAmount: '20000',
          currency: 'GHS',
          accountId: bank,
        })
        .expect(201)
    ).body.data;
    await as(me, http().post(`/api/v1/debts/${debt.id}/payments`))
      .send({
        accountId: bank,
        amount: '21500',
        interestAmount: '1500',
        currency: 'GHS',
        paymentDate: '2026-12-20T10:00:00Z',
      })
      .expect(201);
    expect(plain(await summary.income(me.id, december))).toEqual({
      GHS: 1500n,
    });
  });

  it('is empty without income', async () => {
    const me = await userWithProfile();
    expect(plain(await summary.income(me.id, december))).toEqual({});
  });
});

describe('Total expenses (Task 4.1.3)', () => {
  it('sums posted expenses dated in the period; reversals cancel out', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '900000');
    await record(me, bank, 'EXPENSE', '120000', '2026-12-01T00:00:00.000Z');
    await record(me, bank, 'EXPENSE', '30000', '2026-12-31T23:59:59.999Z');
    await record(me, bank, 'EXPENSE', '5000', '2027-01-01T00:00:00.000Z');
    await record(me, bank, 'INCOME', '999', '2026-12-15T00:00:00.000Z');
    const wrong = await record(
      me,
      bank,
      'EXPENSE',
      '7000',
      '2026-12-16T00:00:00.000Z',
    );
    await as(me, http().post(`/api/v1/transactions/${wrong}/reverse`))
      .send({})
      .expect(201);
    expect(plain(await summary.expenses(me.id, december))).toEqual({
      GHS: 150000n,
    });
  });

  it('counts loan interest and fees, never repaid principal or money lent', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '300000');
    const loan = (
      await as(me, http().post('/api/v1/debts'))
        .send({
          name: 'Loan',
          type: 'MONEY_OWED',
          principalAmount: '100000',
          currency: 'GHS',
          accountId: bank,
        })
        .expect(201)
    ).body.data;
    await as(me, http().post(`/api/v1/debts/${loan.id}/payments`))
      .send({
        accountId: bank,
        amount: '55000',
        interestAmount: '4000',
        feeAmount: '1000',
        currency: 'GHS',
        paymentDate: '2026-12-20T10:00:00Z',
      })
      .expect(201);
    await as(me, http().post('/api/v1/debts'))
      .send({
        name: 'Kofi',
        type: 'MONEY_LENT',
        principalAmount: '20000',
        currency: 'GHS',
        accountId: bank,
      })
      .expect(201);
    const all = { from: new Date('2026-01-01'), to: new Date('2028-01-01') };
    expect(plain(await summary.expenses(me.id, all))).toEqual({ GHS: 5000n });
  });

  it('counts paid commitment occurrences as expenses', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '300000');
    const c = (
      await as(me, http().post('/api/v1/commitments'))
        .send({
          name: 'Rent',
          amount: '120000',
          currency: 'GHS',
          frequency: 'ONE_TIME',
          nextDueDate: '2027-01-01',
        })
        .expect(201)
    ).body.data;
    const event = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: c.id },
    });
    await as(me, http().post(`/api/v1/scheduled-events/${event.id}/pay`))
      .send({ accountId: bank, paidAt: '2026-12-28T09:00:00Z' })
      .expect(201);
    expect(plain(await summary.expenses(me.id, december))).toEqual({
      GHS: 120000n,
    });
  });
});

describe('Net cash flow (Task 4.1.4)', () => {
  it('is income minus expenses, and can be negative', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '900000');
    const savings = await account(me, 'SAVINGS', '0');
    await record(me, bank, 'INCOME', '500000', '2026-12-05T10:00:00Z');
    await record(me, bank, 'EXPENSE', '350000', '2026-12-06T10:00:00Z');
    expect(plain(await summary.netCashFlow(me.id, december))).toEqual({
      GHS: 150000n,
    });

    // Saving and borrowing are not cash flow.
    await as(me, http().post('/api/v1/transactions/transfers'))
      .send({
        sourceAccountId: bank,
        destinationAccountId: savings,
        amount: '100000',
        currency: 'GHS',
        transactionDate: '2026-12-07T10:00:00Z',
      })
      .expect(201);
    await as(me, http().post('/api/v1/debts'))
      .send({
        name: 'Loan',
        type: 'MONEY_OWED',
        principalAmount: '100000',
        currency: 'GHS',
        accountId: bank,
      })
      .expect(201);
    expect(plain(await summary.netCashFlow(me.id, december))).toEqual({
      GHS: 150000n,
    });

    await record(me, bank, 'EXPENSE', '200000', '2026-12-08T10:00:00Z');
    expect(plain(await summary.netCashFlow(me.id, december))).toEqual({
      GHS: -50000n,
    });
  });
});

describe('Savings balance (Task 4.1.5)', () => {
  it('sums savings accounts, counting goal contributions once', async () => {
    const me = await userWithProfile();
    const momo = await account(me, 'MOBILE_MONEY', '100000');
    const savings = await account(me, 'SAVINGS', '30000');
    await account(me, 'SAVINGS', '5000');
    const goal = (
      await as(me, http().post('/api/v1/savings-goals'))
        .send({ name: 'Fund', targetAmount: '100000', currency: 'GHS' })
        .expect(201)
    ).body.data;
    await as(me, http().post(`/api/v1/savings-goals/${goal.id}/contributions`))
      .send({
        amount: '20000',
        currency: 'GHS',
        sourceAccountId: momo,
        destinationAccountId: savings,
      })
      .expect(201);
    expect(plain(await summary.savingsBalance(me.id))).toEqual({ GHS: 55000n });
    expect(plain(await summary.liquidBalance(me.id))).toEqual({ GHS: 80000n });
  });

  it('is empty without savings accounts', async () => {
    const me = await userWithProfile();
    await account(me, 'BANK', '1000');
    expect(plain(await summary.savingsBalance(me.id))).toEqual({});
  });
});

describe('Outstanding debt summary (Task 4.1.6)', () => {
  const debt = (u: User, body: object) =>
    as(u, http().post('/api/v1/debts'))
      .send({ currency: 'GHS', ...body })
      .expect(201)
      .then((r) => r.body.data.id as string);

  it('sums what is owed and lent separately, net of principal repaid', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '500000');
    const loan = await debt(me, {
      name: 'Loan',
      type: 'MONEY_OWED',
      principalAmount: '200000',
    });
    await debt(me, {
      name: 'Phone',
      type: 'MONEY_OWED',
      principalAmount: '30000',
    });
    await debt(me, {
      name: 'Kofi',
      type: 'MONEY_LENT',
      principalAmount: '20000',
      accountId: bank,
    });
    await as(me, http().post(`/api/v1/debts/${loan}/payments`))
      .send({
        accountId: bank,
        amount: '55000',
        interestAmount: '5000',
        currency: 'GHS',
      })
      .expect(201);
    const s = await summary.debtSummary(me.id);
    expect([plain(s.owed), plain(s.lent)]).toEqual([
      { GHS: 180000n },
      { GHS: 20000n },
    ]);
  });

  it('settled debts count as zero, and a reversed repayment counts again', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '500000');
    const loan = await debt(me, {
      name: 'Loan',
      type: 'MONEY_OWED',
      principalAmount: '50000',
    });
    const paid = (
      await as(me, http().post(`/api/v1/debts/${loan}/payments`))
        .send({ accountId: bank, amount: '50000', currency: 'GHS' })
        .expect(201)
    ).body.data;
    expect(plain((await summary.debtSummary(me.id)).owed)).toEqual({ GHS: 0n });
    await as(
      me,
      http().post(`/api/v1/transactions/${paid.transactionId}/reverse`),
    )
      .send({})
      .expect(201);
    expect(plain((await summary.debtSummary(me.id)).owed)).toEqual({
      GHS: 50000n,
    });
  });

  it('is empty without debts', async () => {
    const me = await userWithProfile();
    const s = await summary.debtSummary(me.id);
    expect([plain(s.owed), plain(s.lent)]).toEqual([{}, {}]);
  });
});

/** Today plus `n` days, as YYYY-MM-DD (UTC calendar day). */
const day = (n: number) =>
  new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000 + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

describe('Upcoming commitment summary (Task 4.1.7)', () => {
  const commit = (
    u: User,
    name: string,
    amount: string,
    frequency: string,
    nextDueDate: string,
  ) =>
    as(u, http().post('/api/v1/commitments'))
      .send({ name, amount, currency: 'GHS', frequency, nextDueDate })
      .expect(201)
      .then((r) => r.body.data.id as string);

  it('totals unpaid bills due soon and overdue, and names the next one', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '500000');
    await commit(me, 'Rent', '120000', 'ONE_TIME', day(5));
    await commit(me, 'Phone', '5000', 'MONTHLY', day(10)); // day 10, ~40, ~70
    await commit(me, 'Fees', '20000', 'ONE_TIME', day(-3)); // overdue
    const gym = await commit(me, 'Gym', '3000', 'WEEKLY', day(2));
    await as(me, http().post(`/api/v1/commitments/${gym}/pause`))
      .send({})
      .expect(200);
    const paidId = await commit(me, 'Water', '9000', 'ONE_TIME', day(7));
    const paid = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: paidId },
    });
    await as(me, http().post(`/api/v1/scheduled-events/${paid.id}/pay`))
      .send({ accountId: bank })
      .expect(201);

    const s = await summary.upcomingCommitments(me.id);
    expect({
      dueSoon: plain(s.dueSoon),
      dueSoonCount: s.dueSoonCount,
      overdue: plain(s.overdue),
      overdueCount: s.overdueCount,
    }).toEqual({
      dueSoon: { GHS: 125000n },
      dueSoonCount: 2,
      overdue: { GHS: 20000n },
      overdueCount: 1,
    });
    expect(s.next).toMatchObject({
      name: 'Rent',
      amount: 120000n,
      dueDate: day(5),
    });

    const longer = await summary.upcomingCommitments(me.id, 90);
    expect(longer.dueSoonCount).toBe(4); // rent + three phone bills
  });

  it('is empty without commitments, and refuses odd windows', async () => {
    const me = await userWithProfile();
    const s = await summary.upcomingCommitments(me.id);
    expect([plain(s.dueSoon), s.dueSoonCount, s.next]).toEqual([{}, 0, null]);
    await expect(summary.upcomingCommitments(me.id, 0)).rejects.toThrow(
      RangeError,
    );
    await expect(summary.upcomingCommitments(me.id, 91)).rejects.toThrow(
      RangeError,
    );
  });
});

describe('Financial overview service (Task 4.3.1)', () => {
  it('assembles the position, counting each cedi once', async () => {
    const { FinancialOverviewService } =
      await import('../../src/modules/overview/financial-overview.service.js');
    const overview = ctx.app.get(FinancialOverviewService);
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '250000');
    const savings = await account(me, 'SAVINGS', '50000');
    await account(me, 'OTHER', '10000');
    // Mandatory rent due soon, optional concert due soon, a bill already paid.
    const post = (path: string, body: object) =>
      as(me, http().post(path))
        .send(body)
        .expect(201)
        .then((r) => r.body.data);
    await post('/api/v1/commitments', {
      name: 'Rent',
      amount: '60000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(5),
    });
    await post('/api/v1/commitments', {
      name: 'Concert',
      amount: '9000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(6),
      isMandatory: false,
    });
    // An old loan due in 10 days (predates the books) and money lent.
    await post('/api/v1/debts', {
      name: 'Loan',
      type: 'MONEY_OWED',
      principalAmount: '20000',
      currency: 'GHS',
      dueDate: day(10),
    });
    await post('/api/v1/debts', {
      name: 'Car',
      type: 'MONEY_OWED',
      principalAmount: '80000',
      currency: 'GHS',
      dueDate: day(200),
    });
    await post('/api/v1/debts', {
      name: 'Kofi',
      type: 'MONEY_LENT',
      principalAmount: '15000',
      currency: 'GHS',
      accountId: bank,
    });
    // A savings transfer is neither income nor expense.
    await post('/api/v1/transactions/transfers', {
      sourceAccountId: bank,
      destinationAccountId: savings,
      amount: '5000',
      currency: 'GHS',
      transactionDate: new Date().toISOString(),
    });
    await ctx.prisma.userPreference.update({
      where: { userId: me.id },
      data: { safetyBuffer: 30000n },
    });

    const o = await overview.overview(me.id);
    expect(o.primary).toEqual({
      currency: 'GHS',
      totalLiquidAssets: 230000n, // 250000 - 15000 lent - 5000 saved
      totalSavings: 55000n,
      totalLiabilities: 100000n,
      moneyOwedToYou: 15000n,
      netWorth: 210000n, // 230000 + 55000 + 10000 + 15000 - 100000
      upcomingObligations: 80000n, // rent 60000 + loan due 20000 (not the concert)
      availableFunds: 150000n,
      safetyBuffer: 30000n,
      income: 0n,
      expenses: 0n,
    });
    expect(o.otherCurrencies).toEqual([]);
    expect(o.basis.availableFunds).toBe('DERIVED');
    expect(o.dataFreshness).toBe('CURRENT');
  });
});

describe('GET /api/v1/financial-overview (Task 4.3.2)', () => {
  it('returns the spec 15.1 shape with money as strings', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '250000');
    await account(me, 'SAVINGS', '50000');
    await record(me, bank, 'INCOME', '500000', new Date().toISOString());
    await record(me, bank, 'EXPENSE', '350000', new Date().toISOString());
    const res = await as(me, http().get('/api/v1/financial-overview')).expect(
      200,
    );
    expect(res.body).toEqual({
      success: true,
      data: {
        currency: 'GHS',
        totalLiquidAssets: '400000',
        totalSavings: '50000',
        totalLiabilities: '0',
        moneyOwedToYou: '0',
        netWorth: '450000',
        upcomingObligations: '0',
        availableFunds: '400000',
        safetyBuffer: '0',
        incomeThisMonth: '500000',
        expensesThisMonth: '350000',
        otherCurrencies: [],
        range: null,
        obligationsUntil: day(30),
        basis: expect.objectContaining({
          totalLiquidAssets: 'ACTUAL',
          upcomingObligations: 'PLANNED',
        }),
        asOf: expect.any(String),
        dataFreshness: 'CURRENT',
      },
    });
  });

  it('works for a new user with nothing recorded', async () => {
    const me = await userWithProfile();
    const res = await as(me, http().get('/api/v1/financial-overview')).expect(
      200,
    );
    expect(res.body.data).toMatchObject({
      netWorth: '0',
      availableFunds: '0',
      currency: 'GHS',
    });
  });

  it('requires authentication', async () => {
    await http().get('/api/v1/financial-overview').expect(401);
  });
});

describe('Financial overview date ranges (Task 4.3.3)', () => {
  it('adds the range totals, with both end days included', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '900000');
    await record(me, bank, 'INCOME', '500000', '2026-11-01T00:00:00Z');
    await record(me, bank, 'EXPENSE', '120000', '2026-11-30T23:59:59.999Z');
    await record(me, bank, 'EXPENSE', '7000', '2026-12-01T00:00:00Z'); // outside
    const res = await as(
      me,
      http().get(
        '/api/v1/financial-overview?startDate=2026-11-01&endDate=2026-11-30',
      ),
    ).expect(200);
    expect(res.body.data.range).toEqual({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      totals: [
        {
          currency: 'GHS',
          income: '500000',
          expenses: '120000',
          netCashFlow: '380000',
        },
      ],
    });
  });

  it('has no range without dates', async () => {
    const me = await userWithProfile();
    const res = await as(me, http().get('/api/v1/financial-overview')).expect(
      200,
    );
    expect(res.body.data.range).toBeNull();
  });

  it.each([
    ['startDate=2026-11-01', 'only one date'],
    ['startDate=2026-12-01&endDate=2026-11-01', 'start after end'],
    ['startDate=2026-13-01&endDate=2026-12-01', 'invalid date'],
    ['startDate=2026-11-01&endDate=2026-11-30&foo=1', 'unknown parameter'],
  ])('rejects %s (%s)', async (qs) => {
    const me = await userWithProfile();
    const res = await as(
      me,
      http().get(`/api/v1/financial-overview?${qs}`),
    ).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('summarises this month against last month by default', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '900000');
    const now = new Date();
    const thisMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 9),
    );
    const lastMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 9),
    );
    await record(me, bank, 'EXPENSE', '300000', lastMonth.toISOString());
    await record(me, bank, 'EXPENSE', '350000', thisMonth.toISOString());
    await record(me, bank, 'INCOME', '500000', thisMonth.toISOString());
    const res = await as(
      me,
      http().get('/api/v1/financial-overview/summary'),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      period: 'MONTH',
      startDate: thisMonth.toISOString().slice(0, 10),
      previous: { startDate: lastMonth.toISOString().slice(0, 10) },
      totals: [
        {
          currency: 'GHS',
          income: '500000',
          expenses: '350000',
          netCashFlow: '150000',
          previousIncome: '0',
          previousExpenses: '300000',
          incomeChangePercent: null,
          expensesChangePercent: 16.67,
        },
      ],
    });
  });

  it('accepts WEEK, QUARTER and YEAR and rejects other periods', async () => {
    const me = await userWithProfile();
    for (const period of ['WEEK', 'QUARTER', 'YEAR']) {
      const res = await as(
        me,
        http().get(`/api/v1/financial-overview/summary?period=${period}`),
      ).expect(200);
      expect(res.body.data).toMatchObject({ period, totals: [] });
    }
    await as(
      me,
      http().get('/api/v1/financial-overview/summary?period=DECADE'),
    ).expect(400);
  });
});

describe('GET /api/v1/financial-overview/breakdown (Task 4.3.4)', () => {
  async function categorised() {
    const me = await userWithProfile();
    const bank = await account(me, 'BANK', '900000');
    const cats = (await as(me, http().get('/api/v1/categories')).expect(200))
      .body.data as {
      id: string;
      name: string;
    }[];
    const cat = (name: string) => cats.find((c) => c.name === name)!.id;
    const post = (
      type: string,
      amount: string,
      at: string,
      categoryId?: string,
    ) =>
      as(me, http().post('/api/v1/transactions'))
        .send({
          accountId: bank,
          type,
          amount,
          currency: 'GHS',
          transactionDate: at,
          categoryId,
        })
        .expect(201);
    return { me, cat, post };
  }

  it('breaks expenses down by category with exact amounts and percentages', async () => {
    const { me, cat, post } = await categorised();
    const food = cat('Food & groceries');
    const transport = cat('Transport');
    await post('EXPENSE', '100000', '2026-12-02T10:00:00Z', food);
    await post('EXPENSE', '50000', '2026-12-03T10:00:00Z', transport);
    await post('EXPENSE', '200000', '2026-12-31T23:59:59.999Z');
    await post('EXPENSE', '9999', '2027-01-01T00:00:00Z', food); // outside
    await post('INCOME', '500000', '2026-12-05T10:00:00Z');
    const res = await as(
      me,
      http().get(
        '/api/v1/financial-overview/breakdown?startDate=2026-12-01&endDate=2026-12-31&type=EXPENSE',
      ),
    ).expect(200);
    expect(res.body.data).toEqual({
      type: 'EXPENSE',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      currency: 'GHS',
      total: '350000',
      categories: [
        {
          categoryId: null,
          name: 'Uncategorized',
          amount: '200000',
          percentage: 57.14,
        },
        {
          categoryId: food,
          name: 'Food & groceries',
          amount: '100000',
          percentage: 28.57,
        },
        {
          categoryId: transport,
          name: 'Transport',
          amount: '50000',
          percentage: 14.29,
        },
      ],
      otherCurrencies: [],
    });
  });

  it('breaks income down by category as positive amounts', async () => {
    const { me, post } = await categorised();
    await post('INCOME', '500000', '2026-12-05T10:00:00Z');
    const res = await as(
      me,
      http().get(
        '/api/v1/financial-overview/breakdown?startDate=2026-12-01&endDate=2026-12-31&type=INCOME',
      ),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      total: '500000',
      categories: [{ amount: '500000', percentage: 100 }],
    });
  });

  it('defaults to this month’s expenses and is empty without data', async () => {
    const { me } = await categorised();
    const res = await as(
      me,
      http().get('/api/v1/financial-overview/breakdown'),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      type: 'EXPENSE',
      total: '0',
      categories: [],
    });
  });

  it('rejects an unknown type', async () => {
    const { me } = await categorised();
    await as(
      me,
      http().get('/api/v1/financial-overview/breakdown?type=TRANSFER'),
    ).expect(400);
  });
});
