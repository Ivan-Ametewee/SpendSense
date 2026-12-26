import request from 'supertest';
import { createApiApp } from './api-app.js';

/**
 * Task 4.3.5: the overview must agree with values calculated independently,
 * by plain SQL over the ledger and source tables, after a busy month that
 * exercises every path (transfers, reversals, savings, debts with interest,
 * paid and unpaid bills).
 */
let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const DAY = 86_400_000;
const day = (offset: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + offset * DAY)
    .toISOString()
    .slice(0, 10);

async function busyMonth() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path))
      .send(body)
      .then((r) => {
        if (r.status !== 201 && r.status !== 200)
          throw new Error(`${path}: ${r.status} ${JSON.stringify(r.body)}`);
        return r.body.data;
      });
  const at = new Date(Date.now() - 60_000).toISOString();
  const acct = (
    accountType: string,
    openingBalance: string,
    currency = 'GHS',
  ) =>
    post('/api/v1/accounts', {
      name: `${accountType} ${currency}`,
      accountType,
      currency,
      openingBalance,
    }).then((a) => a.id as string);
  const bank = await acct('BANK', '800000');
  const momo = await acct('MOBILE_MONEY', '30000');
  const savings = await acct('SAVINGS', '100000');
  await acct('OTHER', '250000');
  const tx = (
    accountId: string,
    type: string,
    amount: string,
    currency = 'GHS',
  ) =>
    post('/api/v1/transactions', {
      accountId,
      type,
      amount,
      currency,
      transactionDate: at,
    });

  await tx(bank, 'INCOME', '500000');
  await tx(momo, 'EXPENSE', '12000');
  const mistake = await tx(bank, 'EXPENSE', '40000');
  await post(`/api/v1/transactions/${mistake.id}/reverse`, {});
  await post('/api/v1/transactions/transfers', {
    sourceAccountId: bank,
    destinationAccountId: momo,
    amount: '20000',
    currency: 'GHS',
    transactionDate: at,
  });
  const goal = await post('/api/v1/savings-goals', {
    name: 'Fees',
    targetAmount: '300000',
    currency: 'GHS',
  });
  await post(`/api/v1/savings-goals/${goal.id}/contributions`, {
    amount: '25000',
    currency: 'GHS',
    sourceAccountId: bank,
    destinationAccountId: savings,
  });
  // Bills: rent paid, internet unpaid, an optional one, and a paused one.
  const bill = (
    name: string,
    amount: string,
    due: number,
    extra: object = {},
  ) =>
    post('/api/v1/commitments', {
      name,
      amount,
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(due),
      ...extra,
    });
  const rent = await bill('Rent', '150000', 2);
  await bill('Internet', '35000', 6);
  await bill('Concert', '9000', 4, { isMandatory: false });
  const gym = await bill('Gym', '15000', 3);
  await post(`/api/v1/commitments/${gym.id}/pause`, {});
  const events = (
    await as(me, http().get('/api/v1/scheduled-events')).expect(200)
  ).body.data as { id: string; commitmentId: string }[];
  const rentEvent = events.find((e) => e.commitmentId === rent.id)!;
  await post(`/api/v1/scheduled-events/${rentEvent.id}/pay`, {
    accountId: bank,
  });
  // Debts: a booked loan partly repaid with interest, an old loan due soon,
  // and money lent, partly repaid.
  const loan = await post('/api/v1/debts', {
    name: 'Loan',
    type: 'MONEY_OWED',
    principalAmount: '100000',
    currency: 'GHS',
    accountId: bank,
    dueDate: day(10),
  });
  await post(`/api/v1/debts/${loan.id}/payments`, {
    accountId: bank,
    amount: '53000',
    interestAmount: '3000',
    currency: 'GHS',
    paymentDate: at,
  });
  await post('/api/v1/debts', {
    name: 'Car',
    type: 'MONEY_OWED',
    principalAmount: '400000',
    currency: 'GHS',
    dueDate: day(200),
  });
  const lent = await post('/api/v1/debts', {
    name: 'Kofi',
    type: 'MONEY_LENT',
    principalAmount: '15000',
    currency: 'GHS',
    accountId: momo,
  });
  await post(`/api/v1/debts/${lent.id}/payments`, {
    accountId: momo,
    amount: '5000',
    currency: 'GHS',
    paymentDate: at,
  });
  return me;
}

