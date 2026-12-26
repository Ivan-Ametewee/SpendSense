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

/** Pays off a 200000 debt through the real payment endpoint. */
async function settle(u: User, debtId: string) {
  const bank = await newAccount(u, '200000');
  await as(u, http().post(`/api/v1/debts/${debtId}/payments`))
    .send({ accountId: bank, amount: '200000', currency: 'GHS' })
    .expect(201);
}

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
    await settle(me, ids.phone);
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
    await settle(me, d.id);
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

describe('POST /api/v1/debts/:id/payments (Task 3.5.4)', () => {
  const pay = (u: User, id: string, body: object) =>
    as(u, http().post(`/api/v1/debts/${id}/payments`)).send({
      currency: 'GHS',
      ...body,
    });

  async function loan(extra: object = {}) {
    const me = await userWithProfile();
    const bank = await newAccount(me, '500000');
    const debt = (
      await createDebt(me, { accountId: bank, ...extra }).expect(201)
    ).body.data;
    return { me, bank, debt };
  }

  it('repaying a loan: principal settles the liability, interest is an expense', async () => {
    const { me, bank, debt } = await loan();
    const res = await pay(me, debt.id, {
      accountId: bank,
      amount: '50000',
      interestAmount: '4000',
      feeAmount: '1000',
      paymentDate: '2027-01-15T10:00:00Z',
    }).expect(201);
    expect(res.body.data).toEqual({
      paymentId: expect.any(String),
      debtId: debt.id,
      transactionId: expect.any(String),
      amount: '50000',
      principalAmount: '45000',
      interestAmount: '4000',
      feeAmount: '1000',
      currency: 'GHS',
      paymentDate: '2027-01-15T10:00:00.000Z',
      outstandingAmount: '155000',
      status: 'PARTIALLY_PAID',
    });
    expect(await balance(me, bank)).toBe('650000'); // 500000 + 200000 loan - 50000
    expect(await ledgerNet(me, '2000')).toBe(-155000n);
    expect(await ledgerNet(me, '5000')).toBe(5000n); // only interest and fees
  });

  it('being repaid: principal recovers the receivable, interest is income', async () => {
    const me = await userWithProfile();
    const bank = await newAccount(me, '50000');
    const debt = (
      await createDebt(me, {
        name: 'Kofi',
        type: 'MONEY_LENT',
        principalAmount: '20000',
        accountId: bank,
      }).expect(201)
    ).body.data;
    await pay(me, debt.id, {
      accountId: bank,
      amount: '21000',
      interestAmount: '1000',
    }).expect(201);
    expect(await balance(me, bank)).toBe('51000');
    expect(await ledgerNet(me, '1100')).toBe(0n);
    expect(await ledgerNet(me, '4000')).toBe(-1000n); // credit: income
    const now = (
      await as(me, http().get(`/api/v1/debts/${debt.id}`)).expect(200)
    ).body.data;
    expect(now).toMatchObject({ outstandingAmount: '0', status: 'SETTLED' });
  });

  it('a debt that predates the books settles against opening balance equity', async () => {
    const me = await userWithProfile();
    const bank = await newAccount(me, '300000');
    const debt = (await createDebt(me, {}).expect(201)).body.data;
    await pay(me, debt.id, { accountId: bank, amount: '100000' }).expect(201);
    expect(await balance(me, bank)).toBe('200000');
    expect(await ledgerNet(me, '2000')).toBe(0n);
    expect(await ledgerNet(me, '5000')).toBe(0n);
  });

  it('cannot repay more principal than is outstanding', async () => {
    const { me, bank, debt } = await loan();
    const res = await pay(me, debt.id, {
      accountId: bank,
      amount: '200001',
    }).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    // Interest on top of the full principal is fine.
    await pay(me, debt.id, {
      accountId: bank,
      amount: '210000',
      interestAmount: '10000',
    }).expect(201);
    const settled = (
      await as(me, http().get(`/api/v1/debts/${debt.id}`)).expect(200)
    ).body.data;
    expect(settled).toMatchObject({
      outstandingAmount: '0',
      status: 'SETTLED',
    });
    expect(
      (await pay(me, debt.id, { accountId: bank, amount: '1' }).expect(409))
        .body.error.code,
    ).toBe('INVALID_FINANCIAL_STATE');
  });

  it('concurrent payments cannot over-pay', async () => {
    const { me, bank, debt } = await loan();
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        pay(me, debt.id, { accountId: bank, amount: '80000' }),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 201, 422, 422,
    ]);
    const now = await ctx.prisma.debt.findUniqueOrThrow({
      where: { id: debt.id },
    });
    expect(now.outstandingAmount).toBe(40000n);
  });

  it('supports Idempotency-Key, refusing reuse with a different payload', async () => {
    const { me, bank, debt } = await loan();
    const key = crypto.randomUUID();
    const first = await pay(me, debt.id, { accountId: bank, amount: '10000' })
      .set('Idempotency-Key', key)
      .expect(201);
    const again = await pay(me, debt.id, { accountId: bank, amount: '10000' })
      .set('Idempotency-Key', key)
      .expect(201);
    expect(again.body.data).toEqual(first.body.data);
    await pay(me, debt.id, { accountId: bank, amount: '1' })
      .set('Idempotency-Key', key)
      .expect(409);
    expect(await balance(me, bank)).toBe('690000');
  });

  it('changes nothing if the payment cannot be posted', async () => {
    const { me, bank, debt } = await loan();
    await as(me, http().patch(`/api/v1/accounts/${bank}`))
      .send({ isActive: false })
      .expect(200);
    expect(
      (await pay(me, debt.id, { accountId: bank, amount: '1000' }).expect(422))
        .body.error.code,
    ).toBe('ACCOUNT_INACTIVE');
    const now = await ctx.prisma.debt.findUniqueOrThrow({
      where: { id: debt.id },
    });
    expect([now.outstandingAmount, now.status]).toEqual([200000n, 'ACTIVE']);
    expect(
      await ctx.prisma.debtPayment.count({ where: { debtId: debt.id } }),
    ).toBe(0);
  });

  it.each([
    [
      'interest above the payment',
      { amount: '100', interestAmount: '101' },
      422,
    ],
    ['a zero payment', { amount: '0' }, 400],
    ['negative fees', { amount: '100', feeAmount: '-1' }, 400],
    ['another currency', { amount: '100', currency: 'USD' }, 422],
  ])('rejects %s', async (_label, body, status) => {
    const { me, bank, debt } = await loan();
    await pay(me, debt.id, { accountId: bank, ...body }).expect(status);
  });

  it("cannot pay another user's debt, or from another user's account (404)", async () => {
    const mine = await loan();
    const theirs = await loan();
    await pay(mine.me, theirs.debt.id, {
      accountId: mine.bank,
      amount: '100',
    }).expect(404);
    await pay(mine.me, mine.debt.id, {
      accountId: theirs.bank,
      amount: '100',
    }).expect(404);
    expect(await balance(theirs.me, theirs.bank)).toBe('700000');
  });
});

