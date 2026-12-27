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

/** A fresh GHS account of the user's, with an opening balance. */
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

const createCommitment = (u: User, body: object) =>
  as(u, http().post('/api/v1/commitments')).send({
    currency: 'GHS',
    nextDueDate: '2027-01-15',
    ...body,
  });

describe('POST /api/v1/commitments: one-time (Task 3.3.1)', () => {
  it('creates a one-time commitment without touching balances', async () => {
    const me = await userWithProfile();
    const res = await createCommitment(me, {
      name: ' School fees ',
      description: 'Second term',
      amount: '350000',
      frequency: 'ONE_TIME',
      priority: 'CRITICAL',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'School fees',
      description: 'Second term',
      amount: '350000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      priority: 'CRITICAL',
      status: 'ACTIVE',
      isMandatory: true,
      nextDueDate: '2027-01-15',
      createdAt: expect.any(String),
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
  });

  it('defaults priority to MEDIUM and accepts optional commitments', async () => {
    const me = await userWithProfile();
    const res = await createCommitment(me, {
      name: 'Concert',
      amount: '20000',
      frequency: 'ONE_TIME',
      isMandatory: false,
    }).expect(201);
    expect(res.body.data).toMatchObject({
      priority: 'MEDIUM',
      isMandatory: false,
    });
  });

  it.each([
    ['a zero amount', { name: 'X', amount: '0', frequency: 'ONE_TIME' }],
    [
      'an impossible date',
      {
        name: 'X',
        amount: '1',
        frequency: 'ONE_TIME',
        nextDueDate: '2027-02-30',
      },
    ],
    [
      'an unknown priority',
      { name: 'X', amount: '1', frequency: 'ONE_TIME', priority: 'URGENT' },
    ],
    ['a custom schedule', { name: 'X', amount: '1', frequency: 'CUSTOM' }],
    [
      'a status',
      { name: 'X', amount: '1', frequency: 'ONE_TIME', status: 'PAUSED' },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createCommitment(me, body).expect(400);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createCommitment(me, {
      name: 'X',
      amount: '1',
      frequency: 'ONE_TIME',
      currency: 'USD',
    }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await createCommitment(me, {
      name: 'X',
      amount: '1',
      frequency: 'ONE_TIME',
    }).expect(404);
  });
});

describe('POST /api/v1/commitments: recurring (Task 3.3.2)', () => {
  it.each(['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'])(
    'creates a %s commitment anchored on its first due date',
    async (frequency) => {
      const me = await userWithProfile();
      const res = await createCommitment(me, {
        name: 'Rent',
        amount: '120000',
        frequency,
        nextDueDate: '2027-01-31',
      }).expect(201);
      expect(res.body.data).toMatchObject({
        frequency,
        status: 'ACTIVE',
        nextDueDate: '2027-01-31',
      });
    },
  );

  it('creates no transactions (balances change only on payment)', async () => {
    const me = await userWithProfile();
    await createCommitment(me, {
      name: 'Rent',
      amount: '120000',
      frequency: 'MONTHLY',
    }).expect(201);
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
  });
});

describe('GET /api/v1/commitments (Task 3.3.3)', () => {
  const list = (u: User, q = '') =>
    as(u, http().get(`/api/v1/commitments${q}`));
  const idsOf = (r: request.Response) =>
    r.body.data.map((c: { id: string }) => c.id);

  async function plan() {
    const me = await userWithProfile();
    const add = async (nextDueDate: string, extra: object = {}) =>
      (
        await createCommitment(me, {
          name: 'Bill',
          amount: '1000',
          frequency: 'MONTHLY',
          nextDueDate,
          ...extra,
        }).expect(201)
      ).body.data.id as string;
    const ids = {
      rent: await add('2027-01-01', { priority: 'CRITICAL' }),
      phone: await add('2027-01-20'),
      fees: await add('2026-12-30', {
        priority: 'CRITICAL',
        frequency: 'ONE_TIME',
      }),
      gym: await add('2027-03-05'),
    };
    await ctx.prisma.financialCommitment.update({
      where: { id: ids.gym },
      data: { status: 'PAUSED' },
    });
    return { me, ids };
  }

  it("lists the user's commitments, next due first", async () => {
    const p = await plan();
    await plan(); // another user
    const res = await list(p.me).expect(200);
    expect(idsOf(res)).toEqual([
      p.ids.fees,
      p.ids.rent,
      p.ids.phone,
      p.ids.gym,
    ]);
    expect(res.body.pagination).toEqual({
      limit: 20,
      hasMore: false,
      nextCursor: null,
    });
  }, 60_000);

  it('filters by status, priority and due-date range', async () => {
    const p = await plan();
    expect(idsOf(await list(p.me, '?status=PAUSED').expect(200))).toEqual([
      p.ids.gym,
    ]);
    expect(idsOf(await list(p.me, '?priority=CRITICAL').expect(200))).toEqual([
      p.ids.fees,
      p.ids.rent,
    ]);
    expect(
      idsOf(
        await list(p.me, '?startDate=2027-01-01&endDate=2027-01-20').expect(
          200,
        ),
      ),
    ).toEqual([p.ids.rent, p.ids.phone]);
  }, 60_000);

  it('pages without gaps or duplicates', async () => {
    const p = await plan();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await list(
        p.me,
        `?limit=3${cursor ? `&cursor=${cursor}` : ''}`,
      ).expect(200);
      seen.push(...idsOf(res));
      cursor = res.body.pagination.nextCursor;
    } while (cursor);
    expect(seen).toEqual([p.ids.fees, p.ids.rent, p.ids.phone, p.ids.gym]);
  }, 60_000);

  it.each([
    '?startDate=2027-02-01&endDate=2027-01-01',
    '?status=LATE',
    '?priority=URGENT',
  ])('rejects %s (400)', async (q) => {
    const me = await userWithProfile();
    await list(me, q).expect(400);
  });

  it('gets one commitment, and hides other users\u2019 (404)', async () => {
    const p = await plan();
    const other = await userWithProfile();
    const res = await as(
      p.me,
      http().get(`/api/v1/commitments/${p.ids.rent}`),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      id: p.ids.rent,
      priority: 'CRITICAL',
    });
    await as(other, http().get(`/api/v1/commitments/${p.ids.rent}`)).expect(
      404,
    );
    await as(p.me, http().get('/api/v1/commitments/not-a-uuid')).expect(404);
  }, 60_000);
});

describe('PATCH /api/v1/commitments/:id (Task 3.3.4)', () => {
  const patch = (u: User, id: string, body: object) =>
    as(u, http().patch(`/api/v1/commitments/${id}`)).send(body);
  const rent = async (u: User) =>
    (
      await createCommitment(u, {
        name: 'Rent',
        amount: '120000',
        frequency: 'MONTHLY',
        nextDueDate: '2027-01-01',
      }).expect(201)
    ).body.data;

  it('updates the plan', async () => {
    const me = await userWithProfile();
    const c = await rent(me);
    const res = await patch(me, c.id, {
      name: 'New rent',
      description: 'After renewal',
      amount: '150000',
      frequency: 'QUARTERLY',
      priority: 'CRITICAL',
      isMandatory: false,
      nextDueDate: '2027-04-01',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      id: c.id,
      name: 'New rent',
      description: 'After renewal',
      amount: '150000',
      currency: 'GHS',
      frequency: 'QUARTERLY',
      priority: 'CRITICAL',
      isMandatory: false,
      nextDueDate: '2027-04-01',
      status: 'ACTIVE',
    });
  });

  it('does not change occurrences already generated', async () => {
    const me = await userWithProfile();
    const c = await rent(me);
    const event = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: c.id, dueDate: new Date('2027-01-01') },
    });
    await patch(me, c.id, {
      amount: '150000',
      nextDueDate: '2027-01-05',
    }).expect(200);
    const now = await ctx.prisma.scheduledEvent.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(now.amount).toBe(120000n);
    expect(now.dueDate.toISOString().slice(0, 10)).toBe('2027-01-01');
  });

  it.each(['COMPLETED', 'CANCELLED'] as const)(
    'refuses to edit a %s commitment (409)',
    async (status) => {
      const me = await userWithProfile();
      const c = await rent(me);
      await ctx.prisma.financialCommitment.update({
        where: { id: c.id },
        data: { status },
      });
      const res = await patch(me, c.id, { amount: '1' }).expect(409);
      expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
    },
  );

  it.each([
    ['the currency', { currency: 'USD' }],
    ['the status', { status: 'PAUSED' }],
    ['a custom schedule', { frequency: 'CUSTOM' }],
    ['an empty name', { name: '  ' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const c = await rent(me);
    await patch(me, c.id, body).expect(400);
  });

  it("cannot edit another user's commitment (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await rent(other);
    await patch(me, theirs.id, { amount: '1' }).expect(404);
    const now = await ctx.prisma.financialCommitment.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.amount).toBe(120000n);
  });
});

