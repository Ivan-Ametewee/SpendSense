import request from 'supertest';
import { FinancialSummaryService } from '../../src/modules/overview/financial-summary.service.js';
import { SpendingAnalysisService } from '../../src/modules/overview/spending-analysis.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
let spending: SpendingAnalysisService;
let summary: FinancialSummaryService;
beforeAll(async () => {
  ctx = await createApiApp();
  spending = ctx.app.get(SpendingAnalysisService);
  summary = ctx.app.get(FinancialSummaryService);
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);

async function setup() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const bank = (
    await as(me, http().post('/api/v1/accounts'))
      .send({
        name: 'Bank',
        accountType: 'BANK',
        currency: 'GHS',
        openingBalance: '9000000',
      })
      .expect(201)
  ).body.data.id as string;
  const cats = (await as(me, http().get('/api/v1/categories')).expect(200)).body
    .data as {
    id: string;
    name: string;
  }[];
  const cat = (name: string) => cats.find((c) => c.name === name)!.id;
  const record = (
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
      .expect(201)
      .then((r) => r.body.data.id as string);
  return { me, bank, cat, record };
}

const december = {
  from: new Date('2026-12-01T00:00:00Z'),
  to: new Date('2027-01-01T00:00:00Z'),
};

describe('Spending by category (Task 4.2.1)', () => {
  it('totals posted spending per category, largest first', async () => {
    const { me, cat, record } = await setup();
    const food = cat('Food & groceries');
    const transport = cat('Transport');
    await record('EXPENSE', '60000', '2026-12-02T10:00:00Z', food);
    await record('EXPENSE', '40000', '2026-12-09T10:00:00Z', food);
    await record('EXPENSE', '50000', '2026-12-03T10:00:00Z', transport);
    await record('EXPENSE', '7000', '2026-12-04T10:00:00Z');
    await record('EXPENSE', '99999', '2027-01-01T00:00:00Z', food); // next period
    await record('INCOME', '500000', '2026-12-05T10:00:00Z');
    expect(await spending.spendingByCategory(me.id, december)).toEqual([
      {
        categoryId: food,
        name: 'Food & groceries',
        currency: 'GHS',
        amount: 100000n,
      },
      {
        categoryId: transport,
        name: 'Transport',
        currency: 'GHS',
        amount: 50000n,
      },
      {
        categoryId: null,
        name: 'Uncategorized',
        currency: 'GHS',
        amount: 7000n,
      },
    ]);
  });

  it('a reversal cancels within its category, and categories netting to zero drop out', async () => {
    const { me, cat, record } = await setup();
    const transport = cat('Transport');
    const wrong = await record(
      'EXPENSE',
      '30000',
      '2026-12-10T10:00:00Z',
      transport,
    );
    await as(me, http().post(`/api/v1/transactions/${wrong}/reverse`))
      .send({})
      .expect(201);
    expect(await spending.spendingByCategory(me.id, december)).toEqual([]);
  });

  it('agrees with total expenses, including uncategorized loan interest', async () => {
    const { me, bank, cat, record } = await setup();
    await record('EXPENSE', '25000', '2026-12-02T10:00:00Z', cat('Transport'));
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
        amount: '53000',
        interestAmount: '3000',
        currency: 'GHS',
        paymentDate: '2026-12-15T10:00:00Z',
      })
      .expect(201);
    const rows = await spending.spendingByCategory(me.id, december);
    const total = rows.reduce((n, r) => n + r.amount, 0n);
    expect(total).toBe((await summary.expenses(me.id, december)).get('GHS'));
    expect(rows.find((r) => r.categoryId === null)?.amount).toBe(3000n);
  });

  it('never includes other users', async () => {
    const mine = await setup();
    const theirs = await setup();
    await theirs.record('EXPENSE', '500', '2026-12-02T10:00:00Z');
    expect(await spending.spendingByCategory(mine.me.id, december)).toEqual([]);
  });
});

const series = (
  points: { key: string; totals: ReadonlyMap<string, bigint> }[],
) => points.map((p) => [p.key, Object.fromEntries(p.totals)]);

