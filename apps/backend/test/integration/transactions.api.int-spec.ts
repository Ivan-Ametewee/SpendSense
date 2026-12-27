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

/** A user with a profile, a MoMo account (GH₵1,000.00) and a bank account (0). */
async function setup() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const account = async (
    name: string,
    accountType: string,
    openingBalance = '0',
  ) =>
    (
      await as(me, http().post('/api/v1/accounts'))
        .send({ name, accountType, currency: 'GHS', openingBalance })
        .expect(201)
    ).body.data.id as string;
  const momo = await account('MoMo', 'MOBILE_MONEY', '100000');
  const bank = await account('Bank', 'BANK');
  return { me, momo, bank };
}

const balance = async (u: User, accountId: string) =>
  (await as(u, http().get(`/api/v1/accounts/${accountId}`)).expect(200)).body
    .data.balance as string;

const record = (u: User, body: object) =>
  as(u, http().post('/api/v1/transactions')).send({
    currency: 'GHS',
    transactionDate: '2026-12-19T10:30:00Z',
    ...body,
  });

const transfer = (u: User, body: object) =>
  as(u, http().post('/api/v1/transactions/transfers')).send({
    currency: 'GHS',
    transactionDate: '2026-12-19T10:30:00Z',
    ...body,
  });

/** Orders rows (or codes) by their first value, a ledger code. */
const byCode = (a: unknown, b: unknown) => {
  const x = String(Array.isArray(a) ? a[0] : a);
  const y = String(Array.isArray(b) ? b[0] : b);
  return x < y ? -1 : x > y ? 1 : 0;
};

async function entryFor(transactionId: string) {
  return ctx.prisma.journalEntry.findUniqueOrThrow({
    where: { transactionId },
    include: { lines: { include: { ledgerAccount: true } } },
  });
}

