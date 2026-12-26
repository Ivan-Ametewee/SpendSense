import request from 'supertest';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);

async function userWithProfile() {
  const u = await ctx.newUser();
  await as(u, http().post('/api/v1/users/me')).send({}).expect(201);
  return u;
}

async function newAccount(u: User, openingBalance = '0') {
  return (
    await as(u, http().post('/api/v1/accounts'))
      .send({
        name: 'Bank',
        accountType: 'BANK',
        currency: 'GHS',
        openingBalance,
      })
      .expect(201)
  ).body.data.id as string;
}

const balance = async (u: User, accountId: string) =>
  (await as(u, http().get(`/api/v1/accounts/${accountId}`)).expect(200)).body
    .data.balance;

/** Net debits minus credits posted to a system ledger code. */
async function ledgerNet(u: User, code: string) {
  const lines = await ctx.prisma.journalLine.findMany({
    where: {
      ledgerAccount: { userId: u.id, code },
      journalEntry: { status: 'POSTED' },
    },
  });
  return lines.reduce((n, l) => n + l.debitAmount - l.creditAmount, 0n);
}

const createDebt = (u: User, body: object) =>
  as(u, http().post('/api/v1/debts')).send({
    name: 'Personal Loan',
    type: 'MONEY_OWED',
    principalAmount: '200000',
    currency: 'GHS',
    ...body,
  });

describe('POST /api/v1/debts (Task 3.5.1)', () => {
  it('records a debt that predates the books without posting anything', async () => {
    const me = await userWithProfile();
    const res = await createDebt(me, {
      name: ' Personal Loan ',
      dueDate: '2027-06-30',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Personal Loan',
      type: 'MONEY_OWED',
      principalAmount: '200000',
      outstandingAmount: '200000',
      currency: 'GHS',
      dueDate: '2027-06-30',
      status: 'ACTIVE',
      interestRate: null,
      openingTransactionId: null,
      createdAt: expect.any(String),
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
  });

  it('a loan received into an account is a liability, not income', async () => {
    const me = await userWithProfile();
    const bank = await newAccount(me);
    const res = await createDebt(me, {
      accountId: bank,
      interestRate: '12.5',
    }).expect(201);
    expect(res.body.data).toMatchObject({
      interestRate: '12.5',
      openingTransactionId: expect.any(String),
    });
    expect(await balance(me, bank)).toBe('200000');
    expect(await ledgerNet(me, '2000')).toBe(-200000n); // credit: owed
    expect(await ledgerNet(me, '4000')).toBe(0n); // no income
    const t = (
      await as(
        me,
        http().get(
          `/api/v1/transactions/${res.body.data.openingTransactionId}`,
        ),
      ).expect(200)
    ).body.data;
    expect(t).toMatchObject({
      type: 'ADJUSTMENT',
      amount: '200000',
      description: 'Loan received: Personal Loan',
      accounting: { status: 'POSTED' },
    });
  });

  it('money lent from an account is a receivable, not an expense', async () => {
    const me = await userWithProfile();
    const bank = await newAccount(me, '50000');
    await createDebt(me, {
      name: 'Kofi',
      type: 'MONEY_LENT',
      principalAmount: '20000',
      accountId: bank,
    }).expect(201);
    expect(await balance(me, bank)).toBe('30000');
    expect(await ledgerNet(me, '1100')).toBe(20000n);
    expect(await ledgerNet(me, '5000')).toBe(0n);
  });

  it('changes nothing if the money cannot be posted', async () => {
    const me = await userWithProfile();
    const bank = await newAccount(me);
    await as(me, http().patch(`/api/v1/accounts/${bank}`))
      .send({ isActive: false })
      .expect(200);
    const res = await createDebt(me, { accountId: bank }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(await ctx.prisma.debt.count({ where: { userId: me.id } })).toBe(0);
  });

  it("cannot post through another user's account (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await newAccount(other);
    await createDebt(me, { accountId: theirs }).expect(404);
    expect(await balance(other, theirs)).toBe('0');
  });

  it.each([
    ['an unknown type', { type: 'BORROWED' }],
    ['a zero principal', { principalAmount: '0' }],
    ['an impossible date', { dueDate: '2027-02-30' }],
    ['a negative rate', { interestRate: '-1' }],
    ['a rate above 100', { interestRate: '150' }],
    ['too many rate decimals', { interestRate: '1.23456' }],
    ['an outstanding amount', { outstandingAmount: '100' }],
    ['a status', { status: 'SETTLED' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createDebt(me, body).expect(400);
  });

  it('rejects an unsupported currency, and requires a profile', async () => {
    const me = await userWithProfile();
    expect(
      (await createDebt(me, { currency: 'USD' }).expect(400)).body.error.code,
    ).toBe('INVALID_CURRENCY');
    await createDebt(await ctx.newUser(), {}).expect(404);
  });
});