describe('Commitment pause, resume, complete and cancel (Task 3.3.5)', () => {
  const act = (u: User, id: string, action: string) =>
    as(u, http().post(`/api/v1/commitments/${id}/${action}`)).send({});
  const rent = async (u: User) =>
    (
      await createCommitment(u, {
        name: 'Rent',
        amount: '120000',
        frequency: 'MONTHLY',
        nextDueDate: '2027-01-01',
      }).expect(201)
    ).body.data;

  it('pauses and resumes, idempotently', async () => {
    const me = await userWithProfile();
    const c = await rent(me);
    expect((await act(me, c.id, 'pause').expect(200)).body.data.status).toBe(
      'PAUSED',
    );
    expect((await act(me, c.id, 'pause').expect(200)).body.data.status).toBe(
      'PAUSED',
    );
    expect((await act(me, c.id, 'resume').expect(200)).body.data.status).toBe(
      'ACTIVE',
    );
    expect((await act(me, c.id, 'resume').expect(200)).body.data.status).toBe(
      'ACTIVE',
    );
  });

  it.each(['complete', 'cancel'] as const)(
    '%s keeps the record, cancels unpaid occurrences and leaves paid ones',
    async (action) => {
      const me = await userWithProfile();
      const c = await rent(me);
      const status = action === 'complete' ? 'COMPLETED' : 'CANCELLED';
      const [paid, upcoming] = await ctx.prisma.scheduledEvent.findMany({
        where: { commitmentId: c.id },
        orderBy: { dueDate: 'asc' },
        take: 2,
      });
      await as(me, http().post(`/api/v1/scheduled-events/${paid.id}/pay`))
        .send({ accountId: await newAccount(me) })
        .expect(201);
      const res = await act(me, c.id, action).expect(200);
      expect(res.body.data).toMatchObject({ id: c.id, status });
      await act(me, c.id, action).expect(200);
      const after = await ctx.prisma.scheduledEvent.findMany({
        where: { id: { in: [paid.id, upcoming.id] } },
        orderBy: { dueDate: 'asc' },
      });
      expect(after.map((e) => e.status)).toEqual(['PAID', 'CANCELLED']);
    },
  );

  it.each([
    ['resume', 'ACTIVE'],
    ['pause', 'PAUSED'],
  ] as const)('a finished commitment cannot %s (409)', async (action) => {
    const me = await userWithProfile();
    const c = await rent(me);
    await act(me, c.id, 'complete').expect(200);
    const res = await act(me, c.id, action).expect(409);
    expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
  });

  it('cannot cancel a completed commitment, or complete a cancelled one (409)', async () => {
    const me = await userWithProfile();
    const done = await rent(me);
    await act(me, done.id, 'complete').expect(200);
    await act(me, done.id, 'cancel').expect(409);
    const dropped = await rent(me);
    await act(me, dropped.id, 'cancel').expect(200);
    await act(me, dropped.id, 'complete').expect(409);
  });

  it("cannot change another user's commitment (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await rent(other);
    for (const action of ['pause', 'resume', 'complete', 'cancel']) {
      await act(me, theirs.id, action).expect(404);
    }
    const now = await ctx.prisma.financialCommitment.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.status).toBe('ACTIVE');
  });
});

