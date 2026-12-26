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

const createGoal = (u: User, body: object) =>
  as(u, http().post('/api/v1/savings-goals')).send({
    name: 'Emergency Fund',
    targetAmount: '2000000',
    currency: 'GHS',
    ...body,
  });

describe('POST /api/v1/savings-goals (Task 3.4.1)', () => {
  it('creates a goal without touching balances', async () => {
    const me = await userWithProfile();
    const res = await createGoal(me, {
      name: ' Emergency Fund ',
      targetDate: '2027-12-31',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Emergency Fund',
      targetAmount: '2000000',
      currency: 'GHS',
      targetDate: '2027-12-31',
      status: 'ACTIVE',
      progress: {
        savedAmount: '0',
        remainingAmount: '2000000',
        percentComplete: 0,
        achieved: false,
      },
      createdAt: expect.any(String),
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.ledgerAccount.count({
        where: { userId: me.id, name: 'Emergency Fund' },
      }),
    ).toBe(0);
  });

  it('allows a goal without a deadline', async () => {
    const me = await userWithProfile();
    const res = await createGoal(me, {}).expect(201);
    expect(res.body.data.targetDate).toBeNull();
  });

  it.each([
    ['a zero target', { targetAmount: '0' }],
    ['a decimal target', { targetAmount: '10.50' }],
    ['an empty name', { name: '   ' }],
    ['an impossible date', { targetDate: '2027-02-30' }],
    ['a status', { status: 'ARCHIVED' }],
    ['a current amount', { currentAmount: '5000' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createGoal(me, body).expect(400);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createGoal(me, { currency: 'USD' }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await createGoal(me, {}).expect(404);
  });
});

describe('GET /api/v1/savings-goals (Task 3.4.2)', () => {
  const list = (u: User, q = '') =>
    as(u, http().get(`/api/v1/savings-goals${q}`));
  const names = (r: request.Response) =>
    r.body.data.map((g: { name: string }) => g.name);

  async function goals() {
    const me = await userWithProfile();
    const add = async (name: string, targetDate?: string) =>
      (await createGoal(me, { name, targetDate }).expect(201)).body.data
        .id as string;
    const ids = {
      laptop: await add('Laptop', '2027-06-30'),
      rainy: await add('Rainy day'),
      fees: await add('School fees', '2027-01-10'),
      car: await add('Car'),
      old: await add('Old phone', '2027-02-01'),
    };
    await ctx.prisma.savingsGoal.update({
      where: { id: ids.old },
      data: { status: 'ARCHIVED' },
    });
    return { me, ids };
  }

  it("lists the user's active goals, nearest deadline first", async () => {
    const { me } = await goals();
    await goals(); // another user
    const res = await list(me).expect(200);
    expect(names(res)).toEqual(['School fees', 'Laptop', 'Car', 'Rainy day']);
    expect(res.body.data[0]).toMatchObject({
      targetAmount: '2000000',
      status: 'ACTIVE',
    });
  }, 60_000);

  it('includes archived goals when asked', async () => {
    const { me } = await goals();
    expect(names(await list(me, '?includeArchived=true').expect(200))).toEqual([
      'School fees',
      'Old phone',
      'Laptop',
      'Car',
      'Rainy day',
    ]);
    await list(me, '?includeArchived=yes').expect(400);
  }, 60_000);

  it("gets one goal, and hides other users' goals (404)", async () => {
    const { me, ids } = await goals();
    const other = await userWithProfile();
    const res = await as(
      me,
      http().get(`/api/v1/savings-goals/${ids.fees}`),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      id: ids.fees,
      name: 'School fees',
      targetDate: '2027-01-10',
    });
    await as(other, http().get(`/api/v1/savings-goals/${ids.fees}`)).expect(
      404,
    );
    await as(me, http().get('/api/v1/savings-goals/not-a-uuid')).expect(404);
  }, 60_000);
});

describe('PATCH /api/v1/savings-goals/:id (Task 3.4.3)', () => {
  const patch = (u: User, id: string, body: object) =>
    as(u, http().patch(`/api/v1/savings-goals/${id}`)).send(body);

  it('updates the name, target and deadline', async () => {
    const me = await userWithProfile();
    const g = (await createGoal(me, { targetDate: '2027-12-31' }).expect(201))
      .body.data;
    const res = await patch(me, g.id, {
      name: 'Six months of expenses',
      targetAmount: '3000000',
      targetDate: '2028-06-30',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      id: g.id,
      name: 'Six months of expenses',
      targetAmount: '3000000',
      targetDate: '2028-06-30',
      currency: 'GHS',
      status: 'ACTIVE',
    });
  });

  it('removes the deadline with null, and leaves it when omitted', async () => {
    const me = await userWithProfile();
    const g = (await createGoal(me, { targetDate: '2027-12-31' }).expect(201))
      .body.data;
    expect(
      (await patch(me, g.id, { name: 'X' }).expect(200)).body.data.targetDate,
    ).toBe('2027-12-31');
    expect(
      (await patch(me, g.id, { targetDate: null }).expect(200)).body.data
        .targetDate,
    ).toBeNull();
  });

  it.each([
    ['the currency', { currency: 'USD' }],
    ['progress', { currentAmount: '5000' }],
    ['the status', { status: 'ARCHIVED' }],
    ['a zero target', { targetAmount: '0' }],
    ['an impossible date', { targetDate: '2027-02-30' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const g = (await createGoal(me, {}).expect(201)).body.data;
    await patch(me, g.id, body).expect(400);
  });

  it('refuses to edit an archived goal (409)', async () => {
    const me = await userWithProfile();
    const g = (await createGoal(me, {}).expect(201)).body.data;
    await ctx.prisma.savingsGoal.update({
      where: { id: g.id },
      data: { status: 'ARCHIVED' },
    });
    const res = await patch(me, g.id, { name: 'X' }).expect(409);
    expect(res.body.error.code).toBe('INVALID_FINANCIAL_STATE');
  });

  it("cannot edit another user's goal (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = (await createGoal(other, {}).expect(201)).body.data;
    await patch(me, theirs.id, { name: 'Mine now' }).expect(404);
    const now = await ctx.prisma.savingsGoal.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.name).toBe('Emergency Fund');
  });
});

describe('POST /api/v1/savings-goals/:id/archive (Task 3.4.4)', () => {
  const archive = (u: User, id: string) =>
    as(u, http().post(`/api/v1/savings-goals/${id}/archive`)).send({});

  it('archives a goal, keeping it on record and out of the default list', async () => {
    const me = await userWithProfile();
    const g = (await createGoal(me, {}).expect(201)).body.data;
    const res = await archive(me, g.id).expect(200);
    expect(res.body.data).toMatchObject({ id: g.id, status: 'ARCHIVED' });
    expect((await archive(me, g.id).expect(200)).body.data.status).toBe(
      'ARCHIVED',
    );
    const listed = await as(me, http().get('/api/v1/savings-goals')).expect(
      200,
    );
    expect(listed.body.data).toEqual([]);
    await as(me, http().get(`/api/v1/savings-goals/${g.id}`)).expect(200);
  });

  it("cannot archive another user's goal (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = (await createGoal(other, {}).expect(201)).body.data;
    await archive(me, theirs.id).expect(404);
    const now = await ctx.prisma.savingsGoal.findUniqueOrThrow({
      where: { id: theirs.id },
    });
    expect(now.status).toBe('ACTIVE');
  });

  it('the database only allows ACTIVE or ARCHIVED', async () => {
    const me = await userWithProfile();
    const g = (await createGoal(me, {}).expect(201)).body.data;
    await expect(
      ctx.prisma.savingsGoal.update({
        where: { id: g.id },
        data: { status: 'ACHIEVED' },
      }),
    ).rejects.toThrow(/savings_goals_status_check/);
  });
});

describe('Savings goal progress (Task 3.4.5)', () => {
  const account = async (u: User, name: string, openingBalance = '0') =>
    (
      await as(u, http().post('/api/v1/accounts'))
        .send({
          name,
          accountType: name === 'Savings' ? 'SAVINGS' : 'BANK',
          currency: 'GHS',
          openingBalance,
        })
        .expect(201)
    ).body.data.id as string;
  const transfer = async (u: User, from: string, to: string, amount: string) =>
    (
      await as(u, http().post('/api/v1/transactions/transfers'))
        .send({
          sourceAccountId: from,
          destinationAccountId: to,
          amount,
          currency: 'GHS',
          transactionDate: new Date().toISOString(),
        })
        .expect(201)
    ).body.data.transactionId as string;
  const contribute = (
    goalId: string,
    amount: bigint,
    transactionId: string | null,
  ) =>
    ctx.prisma.savingsContribution.create({
      data: {
        savingsGoalId: goalId,
        amount,
        currency: 'GHS',
        transactionId,
        contributedAt: new Date(),
      },
    });
  const progressOf = async (u: User, goalId: string) =>
    (await as(u, http().get(`/api/v1/savings-goals/${goalId}`)).expect(200))
      .body.data.progress;

  it('is calculated from recorded contributions', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'Bank', '5000000');
    const savings = await account(me, 'Savings');
    const g = (await createGoal(me, { targetAmount: '1000000' }).expect(201))
      .body.data;
    await contribute(
      g.id,
      250000n,
      await transfer(me, bank, savings, '250000'),
    );
    await contribute(
      g.id,
      150000n,
      await transfer(me, bank, savings, '150000'),
    );
    expect(await progressOf(me, g.id)).toEqual({
      savedAmount: '400000',
      remainingAmount: '600000',
      percentComplete: 40,
      achieved: false,
    });
    const listed = await as(me, http().get('/api/v1/savings-goals')).expect(
      200,
    );
    expect(listed.body.data[0].progress.savedAmount).toBe('400000');
  });

  it('is achieved once contributions reach the target', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'Bank', '5000000');
    const savings = await account(me, 'Savings');
    const g = (await createGoal(me, { targetAmount: '100000' }).expect(201))
      .body.data;
    await contribute(
      g.id,
      120000n,
      await transfer(me, bank, savings, '120000'),
    );
    expect(await progressOf(me, g.id)).toEqual({
      savedAmount: '120000',
      remainingAmount: '0',
      percentComplete: 100,
      achieved: true,
    });
  });

  it('ignores contributions whose transfer was reversed or never recorded', async () => {
    const me = await userWithProfile();
    const bank = await account(me, 'Bank', '5000000');
    const savings = await account(me, 'Savings');
    const g = (await createGoal(me, { targetAmount: '1000000' }).expect(201))
      .body.data;
    await contribute(
      g.id,
      100000n,
      await transfer(me, bank, savings, '100000'),
    );
    const mistaken = await transfer(me, bank, savings, '300000');
    await contribute(g.id, 300000n, mistaken);
    await contribute(g.id, 50000n, null);
    expect((await progressOf(me, g.id)).savedAmount).toBe('400000');
    await as(me, http().post(`/api/v1/transactions/${mistaken}/reverse`))
      .send({})
      .expect(201);
    expect((await progressOf(me, g.id)).savedAmount).toBe('100000');
  });

  it('cannot be edited directly', async () => {
    const me = await userWithProfile();
    const g = (await createGoal(me, {}).expect(201)).body.data;
    await as(me, http().patch(`/api/v1/savings-goals/${g.id}`))
      .send({ progress: { savedAmount: '2000000' } })
      .expect(400);
    expect((await progressOf(me, g.id)).savedAmount).toBe('0');
  });
});

