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