describe('Outstanding debt calculation (Task 3.5.5)', () => {
  const pay = (u: User, id: string, body: object) =>
    as(u, http().post(`/api/v1/debts/${id}/payments`)).send({
      currency: 'GHS',
      ...body,
    });
  const show = async (u: User, id: string) =>
    (await as(u, http().get(`/api/v1/debts/${id}`)).expect(200)).body.data;

  async function loan() {
    const me = await userWithProfile();
    const bank = await newAccount(me, '500000');
    const debt = (await createDebt(me, { accountId: bank }).expect(201)).body
      .data;
    return { me, bank, debt };
  }

  it('is derived from recorded payments, counting principal only', async () => {
    const { me, bank, debt } = await loan();
    await pay(me, debt.id, {
      accountId: bank,
      amount: '60000',
      interestAmount: '10000',
    }).expect(201);
    await pay(me, debt.id, {
      accountId: bank,
      amount: '2000',
      feeAmount: '2000',
    }).expect(201);
    expect(await show(me, debt.id)).toMatchObject({
      principalAmount: '200000',
      outstandingAmount: '150000',
      status: 'PARTIALLY_PAID',
    });
  });

  it('a reversed payment no longer counts, and reopens a settled debt', async () => {
    const { me, bank, debt } = await loan();
    await pay(me, debt.id, { accountId: bank, amount: '150000' }).expect(201);
    const last = (
      await pay(me, debt.id, { accountId: bank, amount: '50000' }).expect(201)
    ).body.data;
    expect(await show(me, debt.id)).toMatchObject({
      outstandingAmount: '0',
      status: 'SETTLED',
    });

    await as(
      me,
      http().post(`/api/v1/transactions/${last.transactionId}/reverse`),
    )
      .send({ reason: 'Bank bounced it' })
      .expect(201);
    expect(await show(me, debt.id)).toMatchObject({
      outstandingAmount: '50000',
      status: 'PARTIALLY_PAID',
    });
    expect(await ledgerNet(me, '2000')).toBe(-50000n);
    const listed = await as(
      me,
      http().get('/api/v1/debts?status=PARTIALLY_PAID'),
    ).expect(200);
    expect(listed.body.data.map((d: { id: string }) => d.id)).toEqual([
      debt.id,
    ]);

    // It can be paid again, but still not beyond what is outstanding.
    await pay(me, debt.id, { accountId: bank, amount: '50001' }).expect(422);
    await pay(me, debt.id, { accountId: bank, amount: '50000' }).expect(201);
    expect(await show(me, debt.id)).toMatchObject({
      outstandingAmount: '0',
      status: 'SETTLED',
    });
  });

  it('the database never allows outstanding above the principal', async () => {
    const { debt } = await loan();
    await expect(
      ctx.prisma.debt.update({
        where: { id: debt.id },
        data: { outstandingAmount: 200001n },
      }),
    ).rejects.toThrow(/debts_outstanding_within_principal/);
  });
});
