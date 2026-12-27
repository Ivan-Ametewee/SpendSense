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

const createSource = (u: User, body: object) =>
  as(u, http().post('/api/v1/income')).send({ currency: 'GHS', ...body });

describe('POST /api/v1/income (Task 3.2.2)', () => {
  it('creates a regular income source', async () => {
    const me = await userWithProfile();
    const res = await createSource(me, {
      name: 'Full-time Employment',
      frequency: 'MONTHLY',
      expectedAmount: '500000',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Full-time Employment',
      frequency: 'MONTHLY',
      expectedAmount: '500000',
      currency: 'GHS',
      isActive: true,
      createdAt: expect.any(String),
    });
    const row = await ctx.prisma.incomeSource.findUniqueOrThrow({
      where: { id: res.body.data.id },
    });
    expect(row.userId).toBe(me.id);
  });

  it('creates an irregular source without a typical amount', async () => {
    const me = await userWithProfile();
    const res = await createSource(me, {
      name: 'Trading',
      frequency: 'IRREGULAR',
    }).expect(201);
    expect(res.body.data.expectedAmount).toBeNull();
  });

  it('does not touch balances or the ledger', async () => {
    const me = await userWithProfile();
    await createSource(me, {
      name: 'Job',
      frequency: 'MONTHLY',
      expectedAmount: '1',
    }).expect(201);
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
    ).toBe(0);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createSource(me, {
      name: 'Job',
      frequency: 'MONTHLY',
      currency: 'USD',
    }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it.each([
    ['a missing frequency', { name: 'Job' }],
    [
      'an owner id',
      { name: 'Job', frequency: 'MONTHLY', userId: crypto.randomUUID() },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createSource(me, body).expect(400);
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(404);
  });
});

describe('GET /api/v1/income (Task 3.2.3)', () => {
  it("lists the user's active sources, oldest first", async () => {
    const me = await userWithProfile();
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const side = (
      await createSource(me, {
        name: 'Side work',
        frequency: 'IRREGULAR',
      }).expect(201)
    ).body.data;
    const old = (
      await createSource(me, { name: 'Old job', frequency: 'MONTHLY' }).expect(
        201,
      )
    ).body.data;
    await ctx.prisma.incomeSource.update({
      where: { id: old.id },
      data: { isActive: false },
    });
    const other = await userWithProfile();
    await createSource(other, { name: 'Theirs', frequency: 'WEEKLY' }).expect(
      201,
    );

    const res = await as(me, http().get('/api/v1/income')).expect(200);
    expect(res.body.data).toEqual([job, side]);
    const all = await as(
      me,
      http().get('/api/v1/income?includeArchived=true'),
    ).expect(200);
    expect(all.body.data.map((s: { name: string }) => s.name)).toEqual([
      'Job',
      'Side work',
      'Old job',
    ]);
  });

  it('gets one source by id, and 404s for unknown or foreign ids', async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const theirs = (
      await createSource(other, {
        name: 'Theirs',
        frequency: 'MONTHLY',
      }).expect(201)
    ).body.data;
    expect(
      (await as(me, http().get(`/api/v1/income/${job.id}`)).expect(200)).body
        .data,
    ).toEqual(job);
    await as(me, http().get(`/api/v1/income/${theirs.id}`)).expect(404);
    await as(me, http().get('/api/v1/income/not-an-id')).expect(404);
  });

  it('rejects unknown filters (400)', async () => {
    const me = await userWithProfile();
    await as(me, http().get('/api/v1/income?includeArchived=maybe')).expect(
      400,
    );
    await as(
      me,
      http().get(`/api/v1/income?userId=${crypto.randomUUID()}`),
    ).expect(400);
  });
});

const expect_ = (u: User, body: object) =>
  as(u, http().post('/api/v1/expected-income')).send({
    currency: 'GHS',
    ...body,
  });

/** A fresh GHS account of the user's (balance 0). */
async function newAccount(u: User, name = 'Bank') {
  return (
    await as(u, http().post('/api/v1/accounts'))
      .send({ name, accountType: 'BANK', currency: 'GHS' })
      .expect(201)
  ).body.data.id as string;
}

/** Confirms receipt through the real endpoint. */
async function markReceived(u: User, expectedIncomeId: string) {
  return as(
    u,
    http().post(`/api/v1/expected-income/${expectedIncomeId}/receive`),
  )
    .send({ accountId: await newAccount(u) })
    .expect(201);
}

describe('POST /api/v1/expected-income (Task 3.2.4)', () => {
  it('records expected income for a source without touching balances', async () => {
    const me = await userWithProfile();
    const job = (
      await createSource(me, {
        name: 'Job',
        frequency: 'MONTHLY',
        expectedAmount: '500000',
      }).expect(201)
    ).body.data;
    const res = await expect_(me, {
      incomeSourceId: job.id,
      amount: '500000',
      expectedDate: '2027-01-25',
      confidence: 'HIGH',
      notes: ' Expected monthly salary ',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      incomeSourceId: job.id,
      amount: '500000',
      currency: 'GHS',
      expectedDate: '2027-01-25',
      confidence: 'HIGH',
      status: 'EXPECTED',
      notes: 'Expected monthly salary',
      receivedAt: null,
      receivedAmount: null,
      receivedTransactionId: null,
      createdAt: expect.any(String),
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
    ).toBe(0);
  });

  it('allows one-off expected income without a source (default MEDIUM confidence)', async () => {
    const me = await userWithProfile();
    const res = await expect_(me, {
      amount: '20000',
      expectedDate: '2027-02-01',
    }).expect(201);
    expect(res.body.data).toMatchObject({
      incomeSourceId: null,
      confidence: 'MEDIUM',
    });
  });

  it("refuses another user's source (404) and archived sources (422)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = (
      await createSource(other, {
        name: 'Theirs',
        frequency: 'MONTHLY',
      }).expect(201)
    ).body.data;
    await expect_(me, {
      incomeSourceId: theirs.id,
      amount: '1',
      expectedDate: '2027-01-01',
    }).expect(404);
    const mine = (
      await createSource(me, { name: 'Old', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    await ctx.prisma.incomeSource.update({
      where: { id: mine.id },
      data: { isActive: false },
    });
    await expect_(me, {
      incomeSourceId: mine.id,
      amount: '1',
      expectedDate: '2027-01-01',
    }).expect(422);
  });

  it.each([
    ['an impossible date', { amount: '1', expectedDate: '2027-02-30' }],
    [
      'a timestamp instead of a date',
      { amount: '1', expectedDate: '2027-01-25T09:00:00Z' },
    ],
    ['a zero amount', { amount: '0', expectedDate: '2027-01-25' }],
    [
      'an unknown confidence',
      { amount: '1', expectedDate: '2027-01-25', confidence: 'SURE' },
    ],
    [
      'a status',
      { amount: '1', expectedDate: '2027-01-25', status: 'RECEIVED' },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await expect_(me, body).expect(400);
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await expect_(me, { amount: '1', expectedDate: '2027-01-25' }).expect(404);
  });
});

describe('PATCH /api/v1/expected-income/:id (Task 3.2.5)', () => {
  const patch = (u: User, id: string, body: object) =>
    as(u, http().patch(`/api/v1/expected-income/${id}`)).send(body);
  const create = async (u: User) =>
    (
      await expect_(u, { amount: '500000', expectedDate: '2027-01-25' }).expect(
        201,
      )
    ).body.data;

  it('updates amount, date, confidence, notes and status', async () => {
    const me = await userWithProfile();
    const e = await create(me);
    const res = await patch(me, e.id, {
      amount: '450000',
      expectedDate: '2027-01-28',
      confidence: 'LOW',
      status: 'DELAYED',
      notes: 'Employer said end of month',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      id: e.id,
      amount: '450000',
      expectedDate: '2027-01-28',
      confidence: 'LOW',
      status: 'DELAYED',
      notes: 'Employer said end of month',
      currency: 'GHS',
    });
  });

  it('links a source in the same currency', async () => {
    const me = await userWithProfile();
    const e = await create(me);
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const res = await patch(me, e.id, { incomeSourceId: job.id }).expect(200);
    expect(res.body.data.incomeSourceId).toBe(job.id);
  });

  it.each(['RECEIVED', 'CANCELLED'] as const)(
    'refuses to edit %s income (409)',
    async (status) => {
      const me = await userWithProfile();
      const e = await create(me);
      if (status === 'RECEIVED') await markReceived(me, e.id);
      else
        await ctx.prisma.expectedIncome.update({
          where: { id: e.id },
          data: { status },
        });
      const res = await patch(me, e.id, { amount: '1' }).expect(409);
      expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
    },
  );

  it.each([
    ['status RECEIVED', { status: 'RECEIVED' }],
    ['status CANCELLED', { status: 'CANCELLED' }],
    ['the currency', { currency: 'USD' }],
    ['an impossible date', { expectedDate: '2027-02-30' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const e = await create(me);
    await patch(me, e.id, body).expect(400);
  });

  it("cannot edit another user's expected income (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await create(other);
    await patch(me, theirs.id, { amount: '1' }).expect(404);
    const now = await ctx.prisma.expectedIncome.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.amount).toBe(500000n);
  });
});

describe('POST /api/v1/expected-income/:id/cancel (Task 3.2.6)', () => {
  const cancel = (u: User, id: string) =>
    as(u, http().post(`/api/v1/expected-income/${id}/cancel`)).send({});
  const create = async (u: User) =>
    (
      await expect_(u, { amount: '500000', expectedDate: '2027-01-25' }).expect(
        201,
      )
    ).body.data;

  it('marks open expected income CANCELLED and keeps the record', async () => {
    const me = await userWithProfile();
    const e = await create(me);
    const res = await cancel(me, e.id).expect(200);
    expect(res.body.data).toMatchObject({
      id: e.id,
      status: 'CANCELLED',
      amount: '500000',
    });
    expect(await ctx.prisma.expectedIncome.count({ where: { id: e.id } })).toBe(
      1,
    );
  });

  it('is idempotent', async () => {
    const me = await userWithProfile();
    const e = await create(me);
    await cancel(me, e.id).expect(200);
    const again = await cancel(me, e.id).expect(200);
    expect(again.body.data.status).toBe('CANCELLED');
  });

  it('cannot cancel income that was already received (409)', async () => {
    const me = await userWithProfile();
    const e = await create(me);
    await markReceived(me, e.id);
    const res = await cancel(me, e.id).expect(409);
    expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
  });

  it("cannot cancel another user's expected income (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await create(other);
    await cancel(me, theirs.id).expect(404);
    const now = await ctx.prisma.expectedIncome.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.status).toBe('EXPECTED');
  });
});

describe('GET /api/v1/expected-income (Task 3.2.7)', () => {
  async function plan() {
    const me = await userWithProfile();
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const add = async (expectedDate: string, extra: object = {}) =>
      (
        await expect_(me, { amount: '1000', expectedDate, ...extra }).expect(
          201,
        )
      ).body.data.id as string;
    const ids = {
      jan: await add('2027-01-25', { incomeSourceId: job.id }),
      dec: await add('2026-12-28'),
      feb: await add('2027-02-25', { incomeSourceId: job.id }),
      jan2: await add('2027-01-25'),
      gift: await add('2027-01-10'),
    };
    await ctx.prisma.expectedIncome.update({
      where: { id: ids.gift },
      data: { status: 'CANCELLED' },
    });
    return { me, job, ids };
  }
  const list = (u: User, q = '') =>
    as(u, http().get(`/api/v1/expected-income${q}`));
  const idsOf = (r: request.Response) =>
    r.body.data.map((e: { id: string }) => e.id);

  it("lists the user's expected income soonest first", async () => {
    const p = await plan();
    await plan(); // another user
    const res = await list(p.me).expect(200);
    const [a, b] = [p.ids.jan, p.ids.jan2].sort((x, y) => (x < y ? -1 : 1));
    expect(idsOf(res)).toEqual([p.ids.dec, p.ids.gift, a, b, p.ids.feb]);
    expect(res.body.pagination).toEqual({
      limit: 20,
      hasMore: false,
      nextCursor: null,
    });
  }, 60_000);

  it('filters by status, source and inclusive date range', async () => {
    const p = await plan();
    expect(idsOf(await list(p.me, '?status=CANCELLED').expect(200))).toEqual([
      p.ids.gift,
    ]);
    expect(
      idsOf(await list(p.me, `?incomeSourceId=${p.job.id}`).expect(200)),
    ).toEqual([p.ids.jan, p.ids.feb]);
    const jan = idsOf(
      await list(
        p.me,
        '?startDate=2027-01-10&endDate=2027-01-25&status=EXPECTED',
      ).expect(200),
    );
    expect(new Set(jan)).toEqual(new Set([p.ids.jan, p.ids.jan2]));
  }, 60_000);

  it('lists only open income with open=true', async () => {
    const p = await plan();
    await ctx.prisma.expectedIncome.update({
      where: { id: p.ids.feb },
      data: { status: 'DELAYED' },
    });
    const [a, b] = [p.ids.jan, p.ids.jan2].sort((x, y) => (x < y ? -1 : 1));
    expect(idsOf(await list(p.me, '?open=true').expect(200))).toEqual([
      p.ids.dec,
      a,
      b,
      p.ids.feb,
    ]);
    expect(
      idsOf(await list(p.me, '?open=true&status=DELAYED').expect(200)),
    ).toEqual([p.ids.feb]);
    expect(
      idsOf(await list(p.me, '?open=true&status=CANCELLED').expect(200)),
    ).toEqual([]);
  }, 60_000);

  it('pages without gaps or duplicates', async () => {
    const p = await plan();
    const all = idsOf(await list(p.me).expect(200));
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await list(
        p.me,
        `?limit=2${cursor ? `&cursor=${cursor}` : ''}`,
      ).expect(200);
      seen.push(...idsOf(res));
      cursor = res.body.pagination.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all);
  }, 60_000);

  it.each([
    '?startDate=2027-02-01&endDate=2027-01-01',
    '?status=LATE',
    '?open=yes',
    '?startDate=2027-02-30',
  ])('rejects %s (400)', async (q) => {
    const me = await userWithProfile();
    await list(me, q).expect(400);
  });
});

describe('POST /api/v1/expected-income/:id/receive (Task 3.2.8)', () => {
  const receive = (u: User, id: string, body: object) =>
    as(u, http().post(`/api/v1/expected-income/${id}/receive`)).send(body);
  const balance = async (u: User, accountId: string) =>
    (await as(u, http().get(`/api/v1/accounts/${accountId}`)).expect(200)).body
      .data.balance;

  async function salary() {
    const me = await userWithProfile();
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const e = (
      await expect_(me, {
        incomeSourceId: job.id,
        amount: '500000',
        expectedDate: '2027-01-25',
      }).expect(201)
    ).body.data;
    const bank = await newAccount(me);
    return { me, job, e, bank };
  }

  it('does not affect balances until receipt is confirmed', async () => {
    const { me, bank } = await salary();
    expect(await balance(me, bank)).toBe('0');
    expect(
      await ctx.prisma.transaction.count({
        where: { userId: me.id, type: 'INCOME' },
      }),
    ).toBe(0);
  });

  it('records the income, marks it received and links the two', async () => {
    const { me, e, bank } = await salary();
    const res = await receive(me, e.id, {
      accountId: bank,
      receivedDate: '2027-01-25T09:00:00Z',
    }).expect(201);
    expect(res.body.data).toEqual({
      expectedIncomeId: e.id,
      transactionId: expect.any(String),
      status: 'RECEIVED',
      expectedAmount: '500000',
      receivedAmount: '500000',
      currency: 'GHS',
      receivedAt: '2027-01-25T09:00:00.000Z',
    });
    expect(await balance(me, bank)).toBe('500000');

    const t = (
      await as(
        me,
        http().get(`/api/v1/transactions/${res.body.data.transactionId}`),
      ).expect(200)
    ).body.data;
    expect(t).toMatchObject({
      type: 'INCOME',
      accountId: bank,
      amount: '500000',
      description: 'Job',
      transactionDate: '2027-01-25T09:00:00.000Z',
      accounting: { status: 'POSTED' },
    });
    const listed = await as(
      me,
      http().get('/api/v1/expected-income?status=RECEIVED'),
    ).expect(200);
    expect(listed.body.data[0]).toMatchObject({
      id: e.id,
      status: 'RECEIVED',
      receivedAmount: '500000',
      receivedTransactionId: res.body.data.transactionId,
    });
  });

  it('preserves both values when a different amount arrives', async () => {
    const { me, e, bank } = await salary();
    const res = await receive(me, e.id, {
      accountId: bank,
      receivedAmount: '450000',
    }).expect(201);
    expect(res.body.data).toMatchObject({
      expectedAmount: '500000',
      receivedAmount: '450000',
    });
    expect(await balance(me, bank)).toBe('450000');
  });

  it('is idempotent: confirming again returns the same receipt', async () => {
    const { me, e, bank } = await salary();
    const first = await receive(me, e.id, { accountId: bank }).expect(201);
    const again = await receive(me, e.id, { accountId: bank }).expect(201);
    expect(again.body.data).toEqual(first.body.data);
    expect(await balance(me, bank)).toBe('500000');
  });

  it('records money once under concurrent confirmations', async () => {
    const { me, e, bank } = await salary();
    const results = await Promise.all(
      Array.from({ length: 4 }, () => receive(me, e.id, { accountId: bank })),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.data.transactionId)).size).toBe(1);
    expect(await balance(me, bank)).toBe('500000');
  });

  it('supports Idempotency-Key, refusing reuse with a different payload', async () => {
    const { me, e, bank } = await salary();
    const key = crypto.randomUUID();
    await receive(me, e.id, { accountId: bank })
      .set('Idempotency-Key', key)
      .expect(201);
    await receive(me, e.id, { accountId: bank })
      .set('Idempotency-Key', key)
      .expect(201);
    const res = await receive(me, e.id, {
      accountId: bank,
      receivedAmount: '1',
    })
      .set('Idempotency-Key', key)
      .expect(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balance(me, bank)).toBe('500000');
  });

  it('changes nothing if the income cannot be recorded', async () => {
    const { me, e, bank } = await salary();
    await as(me, http().patch(`/api/v1/accounts/${bank}`))
      .send({ isActive: false })
      .expect(200);
    const res = await receive(me, e.id, { accountId: bank }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    const now = await ctx.prisma.expectedIncome.findUniqueOrThrow({
      where: { id: e.id },
    });
    expect(now).toMatchObject({
      status: 'EXPECTED',
      receivedTransactionId: null,
    });
  });

  it('cannot receive cancelled income (409)', async () => {
    const { me, e, bank } = await salary();
    await as(me, http().post(`/api/v1/expected-income/${e.id}/cancel`))
      .send({})
      .expect(200);
    await receive(me, e.id, { accountId: bank }).expect(409);
    expect(await balance(me, bank)).toBe('0');
  });

  it("cannot receive another user's income, or into another user's account", async () => {
    const mine = await salary();
    const theirs = await salary();
    await receive(mine.me, theirs.e.id, { accountId: mine.bank }).expect(404);
    await receive(mine.me, mine.e.id, { accountId: theirs.bank }).expect(404);
    expect(await balance(theirs.me, theirs.bank)).toBe('0');
  });

  it('is protected by the database: RECEIVED always has a linked transaction', async () => {
    const { e } = await salary();
    await expect(
      ctx.prisma.expectedIncome.update({
        where: { id: e.id },
        data: { status: 'RECEIVED' },
      }),
    ).rejects.toThrow(/expected_income_receipt_check/);
  });
});