describe('POST /api/v1/savings-goals/:id/contributions (Task 3.4.6)', () => {
  const account = async (
    u: User,
    name: string,
    accountType: string,
    openingBalance = '0',
  ) =>
    (
      await as(u, http().post('/api/v1/accounts'))
        .send({ name, accountType, currency: 'GHS', openingBalance })
        .expect(201)
    ).body.data.id as string;
  const balance = async (u: User, accountId: string) =>
    (await as(u, http().get(`/api/v1/accounts/${accountId}`)).expect(200)).body
      .data.balance;
  const contribute = (u: User, goalId: string, body: object) =>
    as(u, http().post(`/api/v1/savings-goals/${goalId}/contributions`)).send({
      amount: '20000',
      currency: 'GHS',
      ...body,
    });

  async function setup() {
    const me = await userWithProfile();
    const momo = await account(me, 'MoMo', 'MOBILE_MONEY', '100000');
    const savings = await account(me, 'Savings', 'SAVINGS');
    const goal = (await createGoal(me, { targetAmount: '100000' }).expect(201))
      .body.data;
    return {
      me,
      momo,
      savings,
      goal,
      route: { sourceAccountId: momo, destinationAccountId: savings },
    };
  }

  it('records a transfer between accounts, linked to the goal', async () => {
    const { me, momo, savings, goal, route } = await setup();
    const res = await contribute(me, goal.id, {
      ...route,
      contributedAt: '2026-12-19T10:00:00Z',
    }).expect(201);
    expect(res.body.data).toEqual({
      contributionId: expect.any(String),
      savingsGoalId: goal.id,
      transactionId: expect.any(String),
      amount: '20000',
      currency: 'GHS',
      contributedAt: '2026-12-19T10:00:00.000Z',
      status: 'RECORDED',
    });
    expect([await balance(me, momo), await balance(me, savings)]).toEqual([
      '80000',
      '20000',
    ]);

    const t = (
      await as(
        me,
        http().get(`/api/v1/transactions/${res.body.data.transactionId}`),
      ).expect(200)
    ).body.data;
    expect(t).toMatchObject({
      type: 'TRANSFER',
      accountId: momo,
      destinationAccountId: savings,
      amount: '20000',
      accounting: { status: 'POSTED' },
    });
    // A transfer, not income or expense: nothing posts to 4000/5000.
    const pnl = await ctx.prisma.journalLine.count({
      where: {
        journalEntry: { transactionId: t.id },
        ledgerAccount: { code: { in: ['4000', '5000'] } },
      },
    });
    expect(pnl).toBe(0);
    const g = (
      await as(me, http().get(`/api/v1/savings-goals/${goal.id}`)).expect(200)
    ).body.data;
    expect(g.progress).toMatchObject({
      savedAmount: '20000',
      percentComplete: 20,
    });
  });

  it('with an Idempotency-Key, a retry is recorded once; reuse with another payload is 409', async () => {
    const { me, momo, goal, route } = await setup();
    const key = crypto.randomUUID();
    const first = await contribute(me, goal.id, route)
      .set('Idempotency-Key', key)
      .expect(201);
    const concurrent = await Promise.all(
      Array.from({ length: 3 }, () =>
        contribute(me, goal.id, route).set('Idempotency-Key', key),
      ),
    );
    for (const r of concurrent) expect(r.body.data).toEqual(first.body.data);
    const res = await contribute(me, goal.id, { ...route, amount: '1' })
      .set('Idempotency-Key', key)
      .expect(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balance(me, momo)).toBe('80000');
    expect(
      await ctx.prisma.savingsContribution.count({
        where: { savingsGoalId: goal.id },
      }),
    ).toBe(1);
  });

  it('without a key, each call is a new contribution', async () => {
    const { me, goal, route } = await setup();
    await contribute(me, goal.id, route).expect(201);
    await contribute(me, goal.id, route).expect(201);
    expect(
      await ctx.prisma.savingsContribution.count({
        where: { savingsGoalId: goal.id },
      }),
    ).toBe(2);
  });

  it('changes nothing if the transfer cannot be recorded', async () => {
    const { me, momo, goal, route } = await setup();
    await as(me, http().patch(`/api/v1/accounts/${momo}`))
      .send({ isActive: false })
      .expect(200);
    const res = await contribute(me, goal.id, route).expect(422);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(
      await ctx.prisma.savingsContribution.count({
        where: { savingsGoalId: goal.id },
      }),
    ).toBe(0);
  });

  it('refuses archived goals (409) and a different currency (422)', async () => {
    const { me, goal, route } = await setup();
    const wrong = await contribute(me, goal.id, {
      ...route,
      currency: 'USD',
    }).expect(422);
    expect(wrong.body.error.code).toBe('ACCOUNT_CURRENCY_MISMATCH');
    await as(me, http().post(`/api/v1/savings-goals/${goal.id}/archive`))
      .send({})
      .expect(200);
    await contribute(me, goal.id, route).expect(409);
  });

  it('refuses moving money from an account to itself', async () => {
    const { me, momo, goal } = await setup();
    const res = await contribute(me, goal.id, {
      sourceAccountId: momo,
      destinationAccountId: momo,
    });
    expect([400, 422]).toContain(res.status);
    expect(
      await ctx.prisma.savingsContribution.count({
        where: { savingsGoalId: goal.id },
      }),
    ).toBe(0);
  });

  it("cannot contribute to another user's goal, or with their accounts (404)", async () => {
    const mine = await setup();
    const theirs = await setup();
    await contribute(mine.me, theirs.goal.id, mine.route).expect(404);
    await contribute(mine.me, mine.goal.id, theirs.route).expect(404);
    await contribute(mine.me, mine.goal.id, {
      sourceAccountId: mine.momo,
      destinationAccountId: theirs.savings,
    }).expect(404);
    expect(await balance(theirs.me, theirs.momo)).toBe('100000');
    expect(await balance(mine.me, mine.momo)).toBe('100000');
  });
});