describe('Spending by period (Task 4.2.2)', () => {
  it('buckets spending by month, with zero-filled gaps', async () => {
    const { me, record } = await setup();
    await record('EXPENSE', '10000', '2026-10-05T10:00:00Z');
    await record('EXPENSE', '2500', '2026-10-31T23:59:59.999Z');
    await record('EXPENSE', '7000', '2026-12-01T00:00:00Z');
    await record('INCOME', '500000', '2026-11-10T10:00:00Z');
    const months = { from: new Date('2026-10-01'), to: new Date('2027-01-01') };
    expect(
      series(await spending.spendingByPeriod(me.id, months, 'MONTH')),
    ).toEqual([
      ['2026-10-01', { GHS: 12500n }],
      ['2026-11-01', { GHS: 0n }],
      ['2026-12-01', { GHS: 7000n }],
    ]);
  });

  it('buckets by ISO week and by day, consistently with the period total', async () => {
    const { me, record } = await setup();
    await record('EXPENSE', '1000', '2026-12-06T23:59:59.999Z'); // Sunday
    await record('EXPENSE', '2000', '2026-12-07T00:00:00Z'); // Monday
    await record('EXPENSE', '4000', '2026-12-13T12:00:00Z');
    const weeks = await spending.spendingByPeriod(me.id, december, 'WEEK');
    expect(series(weeks).slice(0, 3)).toEqual([
      ['2026-11-30', { GHS: 1000n }],
      ['2026-12-07', { GHS: 6000n }],
      ['2026-12-14', { GHS: 0n }],
    ]);
    const days = await spending.spendingByPeriod(me.id, december, 'DAY');
    expect(days).toHaveLength(31);
    const sum = (ps: { totals: ReadonlyMap<string, bigint> }[]) =>
      ps.reduce((n, p) => n + (p.totals.get('GHS') ?? 0n), 0n);
    expect(sum(days)).toBe(7000n);
    expect(sum(weeks)).toBe(
      (await summary.expenses(me.id, december)).get('GHS'),
    );
  });

  it('has empty totals (but every bucket) without spending', async () => {
    const { me } = await setup();
    const points = await spending.spendingByPeriod(me.id, december, 'WEEK');
    expect(points).toHaveLength(5);
    expect(points.every((p) => p.totals.size === 0)).toBe(true);
  });
});

describe('Income by period (Task 4.2.3)', () => {
  it('buckets income as positive amounts, agreeing with total income', async () => {
    const { me, record } = await setup();
    await record('INCOME', '500000', '2026-11-25T09:00:00Z');
    await record('INCOME', '20000', '2026-11-30T23:59:59.999Z');
    await record('INCOME', '510000', '2026-12-24T09:00:00Z');
    const wrong = await record('INCOME', '99000', '2026-12-26T09:00:00Z');
    await as(me, http().post(`/api/v1/transactions/${wrong}/reverse`))
      .send({})
      .expect(201);
    await record('EXPENSE', '1000', '2026-12-02T09:00:00Z');
    const months = { from: new Date('2026-11-01'), to: new Date('2027-01-01') };
    const points = await spending.incomeByPeriod(me.id, months, 'MONTH');
    expect(series(points)).toEqual([
      ['2026-11-01', { GHS: 520000n }],
      ['2026-12-01', { GHS: 510000n }],
    ]);
    expect(points[1].totals.get('GHS')).toBe(
      (await summary.income(me.id, december)).get('GHS'),
    );
  });
});

describe('Spending comparison between periods (Task 4.2.4)', () => {
  it('compares a month with the month before', async () => {
    const { me, record } = await setup();
    await record('EXPENSE', '300000', '2026-11-15T10:00:00Z');
    await record('EXPENSE', '350000', '2026-12-15T10:00:00Z');
    const r = await spending.compareSpending(me.id, december);
    expect(r.previousPeriod.from.toISOString()).toBe(
      '2026-11-01T00:00:00.000Z',
    );
    expect(r.totals.get('GHS')).toEqual({
      current: 350000n,
      previous: 300000n,
      change: 50000n,
      changePercent: 16.67,
    });
  });

  it('has no percent change when nothing was spent before', async () => {
    const { me, record } = await setup();
    await record('EXPENSE', '1000', '2026-12-15T10:00:00Z');
    expect(
      (await spending.compareSpending(me.id, december)).totals.get('GHS'),
    ).toMatchObject({
      previous: 0n,
      changePercent: null,
    });
  });
});

describe('Spending trend (Task 4.2.5)', () => {
  it('detects rising monthly spending, including months with none', async () => {
    const { me, record } = await setup();
    await record('EXPENSE', '100000', '2026-09-10T10:00:00Z');
    await record('EXPENSE', '150000', '2026-11-10T10:00:00Z');
    await record('EXPENSE', '210000', '2026-12-10T10:00:00Z');
    const quarter = {
      from: new Date('2026-09-01'),
      to: new Date('2027-01-01'),
    };
    const t = (await spending.spendingTrend(me.id, quarter, 'MONTH')).get(
      'GHS',
    );
    expect(t).toMatchObject({ direction: 'UP', averagePerBucket: 115000n });
  });

  it('needs at least three buckets, and is empty without spending', async () => {
    const { me, record } = await setup();
    await record('EXPENSE', '1000', '2026-12-10T10:00:00Z');
    const twoMonths = {
      from: new Date('2026-11-01'),
      to: new Date('2027-01-01'),
    };
    expect(
      (await spending.spendingTrend(me.id, twoMonths, 'MONTH')).get('GHS')
        ?.direction,
    ).toBe('INSUFFICIENT_DATA');
    const empty = await setup();
    expect(
      (await spending.spendingTrend(empty.me.id, december, 'WEEK')).size,
    ).toBe(0);
  });
});
