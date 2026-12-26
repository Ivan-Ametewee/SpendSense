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

describe('GET /api/v1/debts (Task 3.5.2)', () => {
  const list = (u: User, q = '') => as(u, http().get(`/api/v1/debts${q}`));
  const names = (r: request.Response) =>
    r.body.data.map((d: { name: string }) => d.name);

  async function debts() {
    const me = await userWithProfile();
    const add = async (name: string, extra: object = {}) =>
      (await createDebt(me, { name, ...extra }).expect(201)).body.data
        .id as string;
    const ids = {
      car: await add('Car loan', { dueDate: '2028-01-31' }),
      kofi: await add('Kofi', { type: 'MONEY_LENT', dueDate: '2027-02-01' }),
      family: await add('Family'),
      phone: await add('Phone', { dueDate: '2027-01-15' }),
    };
    await ctx.prisma.debt.update({
      where: { id: ids.phone },
      data: { status: 'SETTLED', outstandingAmount: 0n },
    });
    return { me, ids };
  }

  it("lists the user's debts, nearest due date first", async () => {
    const { me } = await debts();
    await debts(); // another user
    expect(names(await list(me).expect(200))).toEqual([
      'Phone',
      'Kofi',
      'Car loan',
      'Family',
    ]);
  }, 60_000);

  it('filters by type and status', async () => {
    const { me } = await debts();
    expect(names(await list(me, '?type=MONEY_LENT').expect(200))).toEqual([
      'Kofi',
    ]);
    expect(
      names(await list(me, '?type=MONEY_OWED&status=ACTIVE').expect(200)),
    ).toEqual(['Car loan', 'Family']);
    await list(me, '?type=OWED').expect(400);
    await list(me, '?status=PAID').expect(400);
  }, 60_000);

  it("gets one debt, and hides other users' debts (404)", async () => {
    const { me, ids } = await debts();
    const other = await userWithProfile();
    const res = await as(me, http().get(`/api/v1/debts/${ids.kofi}`)).expect(
      200,
    );
    expect(res.body.data).toMatchObject({
      id: ids.kofi,
      type: 'MONEY_LENT',
      dueDate: '2027-02-01',
    });
    await as(other, http().get(`/api/v1/debts/${ids.kofi}`)).expect(404);
    await as(me, http().get('/api/v1/debts/not-a-uuid')).expect(404);
  }, 60_000);
});

describe('PATCH /api/v1/debts/:id (Task 3.5.3)', () => {
  const patch = (u: User, id: string, body: object) =>
    as(u, http().patch(`/api/v1/debts/${id}`)).send(body);

  it('updates the name, due date and interest rate', async () => {
    const me = await userWithProfile();
    const d = (
      await createDebt(me, {
        dueDate: '2027-06-30',
        interestRate: '10',
      }).expect(201)
    ).body.data;
    const res = await patch(me, d.id, {
      name: 'Bank loan',
      dueDate: '2027-12-31',
      interestRate: '9.75',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      name: 'Bank loan',
      dueDate: '2027-12-31',
      interestRate: '9.75',
      principalAmount: '200000',
      outstandingAmount: '200000',
    });
    const cleared = await patch(me, d.id, {
      dueDate: null,
      interestRate: null,
    }).expect(200);
    expect(cleared.body.data).toMatchObject({
      dueDate: null,
      interestRate: null,
      name: 'Bank loan',
    });
  });

  it.each([
    ['the principal', { principalAmount: '1' }],
    ['the outstanding amount', { outstandingAmount: '1' }],
    ['the type', { type: 'MONEY_LENT' }],
    ['the currency', { currency: 'USD' }],
    ['the status', { status: 'SETTLED' }],
    ['an impossible date', { dueDate: '2027-02-30' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const d = (await createDebt(me, {}).expect(201)).body.data;
    await patch(me, d.id, body).expect(400);
  });

  it('refuses to edit a settled debt (409)', async () => {
    const me = await userWithProfile();
    const d = (await createDebt(me, {}).expect(201)).body.data;
    await ctx.prisma.debt.update({
      where: { id: d.id },
      data: { status: 'SETTLED', outstandingAmount: 0n },
    });
    const res = await patch(me, d.id, { name: 'X' }).expect(409);
    expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
  });

  it("cannot edit another user's debt (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = (await createDebt(other, {}).expect(201)).body.data;
    await patch(me, theirs.id, { name: 'Mine' }).expect(404);
    const now = await ctx.prisma.debt.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.name).toBe('Personal Loan');
  });
});