/** Today plus `n` days, as YYYY-MM-DD (UTC calendar day). */
const day = (n: number) =>
  new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000 + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

describe('Commitment occurrence generation (Task 3.3.7)', () => {
  const dueDates = async (commitmentId: string) =>
    (
      await ctx.prisma.scheduledEvent.findMany({
        where: { commitmentId },
        orderBy: { dueDate: 'asc' },
      })
    ).map((e) => e.dueDate.toISOString().slice(0, 10));
  const events = (u: User, q = '') =>
    as(u, http().get(`/api/v1/scheduled-events${q}`));

  it('generates individual occurrences up to 90 days ahead', async () => {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Gym',
        amount: '5000',
        frequency: 'WEEKLY',
        nextDueDate: day(1),
      }).expect(201)
    ).body.data;
    expect(await dueDates(c.id)).toEqual(
      Array.from({ length: 13 }, (_, k) => day(1 + 7 * k)),
    );
    const one = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: c.id },
    });
    expect(one).toMatchObject({
      userId: me.id,
      type: 'EXPENSE',
      amount: 5000n,
      currency: 'GHS',
      status: 'EXPECTED',
      actualTransactionId: null,
    });
  });

  it('a one-time commitment has a single occurrence', async () => {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Fees',
        amount: '350000',
        frequency: 'ONE_TIME',
        nextDueDate: day(10),
      }).expect(201)
    ).body.data;
    expect(await dueDates(c.id)).toEqual([day(10)]);
  });

  it('fills in at most 90 days of past occurrences', async () => {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Transport',
        amount: '1000',
        frequency: 'DAILY',
        nextDueDate: day(-200),
      }).expect(201)
    ).body.data;
    const dates = await dueDates(c.id);
    expect([dates[0], dates.at(-1), dates.length]).toEqual([
      day(-90),
      day(90),
      181,
    ]);
  });

  it('retrying generation does not create duplicates, even concurrently', async () => {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Rent',
        amount: '120000',
        frequency: 'MONTHLY',
        nextDueDate: day(3),
      }).expect(201)
    ).body.data;
    const before = await dueDates(c.id);
    await events(me).expect(200);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => events(me)),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(await dueDates(c.id)).toEqual(before);
  });

  it('editing the schedule keeps existing occurrences and only extends it', async () => {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Gym',
        amount: '5000',
        frequency: 'WEEKLY',
        nextDueDate: day(1),
      }).expect(201)
    ).body.data;
    const before = await dueDates(c.id);
    await as(me, http().patch(`/api/v1/commitments/${c.id}`))
      .send({ nextDueDate: day(3), amount: '6000' })
      .expect(200);
    await events(me).expect(200);
    // Old dates (ending day 85) are kept; the new schedule adds day 87.
    expect(await dueDates(c.id)).toEqual([...before, day(87)]);
    const added = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: c.id, dueDate: new Date(day(87)) },
    });
    expect(added.amount).toBe(6000n);
  });

  it('paused commitments generate nothing; resuming fills the schedule', async () => {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Data',
        amount: '2000',
        frequency: 'MONTHLY',
        nextDueDate: day(1),
      }).expect(201)
    ).body.data;
    await ctx.prisma.scheduledEvent.deleteMany({
      where: { commitmentId: c.id },
    });
    await as(me, http().post(`/api/v1/commitments/${c.id}/pause`))
      .send({})
      .expect(200);
    await events(me).expect(200);
    expect(await dueDates(c.id)).toEqual([]);
    await as(me, http().post(`/api/v1/commitments/${c.id}/resume`))
      .send({})
      .expect(200);
    expect((await dueDates(c.id))[0]).toBe(day(1));
  });
});