/** The overview's figures recomputed with plain SQL. */
async function independently(userId: string, currency: string) {
  const one = async (sql: TemplateStringsArray, ...values: unknown[]) =>
    BigInt(
      (
        (await ctx.prisma.$queryRaw<{ v: bigint | null }[]>(sql, ...values))[0]
          .v ?? 0n
      ).toString(),
    );
  const balance = (types: string[]) => one`
    SELECT SUM(jl.debit_amount - jl.credit_amount) AS v
    FROM journal_lines jl
    JOIN journal_entries je ON je.id = jl.journal_entry_id
    JOIN ledger_accounts la ON la.id = jl.ledger_account_id
    JOIN accounts a ON a.id = la.financial_account_id
    WHERE a.user_id = ${userId}::uuid AND je.status = 'POSTED'
      AND a.account_type::text = ANY(${types}) AND la.currency = ${currency}`;
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const flow = (code: string) => one`
    SELECT SUM(jl.debit_amount - jl.credit_amount) AS v
    FROM journal_lines jl
    JOIN journal_entries je ON je.id = jl.journal_entry_id
    JOIN ledger_accounts la ON la.id = jl.ledger_account_id
    WHERE la.user_id = ${userId}::uuid AND je.status = 'POSTED' AND la.code = ${code}
      AND jl.currency = ${currency} AND je.entry_date >= ${from} AND je.entry_date < ${to}`;
  const until = new Date(Math.floor(Date.now() / DAY) * DAY + 30 * DAY);
  const outstanding = (type: string, dueBy: Date | null) => one`
    SELECT SUM(d.principal_amount - COALESCE((
      SELECT SUM(p.amount - p.interest_amount - p.fee_amount)
      FROM debt_payments p JOIN transactions t ON t.id = p.transaction_id
      WHERE p.debt_id = d.id AND t.status = 'POSTED'), 0)) AS v
    FROM debts d
    WHERE d.user_id = ${userId}::uuid AND d.type::text = ${type} AND d.status <> 'CANCELLED'
      AND d.currency = ${currency} AND (${dueBy}::date IS NULL OR d.due_date <= ${dueBy}::date)`;
  const bills = await one`
    SELECT SUM(e.amount) AS v
    FROM scheduled_events e JOIN financial_commitments c ON c.id = e.commitment_id
    WHERE e.user_id = ${userId}::uuid AND e.type = 'EXPENSE' AND e.currency = ${currency}
      AND e.status NOT IN ('PAID', 'CANCELLED') AND e.due_date <= ${until}::date
      AND c.is_mandatory AND c.status = 'ACTIVE'`;
  const liquid = await balance(['CASH', 'BANK', 'MOBILE_MONEY']);
  const savings = await balance(['SAVINGS']);
  const other = await balance(['OTHER']);
  const owed = await outstanding('MONEY_OWED', null);
  const lent = await outstanding('MONEY_LENT', null);
  const obligations = bills + (await outstanding('MONEY_OWED', until));
  return {
    totalLiquidAssets: liquid,
    totalSavings: savings,
    totalLiabilities: owed,
    moneyOwedToYou: lent,
    netWorth: liquid + savings + other + lent - owed,
    upcomingObligations: obligations,
    availableFunds: liquid - obligations,
    incomeThisMonth: -(await flow('4000')),
    expensesThisMonth: await flow('5000'),
  };
}

const asStrings = (o: Record<string, bigint>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.toString()]));

describe('Financial overview reconciliation (Task 4.3.5)', () => {
  let me: User;
  beforeAll(async () => {
    me = await busyMonth();
  }, 120_000);

  it('every overview figure matches the ledger, computed independently', async () => {
    const res = await as(me, http().get('/api/v1/financial-overview')).expect(
      200,
    );
    const expected = await independently(me.id, 'GHS');
    expect(res.body.data).toMatchObject(asStrings(expected));
    expect(res.body.data.otherCurrencies).toEqual([]);
    // And the hand-checked figures, so the SQL is not merely agreeing with itself.
    expect(res.body.data).toMatchObject({
      // bank 1152000 (reversal nets to 0) + MoMo 28000
      totalLiquidAssets: '1180000',
      totalSavings: '125000',
      totalLiabilities: '450000', // loan 50000 left + car 400000
      moneyOwedToYou: '10000',
      netWorth: '1115000', // + other assets 250000
      upcomingObligations: '85000', // internet 35000 + loan due 50000
      availableFunds: '1095000',
      incomeThisMonth: '500000', // a repayment received is not income
      expensesThisMonth: '165000', // 12000 + rent 150000 + interest 3000
    });
  });

  it('the breakdown and monthly summary agree with the ledger', async () => {
    const expected = await independently(me.id, 'GHS');
    const breakdown = (
      await as(me, http().get('/api/v1/financial-overview/breakdown')).expect(
        200,
      )
    ).body.data;
    expect(breakdown.total).toBe(expected.expensesThisMonth.toString());
    const parts = (breakdown.categories as { amount: string }[]).reduce(
      (n, c) => n + BigInt(c.amount),
      0n,
    );
    expect(parts).toBe(expected.expensesThisMonth);
    const summary = (
      await as(me, http().get('/api/v1/financial-overview/summary')).expect(200)
    ).body.data;
    expect(summary.totals[0]).toMatchObject({
      currency: 'GHS',
      income: expected.incomeThisMonth.toString(),
      expenses: expected.expensesThisMonth.toString(),
      netCashFlow: (
        expected.incomeThisMonth - expected.expensesThisMonth
      ).toString(),
    });
  });
});