describe('POST /api/v1/transactions', () => {
  it('records an expense and posts Dr expenses / Cr account', async () => {
    const { me, momo } = await setup();
    const res = await record(me, {
      accountId: momo,
      type: 'EXPENSE',
      amount: '15000',
      description: 'Transport',
    }).expect(201);
    expect(res.body.data).toMatchObject({
      accountId: momo,
      type: 'EXPENSE',
      amount: '15000',
      currency: 'GHS',
      description: 'Transport',
      status: 'POSTED',
      source: 'MANUAL',
      transactionDate: '2026-12-19T10:30:00.000Z',
    });
    const entry = await entryFor(res.body.data.id);
    expect(entry.status).toBe('POSTED');
    expect(
      entry.lines
        .map((l) => [l.ledgerAccount.code, l.debitAmount, l.creditAmount])
        .sort(byCode),
    ).toEqual([
      ['1020-001', 0n, 15000n],
      ['5000', 15000n, 0n],
    ]);
    expect(await balance(me, momo)).toBe('85000');
  });

  it('records income and posts Dr account / Cr income', async () => {
    const { me, bank } = await setup();
    const res = await record(me, {
      accountId: bank,
      type: 'INCOME',
      amount: '500000',
    }).expect(201);
    const entry = await entryFor(res.body.data.id);
    expect(
      entry.lines
        .map((l) => [l.ledgerAccount.code, l.debitAmount, l.creditAmount])
        .sort(byCode),
    ).toEqual([
      ['1010-001', 500000n, 0n],
      ['4000', 0n, 500000n],
    ]);
    expect(await balance(me, bank)).toBe('500000');
  });

  it('accepts a matching category of the user', async () => {
    const { me, momo } = await setup();
    const food = await ctx.prisma.transactionCategory.create({
      data: { userId: me.id, name: 'Food', type: 'EXPENSE' },
    });
    const res = await record(me, {
      accountId: momo,
      categoryId: food.id,
      type: 'EXPENSE',
      amount: '2500',
    }).expect(201);
    expect(res.body.data.categoryId).toBe(food.id);
  });

  it.each([
    ['an income category on an expense', 'INCOME', true, 422],
    ['an inactive category', 'EXPENSE', false, 422],
  ] as const)('rejects %s', async (_label, type, isActive, status) => {
    const { me, momo } = await setup();
    const category = await ctx.prisma.transactionCategory.create({
      data: { userId: me.id, name: 'Cat', type, isActive },
    });
    await record(me, {
      accountId: momo,
      categoryId: category.id,
      type: 'EXPENSE',
      amount: '1',
    }).expect(status);
  });

  it("rejects another user's account or category (404) and records nothing", async () => {
    const { me, momo } = await setup();
    const other = await setup();
    const theirCategory = await ctx.prisma.transactionCategory.create({
      data: { userId: other.me.id, name: 'Food', type: 'EXPENSE' },
    });
    await record(me, {
      accountId: other.momo,
      type: 'EXPENSE',
      amount: '1',
    }).expect(404);
    await record(me, {
      accountId: momo,
      categoryId: theirCategory.id,
      type: 'EXPENSE',
      amount: '1',
    }).expect(404);
    expect(await balance(other.me, other.momo)).toBe('100000');
    expect(
      await ctx.prisma.transaction.count({
        where: { userId: me.id, type: 'EXPENSE' },
      }),
    ).toBe(0);
  });

  it('rejects an inactive account (ACCOUNT_INACTIVE)', async () => {
    const { me, momo } = await setup();
    await as(me, http().patch(`/api/v1/accounts/${momo}`))
      .send({ isActive: false })
      .expect(200);
    const res = await record(me, {
      accountId: momo,
      type: 'EXPENSE',
      amount: '1',
    }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('rejects a currency different from the account (ACCOUNT_CURRENCY_MISMATCH)', async () => {
    const { me, momo } = await setup();
    const res = await record(me, {
      accountId: momo,
      type: 'EXPENSE',
      amount: '1',
      currency: 'USD',
    }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_CURRENCY_MISMATCH');
  });

  it('leaves no orphaned transaction when journal posting fails', async () => {
    const { me, momo } = await setup();
    // Break the chart: the expense ledger can no longer receive postings.
    await ctx.prisma.ledgerAccount.update({
      where: { userId_code: { userId: me.id, code: '5000' } },
      data: { isActive: false },
    });
    const res = await record(me, {
      accountId: momo,
      type: 'EXPENSE',
      amount: '1',
    }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNTING_VALIDATION_FAILED');
    expect(
      await ctx.prisma.transaction.count({
        where: { userId: me.id, type: 'EXPENSE' },
      }),
    ).toBe(0);
    expect(await balance(me, momo)).toBe('100000');
  });
});

describe('POST /api/v1/transactions/transfers', () => {
  it('moves money between two accounts in one posted entry', async () => {
    const { me, momo, bank } = await setup();
    const res = await transfer(me, {
      sourceAccountId: momo,
      destinationAccountId: bank,
      amount: '50000',
      description: 'Transfer to bank',
    }).expect(201);
    expect(res.body.data).toMatchObject({
      transferGroupId: expect.any(String),
      sourceAccountId: momo,
      destinationAccountId: bank,
      amount: '50000',
      currency: 'GHS',
      status: 'POSTED',
    });
    expect(await balance(me, momo)).toBe('50000');
    expect(await balance(me, bank)).toBe('50000');
    const entry = await entryFor(res.body.data.transactionId);
    const codes = entry.lines.map((l) => l.ledgerAccount.code).sort(byCode);
    expect(codes).toEqual(['1010-001', '1020-001']); // no income or expense
  });

  it('shows in the history of both accounts', async () => {
    const { me, momo, bank } = await setup();
    const res = await transfer(me, {
      sourceAccountId: momo,
      destinationAccountId: bank,
      amount: '100',
    }).expect(201);
    for (const id of [momo, bank]) {
      const history = await as(
        me,
        http().get(`/api/v1/accounts/${id}/transactions`),
      ).expect(200);
      expect(history.body.data.map((t: { id: string }) => t.id)).toContain(
        res.body.data.transactionId,
      );
    }
  });

  it('rejects a transfer to the same account', async () => {
    const { me, momo } = await setup();
    const res = await transfer(me, {
      sourceAccountId: momo,
      destinationAccountId: momo,
      amount: '100',
    }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNTING_VALIDATION_FAILED');
  });

  it("cannot move money to or from another user's account", async () => {
    const { me, momo } = await setup();
    const other = await setup();
    await transfer(me, {
      sourceAccountId: momo,
      destinationAccountId: other.bank,
      amount: '100',
    }).expect(404);
    await transfer(me, {
      sourceAccountId: other.momo,
      destinationAccountId: momo,
      amount: '100',
    }).expect(404);
    expect(await balance(me, momo)).toBe('100000');
    expect(await balance(other.me, other.momo)).toBe('100000');
    expect(await balance(other.me, other.bank)).toBe('0');
  });
});

describe('Idempotency-Key', () => {
  const expense = (accountId: string, amount = '15000') => ({
    accountId,
    type: 'EXPENSE',
    amount,
    description: 'Transport',
  });
  const count = (userId: string) =>
    ctx.prisma.transaction.count({
      where: { userId, type: { not: 'ADJUSTMENT' } },
    });

  it('does not create a duplicate when the same request is retried', async () => {
    const { me, momo } = await setup();
    const key = crypto.randomUUID();
    const first = await record(me, expense(momo))
      .set('Idempotency-Key', key)
      .expect(201);
    const retry = await record(me, expense(momo))
      .set('Idempotency-Key', key)
      .expect(201);
    expect(retry.body).toEqual(first.body);
    expect(await count(me.id)).toBe(1);
    expect(await balance(me, momo)).toBe('85000');
  });

  it('refuses the same key with a different payload (409 IDEMPOTENCY_KEY_REUSED)', async () => {
    const { me, momo } = await setup();
    const key = crypto.randomUUID();
    await record(me, expense(momo)).set('Idempotency-Key', key).expect(201);
    const res = await record(me, expense(momo, '15001'))
      .set('Idempotency-Key', key)
      .expect(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await count(me.id)).toBe(1);
  });

  it('records exactly one transaction for concurrent duplicates', async () => {
    const { me, momo } = await setup();
    const key = crypto.randomUUID();
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        record(me, expense(momo)).set('Idempotency-Key', key),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.data.id)).size).toBe(1);
    expect(await count(me.id)).toBe(1);
    expect(await balance(me, momo)).toBe('85000');
  });

  it('keeps keys separate per user', async () => {
    const a = await setup();
    const b = await setup();
    const key = crypto.randomUUID();
    const ra = await record(a.me, expense(a.momo))
      .set('Idempotency-Key', key)
      .expect(201);
    const rb = await record(b.me, expense(b.momo))
      .set('Idempotency-Key', key)
      .expect(201);
    expect(rb.body.data.id).not.toBe(ra.body.data.id);
  });

  it('lets a key be reused after the first attempt failed', async () => {
    const { me, momo } = await setup();
    const key = crypto.randomUUID();
    await record(me, { ...expense(momo), currency: 'USD' })
      .set('Idempotency-Key', key)
      .expect(422);
    await record(me, expense(momo)).set('Idempotency-Key', key).expect(201);
    expect(await count(me.id)).toBe(1);
  });

  it('applies to transfers too', async () => {
    const { me, momo, bank } = await setup();
    const key = crypto.randomUUID();
    const body = {
      sourceAccountId: momo,
      destinationAccountId: bank,
      amount: '100',
    };
    const first = await transfer(me, body)
      .set('Idempotency-Key', key)
      .expect(201);
    const retry = await transfer(me, body)
      .set('Idempotency-Key', key)
      .expect(201);
    expect(retry.body).toEqual(first.body);
    expect(await balance(me, bank)).toBe('100');
  });

  it('rejects an over-long key (400)', async () => {
    const { me, momo } = await setup();
    await record(me, expense(momo))
      .set('Idempotency-Key', 'k'.repeat(256))
      .expect(400);
  });
});

describe('GET /api/v1/transactions/:transactionId', () => {
  it('returns the transaction and its accounting status', async () => {
    const { me, momo } = await setup();
    const created = (
      await record(me, {
        accountId: momo,
        type: 'EXPENSE',
        amount: '15000',
      }).expect(201)
    ).body.data;
    const res = await as(
      me,
      http().get(`/api/v1/transactions/${created.id}`),
    ).expect(200);
    const entry = await entryFor(created.id);
    expect(res.body.data).toEqual({
      ...created,
      accounting: {
        journalEntryId: entry.id,
        status: 'POSTED',
        postedAt: entry.postedAt!.toISOString(),
        reversedByTransactionId: null,
        reversalOfTransactionId: null,
      },
    });
  });

  it('shows a transfer with both accounts', async () => {
    const { me, momo, bank } = await setup();
    const t = (
      await transfer(me, {
        sourceAccountId: momo,
        destinationAccountId: bank,
        amount: '1',
      }).expect(201)
    ).body.data;
    const res = await as(
      me,
      http().get(`/api/v1/transactions/${t.transactionId}`),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      type: 'TRANSFER',
      accountId: momo,
      destinationAccountId: bank,
      transferGroupId: t.transferGroupId,
      categoryId: null,
    });
  });

  it.each(['nope', crypto.randomUUID()])('answers 404 for %s', async (id) => {
    const { me } = await setup();
    await as(me, http().get(`/api/v1/transactions/${id}`)).expect(404);
  });
});

describe('GET /api/v1/transactions', () => {
  /** Expenses, income and a transfer spread over December. */
  async function history() {
    const s = await setup();
    const food = await ctx.prisma.transactionCategory.create({
      data: { userId: s.me.id, name: 'Food', type: 'EXPENSE' },
    });
    const add = async (body: object, day: string) =>
      (
        await record(s.me, {
          transactionDate: `2026-12-${day}T09:00:00Z`,
          ...body,
        }).expect(201)
      ).body.data.id as string;
    const ids = {
      lunch: await add(
        {
          accountId: s.momo,
          type: 'EXPENSE',
          amount: '2500',
          categoryId: food.id,
        },
        '01',
      ),
      taxi: await add(
        { accountId: s.momo, type: 'EXPENSE', amount: '1500' },
        '05',
      ),
      salary: await add(
        { accountId: s.bank, type: 'INCOME', amount: '500000' },
        '10',
      ),
      dinner: await add(
        {
          accountId: s.bank,
          type: 'EXPENSE',
          amount: '8000',
          categoryId: food.id,
        },
        '31',
      ),
      move: (
        await transfer(s.me, {
          sourceAccountId: s.momo,
          destinationAccountId: s.bank,
          amount: '1000',
          transactionDate: '2026-12-15T09:00:00Z',
        }).expect(201)
      ).body.data.transactionId as string,
    };
    return { ...s, food, ids };
  }
  const list = (u: User, query = '') =>
    as(u, http().get(`/api/v1/transactions${query}`));
  const idsOf = (res: request.Response) =>
    res.body.data.map((t: { id: string }) => t.id);

  it("lists newest first, excluding nobody else's data", async () => {
    const h = await history();
    await history(); // another user
    const res = await list(h.me).expect(200);
    const { lunch, taxi, salary, dinner, move } = h.ids;
    const types = res.body.data.map((t: { type: string }) => t.type);
    expect(types.filter((t: string) => t === 'ADJUSTMENT')).toHaveLength(1);
    const dated = res.body.data.map(
      (t: { transactionDate: string }) => t.transactionDate,
    );
    expect(dated).toEqual([...dated].sort(byCode).reverse());
    // The opening-balance adjustment is dated "now"; leave it out here.
    const mine = idsOf(res).filter((id: string) =>
      Object.values(h.ids).includes(id),
    );
    expect(mine).toEqual([dinner, move, salary, taxi, lunch]);
    expect(res.body.pagination).toEqual({
      limit: 20,
      hasMore: false,
      nextCursor: null,
    });
  }, 90_000); // two full fixture histories

  it.each([
    [
      'type',
      () => `?type=EXPENSE&endDate=2026-12-31`,
      ['dinner', 'taxi', 'lunch'],
    ],
    [
      'account (incl. transfers in)',
      (h: Awaited<ReturnType<typeof history>>) =>
        `?accountId=${h.bank}&endDate=2026-12-31`,
      ['dinner', 'move', 'salary'],
    ],
    [
      'category',
      (h: Awaited<ReturnType<typeof history>>) => `?categoryId=${h.food.id}`,
      ['dinner', 'lunch'],
    ],
    [
      'date range (inclusive days)',
      () => '?startDate=2026-12-05&endDate=2026-12-15',
      ['move', 'salary', 'taxi'],
    ],
    [
      'start date only',
      () => '?startDate=2026-12-31&endDate=2026-12-31',
      ['dinner'],
    ],
  ] as const)('filters by %s', async (_label, query, names) => {
    const h = await history();
    const res = await list(h.me, query(h)).expect(200);
    expect(idsOf(res)).toEqual(names.map((n) => h.ids[n]));
  });

  it('paginates without gaps or duplicates', async () => {
    const h = await history();
    const all = idsOf(await list(h.me).expect(200));
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await list(
        h.me,
        `?limit=2${cursor ? `&cursor=${cursor}` : ''}`,
      ).expect(200);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
      seen.push(...idsOf(res));
      cursor = res.body.pagination.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all);
    expect(seen).toHaveLength(6);
  });

  it('combines filters with pagination', async () => {
    const h = await history();
    const first = await list(h.me, '?type=EXPENSE&limit=2').expect(200);
    expect(first.body.pagination.hasMore).toBe(true);
    const second = await list(
      h.me,
      `?type=EXPENSE&limit=2&cursor=${first.body.pagination.nextCursor}`,
    ).expect(200);
    expect([...idsOf(first), ...idsOf(second)]).toEqual([
      h.ids.dinner,
      h.ids.taxi,
      h.ids.lunch,
    ]);
    expect(second.body.pagination.hasMore).toBe(false);
  });

  it.each([
    '?startDate=2026-12-10&endDate=2026-12-09',
    '?startDate=10-12-2026',
    '?startDate=2026-02-31',
    '?type=GIFT',
    '?accountId=bank',
    '?limit=500',
    '?cursor=%%%',
  ])('rejects %s (400)', async (query) => {
    const { me } = await setup();
    await list(me, query).expect(400);
  });
});

describe('Reversal and correction', () => {
  const expense = (accountId: string, amount = '15000') => ({
    accountId,
    type: 'EXPENSE',
    amount,
  });
  const reverse = (u: User, id: string, body: object = {}) =>
    as(u, http().post(`/api/v1/transactions/${id}/reverse`)).send(body);
  const correct = (u: User, id: string, body: object) =>
    as(u, http().post(`/api/v1/transactions/${id}/correct`)).send(body);
  const detail = async (u: User, id: string) =>
    (await as(u, http().get(`/api/v1/transactions/${id}`)).expect(200)).body
      .data;

  it('reverses a posted expense, restoring the balance and keeping the original', async () => {
    const { me, momo } = await setup();
    const original = (await record(me, expense(momo)).expect(201)).body.data;
    const res = await reverse(me, original.id, {
      reason: 'Recorded twice',
    }).expect(201);
    expect(res.body.data).toEqual({
      originalTransactionId: original.id,
      reversalTransactionId: expect.any(String),
      status: 'REVERSED',
    });
    expect(await balance(me, momo)).toBe('100000');

    const before = await detail(me, original.id);
    expect(before).toMatchObject({ status: 'REVERSED', amount: '15000' });
    expect(before.accounting).toMatchObject({
      status: 'POSTED',
      reversedByTransactionId: res.body.data.reversalTransactionId,
    });
    const reversal = await detail(me, res.body.data.reversalTransactionId);
    expect(reversal).toMatchObject({
      type: 'EXPENSE',
      status: 'POSTED',
      description: 'Reversal: Recorded twice',
    });
    expect(reversal.accounting.reversalOfTransactionId).toBe(original.id);

    // The list links both rows, so clients can show the reversal as money back.
    const listed = (
      await as(me, http().get('/api/v1/transactions')).expect(200)
    ).body.data as {
      id: string;
      reversedByTransactionId: string | null;
      reversalOfTransactionId: string | null;
    }[];
    const byId = new Map(listed.map((t) => [t.id, t]));
    expect(byId.get(original.id)).toMatchObject({
      reversedByTransactionId: res.body.data.reversalTransactionId,
      reversalOfTransactionId: null,
    });
    expect(byId.get(res.body.data.reversalTransactionId)).toMatchObject({
      reversedByTransactionId: null,
      reversalOfTransactionId: original.id,
    });
  });

  it('reverses a transfer', async () => {
    const { me, momo, bank } = await setup();
    const t = (
      await transfer(me, {
        sourceAccountId: momo,
        destinationAccountId: bank,
        amount: '5000',
      }).expect(201)
    ).body.data;
    await reverse(me, t.transactionId).expect(201);
    expect(await balance(me, momo)).toBe('100000');
    expect(await balance(me, bank)).toBe('0');
  });

  it('refuses a second reversal (409) and reversing a reversal (422)', async () => {
    const { me, momo } = await setup();
    const original = (await record(me, expense(momo)).expect(201)).body.data;
    const first = await reverse(me, original.id).expect(201);
    const again = await reverse(me, original.id).expect(409);
    expect(again.body.error.code).toBe('TRANSACTION_ALREADY_REVERSED');
    const ofReversal = await reverse(
      me,
      first.body.data.reversalTransactionId,
    ).expect(422);
    expect(ofReversal.body.error.code).toBe('INVALID_REVERSAL');
    expect(await balance(me, momo)).toBe('100000');
  });

  it('reverses exactly once under concurrent requests', async () => {
    const { me, momo } = await setup();
    const original = (await record(me, expense(momo)).expect(201)).body.data;
    const results = await Promise.all(
      Array.from({ length: 4 }, () => reverse(me, original.id)),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409, 409,
    ]);
    expect(await balance(me, momo)).toBe('100000');
  });

  it('corrects an expense: original reversed, replacement posted', async () => {
    const { me, momo } = await setup();
    const original = (await record(me, expense(momo, '15000')).expect(201)).body
      .data;
    const res = await correct(me, original.id, {
      reason: 'Wrong amount',
      replacement: {
        ...expense(momo, '1500'),
        currency: 'GHS',
        description: 'Transport',
        transactionDate: '2026-12-19T10:30:00Z',
      },
    }).expect(201);
    expect(res.body.data).toMatchObject({
      originalTransactionId: original.id,
      status: 'REVERSED',
      replacement: {
        amount: '1500',
        status: 'POSTED',
        description: 'Transport',
      },
    });
    expect(await balance(me, momo)).toBe('98500');
    expect((await detail(me, original.id)).status).toBe('REVERSED');
  });

  it('changes nothing if the replacement is invalid', async () => {
    const { me, momo, bank } = await setup();
    await as(me, http().patch(`/api/v1/accounts/${bank}`))
      .send({ isActive: false })
      .expect(200);
    const original = (await record(me, expense(momo)).expect(201)).body.data;
    await correct(me, original.id, {
      replacement: {
        ...expense(bank, '1'),
        currency: 'GHS',
        transactionDate: '2026-12-19T10:30:00Z',
      },
    }).expect(422);
    expect((await detail(me, original.id)).status).toBe('POSTED');
    expect(await balance(me, momo)).toBe('85000');
  });

  it("cannot reverse or correct another user's transaction", async () => {
    const { me } = await setup();
    const other = await setup();
    const theirs = (await record(other.me, expense(other.momo)).expect(201))
      .body.data;
    await reverse(me, theirs.id).expect(404);
    expect(await balance(other.me, other.momo)).toBe('85000');
  });
});