describe('GET /api/v1/scheduled-events (Task 3.3.7, spec 12.1-12.2)', () => {
  it("lists the user's occurrences soonest first, with filters", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    await createCommitment(other, {
      name: 'Theirs',
      amount: '1',
      frequency: 'ONE_TIME',
      nextDueDate: day(2),
    }).expect(201);
    await createCommitment(me, {
      name: 'Fees',
      amount: '350000',
      frequency: 'ONE_TIME',
      nextDueDate: day(20),
    }).expect(201);
    await createCommitment(me, {
      name: 'Rent',
      amount: '120000',
      frequency: 'ONE_TIME',
      nextDueDate: day(5),
    }).expect(201);
    const res = await as(me, http().get('/api/v1/scheduled-events')).expect(
      200,
    );
    expect(
      res.body.data.map((e: { name: string; dueDate: string }) => [
        e.name,
        e.dueDate,
      ]),
    ).toEqual([
      ['Rent', day(5)],
      ['Fees', day(20)],
    ]);
    expect(res.body.data[0]).toMatchObject({
      type: 'EXPENSE',
      amount: '120000',
      currency: 'GHS',
      status: 'EXPECTED',
      actualTransactionId: null,
      expectedIncomeId: null,
    });
    const ranged = await as(
      me,
      http().get(
        `/api/v1/scheduled-events?startDate=${day(6)}&endDate=${day(30)}&status=EXPECTED`,
      ),
    ).expect(200);
    expect(ranged.body.data.map((e: { name: string }) => e.name)).toEqual([
      'Fees',
    ]);

    const one = await as(
      me,
      http().get(`/api/v1/scheduled-events/${res.body.data[0].id}`),
    ).expect(200);
    expect(one.body.data).toEqual(res.body.data[0]);
    await as(
      other,
      http().get(`/api/v1/scheduled-events/${res.body.data[0].id}`),
    ).expect(404);
  }, 60_000);

  it('lists only occurrences still to settle with open=true', async () => {
    const me = await userWithProfile();
    for (const [name, d] of [
      ['Paid', 1],
      ['Late', -3],
      ['Dropped', 4],
      ['Rent', 6],
    ] as const) {
      await createCommitment(me, {
        name,
        amount: '1000',
        frequency: 'ONE_TIME',
        nextDueDate: day(d),
      }).expect(201);
    }
    const all = await as(me, http().get('/api/v1/scheduled-events')).expect(
      200,
    );
    const idOf = (n: string) =>
      all.body.data.find((e: { name: string }) => e.name === n).id as string;
    await as(me, http().post(`/api/v1/scheduled-events/${idOf('Paid')}/pay`))
      .send({ accountId: await newAccount(me) })
      .expect(201);
    await ctx.prisma.scheduledEvent.update({
      where: { id: idOf('Dropped') },
      data: { status: 'CANCELLED' },
    });
    await ctx.prisma.scheduledEvent.update({
      where: { id: idOf('Late') },
      data: { status: 'OVERDUE' },
    });
    const open = await as(
      me,
      http().get('/api/v1/scheduled-events?open=true'),
    ).expect(200);
    expect(open.body.data.map((e: { name: string }) => e.name)).toEqual([
      'Late',
      'Rent',
    ]);
  }, 60_000);

  it.each([
    '?startDate=2027-02-01&endDate=2027-01-01',
    '?status=LATE',
    '?endDate=2027-02-30',
    '?open=1',
  ])('rejects %s (400)', async (q) => {
    const me = await userWithProfile();
    await as(me, http().get(`/api/v1/scheduled-events${q}`)).expect(400);
  });
});

describe('POST /api/v1/scheduled-events/:id/pay (Task 3.3.8)', () => {
  const pay = (u: User, id: string, body: object) =>
    as(u, http().post(`/api/v1/scheduled-events/${id}/pay`)).send(body);
  const balance = async (u: User, accountId: string) =>
    (await as(u, http().get(`/api/v1/accounts/${accountId}`)).expect(200)).body
      .data.balance;

  async function bill() {
    const me = await userWithProfile();
    const c = (
      await createCommitment(me, {
        name: 'Rent',
        amount: '120000',
        frequency: 'MONTHLY',
        nextDueDate: day(2),
      }).expect(201)
    ).body.data;
    const event = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: c.id, dueDate: new Date(day(2)) },
    });
    const bank = await newAccount(me, '500000');
    return { me, c, event, bank };
  }

  it('balances do not change until the occurrence is paid', async () => {
    const { me, bank } = await bill();
    expect(await balance(me, bank)).toBe('500000');
  });

  it('records the expense, marks the occurrence paid and links them', async () => {
    const { me, event, bank } = await bill();
    const res = await pay(me, event.id, {
      accountId: bank,
      paidAt: '2027-01-01T09:00:00Z',
    }).expect(201);
    expect(res.body.data).toEqual({
      eventId: event.id,
      transactionId: expect.any(String),
      status: 'PAID',
      amount: '120000',
      currency: 'GHS',
      paidAt: '2027-01-01T09:00:00.000Z',
    });
    expect(await balance(me, bank)).toBe('380000');
    const t = (
      await as(
        me,
        http().get(`/api/v1/transactions/${res.body.data.transactionId}`),
      ).expect(200)
    ).body.data;
    expect(t).toMatchObject({
      type: 'EXPENSE',
      accountId: bank,
      amount: '120000',
      description: 'Rent',
      accounting: { status: 'POSTED' },
    });
    const shown = (
      await as(me, http().get(`/api/v1/scheduled-events/${event.id}`)).expect(
        200,
      )
    ).body.data;
    expect(shown).toMatchObject({
      status: 'PAID',
      actualTransactionId: res.body.data.transactionId,
    });
  });

  it('records a different amount when that is what was paid', async () => {
    const { me, event, bank } = await bill();
    const res = await pay(me, event.id, {
      accountId: bank,
      amount: '100000',
    }).expect(201);
    expect(res.body.data.amount).toBe('100000');
    expect(await balance(me, bank)).toBe('400000');
    const now = await ctx.prisma.scheduledEvent.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(now.amount).toBe(120000n); // the plan is kept
  });

  it('cannot be paid twice: paying again returns the same payment', async () => {
    const { me, event, bank } = await bill();
    const first = await pay(me, event.id, { accountId: bank }).expect(201);
    const again = await pay(me, event.id, {
      accountId: bank,
      amount: '5',
    }).expect(201);
    expect(again.body.data).toEqual(first.body.data);
    expect(await balance(me, bank)).toBe('380000');
  });

  it('records money once under concurrent payments', async () => {
    const { me, event, bank } = await bill();
    const results = await Promise.all(
      Array.from({ length: 4 }, () => pay(me, event.id, { accountId: bank })),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.data.transactionId)).size).toBe(1);
    expect(await balance(me, bank)).toBe('380000');
  });

  it('supports Idempotency-Key, refusing reuse with a different payload', async () => {
    const { me, event, bank } = await bill();
    const key = crypto.randomUUID();
    await pay(me, event.id, { accountId: bank })
      .set('Idempotency-Key', key)
      .expect(201);
    await pay(me, event.id, { accountId: bank })
      .set('Idempotency-Key', key)
      .expect(201);
    const res = await pay(me, event.id, { accountId: bank, amount: '1' })
      .set('Idempotency-Key', key)
      .expect(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balance(me, bank)).toBe('380000');
  });

  it('changes nothing if the expense cannot be recorded', async () => {
    const { me, event, bank } = await bill();
    await as(me, http().patch(`/api/v1/accounts/${bank}`))
      .send({ isActive: false })
      .expect(200);
    const res = await pay(me, event.id, { accountId: bank }).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    const now = await ctx.prisma.scheduledEvent.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(now).toMatchObject({
      status: 'EXPECTED',
      actualTransactionId: null,
    });
  });

  it('cannot pay a cancelled occurrence (409)', async () => {
    const { me, c, event, bank } = await bill();
    await as(me, http().post(`/api/v1/commitments/${c.id}/cancel`))
      .send({})
      .expect(200);
    const res = await pay(me, event.id, { accountId: bank }).expect(409);
    expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
    expect(await balance(me, bank)).toBe('500000');
  });

  it("cannot pay another user's occurrence, or from another user's account", async () => {
    const mine = await bill();
    const theirs = await bill();
    await pay(mine.me, theirs.event.id, { accountId: mine.bank }).expect(404);
    await pay(mine.me, mine.event.id, { accountId: theirs.bank }).expect(404);
    expect(await balance(theirs.me, theirs.bank)).toBe('500000');
  });

  it('is protected by the database: PAID always has a linked transaction', async () => {
    const { event } = await bill();
    await expect(
      ctx.prisma.scheduledEvent.update({
        where: { id: event.id },
        data: { status: 'PAID' },
      }),
    ).rejects.toThrow(/scheduled_events_payment_check/);
  });
});