describe('DELETE /api/v1/transactions/:transactionId (deletion policy)', () => {
  const remove = (u: User, id: string) =>
    as(u, http().delete(`/api/v1/transactions/${id}`));

  it('refuses to delete a posted transaction (409) and keeps it', async () => {
    const { me, momo } = await setup();
    const t = (
      await record(me, {
        accountId: momo,
        type: 'EXPENSE',
        amount: '100',
      }).expect(201)
    ).body.data;
    const res = await remove(me, t.id).expect(409);
    expect(res.body.error.code).toBe('TRANSACTION_ALREADY_POSTED');
    expect(await ctx.prisma.transaction.count({ where: { id: t.id } })).toBe(1);
    expect(await balance(me, momo)).toBe('99900');
  });

  it('refuses to delete a reversed transaction or its reversal', async () => {
    const { me, momo } = await setup();
    const t = (
      await record(me, {
        accountId: momo,
        type: 'EXPENSE',
        amount: '100',
      }).expect(201)
    ).body.data;
    const r = (
      await as(me, http().post(`/api/v1/transactions/${t.id}/reverse`))
        .send({})
        .expect(201)
    ).body.data;
    await remove(me, t.id).expect(409);
    await remove(me, r.reversalTransactionId).expect(409);
  });

  it('deletes a draft transaction with its draft journal entry', async () => {
    const { me, momo } = await setup();
    const draft = await ctx.prisma.transaction.create({
      data: {
        userId: me.id,
        accountId: momo,
        type: 'EXPENSE',
        amount: 100n,
        currency: 'GHS',
        transactionDate: new Date(),
        journalEntry: {
          create: { userId: me.id, currency: 'GHS', entryDate: new Date() },
        },
      },
    });
    const res = await remove(me, draft.id).expect(200);
    expect(res.body.data).toEqual({ id: draft.id, deleted: true });
    expect(
      await ctx.prisma.transaction.count({ where: { id: draft.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.journalEntry.count({
        where: { transactionId: draft.id },
      }),
    ).toBe(0);
  });

  it("cannot delete another user's draft", async () => {
    const { me } = await setup();
    const other = await setup();
    const draft = await ctx.prisma.transaction.create({
      data: {
        userId: other.me.id,
        accountId: other.momo,
        type: 'EXPENSE',
        amount: 100n,
        currency: 'GHS',
        transactionDate: new Date(),
      },
    });
    await remove(me, draft.id).expect(404);
    expect(
      await ctx.prisma.transaction.count({ where: { id: draft.id } }),
    ).toBe(1);
  });

  it('is enforced by the database even outside the API', async () => {
    const { me, momo } = await setup();
    const t = (
      await record(me, {
        accountId: momo,
        type: 'EXPENSE',
        amount: '100',
      }).expect(201)
    ).body.data;
    await expect(
      ctx.prisma.$executeRaw`DELETE FROM transactions WHERE id = ${t.id}::uuid`,
    ).rejects.toThrow(/cannot be deleted/);
  });
});

describe('Currency mismatch rejection (Task 2.6.2)', () => {
  it('refuses a transfer into an account held in another currency', async () => {
    const { me, momo, bank } = await setup();
    // No API creates non-GHS accounts yet; simulate one directly.
    await ctx.prisma.account.update({
      where: { id: bank },
      data: { currency: 'USD' },
    });
    await ctx.prisma.ledgerAccount.update({
      where: { financialAccountId: bank },
      data: { currency: 'USD' },
    });
    const res = await transfer(me, {
      sourceAccountId: momo,
      destinationAccountId: bank,
      amount: '100',
    }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_CURRENCY_MISMATCH');
    expect(await balance(me, momo)).toBe('100000');
  });
});
