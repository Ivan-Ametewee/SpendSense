import request from 'supertest';
import { AffordabilityService } from '../../src/modules/affordability/affordability.service.js';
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
const DAY = 86_400_000;
const day = (offset: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + offset * DAY)
    .toISOString()
    .slice(0, 10);

/** 250000 in MoMo; "Monthly Rent" 100000 on day 13; salary 300000 (HIGH) on day 20. */
async function household(opening = '250000') {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path))
      .send(body)
      .then((r) => {
        if (r.status !== 201 && r.status !== 200) {
          throw new Error(`${path}: ${r.status} ${JSON.stringify(r.body)}`);
        }
        return r.body.data;
      });
  if (opening !== 'none') {
    await post('/api/v1/accounts', {
      name: 'MoMo',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
      openingBalance: opening,
    });
  }
  await post('/api/v1/commitments', {
    name: 'Monthly Rent',
    amount: '100000',
    currency: 'GHS',
    frequency: 'ONE_TIME',
    nextDueDate: day(13),
  });
  await post('/api/v1/expected-income', {
    amount: '300000',
    currency: 'GHS',
    expectedDate: day(20),
    confidence: 'HIGH',
  });
  return { me, post };
}

const assess = (userId: string, body: object) =>
  ctx.app
    .get(AffordabilityService)
    .assess(userId, { purchaseAmount: '80000', ...body });

describe('Affordability baseline and persistence (Tasks 7.1.3, 7.1.8)', () => {
  it('assesses on a stored snapshot and keeps the evidence', async () => {
    const { me } = await household();
    const txBefore = await ctx.prisma.transaction.count({
      where: { userId: me.id },
    });
    const a = await assess(me.id, {
      purchaseDate: day(1),
      description: 'New smartphone',
    });
    expect(a).toMatchObject({
      userId: me.id,
      snapshotId: expect.any(String),
      purchaseAmount: 80000n,
      currency: 'GHS',
      projectedPostPurchaseBalance: 170000n,
      lowestProjectedBalance: 70000n,
      safetyBuffer: 0n,
      status: 'POSSIBLE_WITH_CAUTION',
    });
    expect(a.assessmentData).toMatchObject({
      description: 'New smartphone',
      purchaseDate: day(1),
      horizonDays: 30,
      currentAvailableFunds: '250000',
      baselineLowestBalance: '150000',
      nextCriticalObligation: {
        name: 'Monthly Rent',
        amount: '100000',
        dueDate: day(13),
        type: 'COMMITMENT',
      },
      uncoveredObligations: [],
    });
    const snapshot = await ctx.prisma.financialSnapshot.findUniqueOrThrow({
      where: { id: a.snapshotId! },
    });
    expect(snapshot.userId).toBe(me.id);
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(txBefore);
  });

  it('covers the four outcomes', async () => {
    const { me } = await household();
    expect((await assess(me.id, { purchaseAmount: '10000' })).status).toBe(
      'COMFORTABLE',
    );
    const risky = await assess(me.id, { purchaseAmount: '200000' });
    expect(risky.status).toBe('NOT_RECOMMENDED');
    expect(
      (risky.assessmentData as { uncoveredObligations: { name: string }[] })
        .uncoveredObligations,
    ).toMatchObject([{ name: 'Monthly Rent' }]);
    const empty = await household('none');
    expect((await assess(empty.me.id, {})).status).toBe(
      'INSUFFICIENT_INFORMATION',
    );
  });

  it('rejects purchases outside the horizon or in another currency', async () => {
    const { me } = await household();
    await expect(
      assess(me.id, { purchaseDate: day(-1) }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      assess(me.id, { purchaseDate: day(7), horizonDays: 7 }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(assess(me.id, { currency: 'USD' })).rejects.toMatchObject({
      status: 400,
    });
    expect(
      await ctx.prisma.affordabilityAssessment.count({
        where: { userId: me.id },
      }),
    ).toBe(0);
  });
});

describe('Affordability endpoint (Task 7.3.1)', () => {
  it('assesses the spec 18.1 example and returns its shape', async () => {
    const { me } = await household();
    const res = await as(me, http().post('/api/v1/affordability/assess'))
      .send({
        purchaseAmount: '80000',
        currency: 'GHS',
        purchaseDate: day(1),
        description: 'New smartphone',
        horizonDays: 30,
      })
      .expect(201);
    expect(res.body.data).toEqual({
      assessmentId: expect.any(String),
      status: 'POSSIBLE_WITH_CAUTION',
      currency: 'GHS',
      purchaseAmount: '80000',
      description: 'New smartphone',
      purchaseDate: day(1),
      horizonDays: 30,
      currentAvailableFunds: '250000',
      projectedPostPurchaseBalance: '170000',
      lowestProjectedBalance: '70000',
      lowestBalanceDate: day(13),
      safetyBuffer: '0',
      safetyBufferBreached: false,
      nextCriticalObligation: {
        name: 'Monthly Rent',
        amount: '100000',
        dueDate: day(13),
      },
      uncoveredObligations: [],
      explanations: [
        'The purchase uses more than half of the money you could spend while keeping your safety buffer, leaving little room for surprises.',
      ],
      assumptions: expect.objectContaining({
        minimumIncomeConfidence: 'HIGH',
        safetyBuffer: '0',
      }),
      snapshotId: expect.any(String),
      calculatedAt: expect.any(String),
    });
  });

  it('lists history and returns details for the owner only', async () => {
    const { me } = await household();
    const send = (amount: string) =>
      as(me, http().post('/api/v1/affordability/assess'))
        .send({ purchaseAmount: amount })
        .expect(201);
    const a = (await send('1000')).body.data;
    const b = (await send('2000')).body.data;
    const history = (
      await as(me, http().get('/api/v1/affordability/history')).expect(200)
    ).body.data;
    expect(
      history.map((h: { assessmentId: string }) => h.assessmentId),
    ).toEqual([b.assessmentId, a.assessmentId]);
    const one = await as(
      me,
      http().get(`/api/v1/affordability/${a.assessmentId}`),
    ).expect(200);
    expect(one.body.data).toEqual(a);
    const other = await household();
    await as(
      other.me,
      http().get(`/api/v1/affordability/${a.assessmentId}`),
    ).expect(404);
    expect(
      (
        await as(other.me, http().get('/api/v1/affordability/history')).expect(
          200,
        )
      ).body.data,
    ).toEqual([]);
  });

  it('validates the request', async () => {
    const { me } = await household();
    const send = (body: object) =>
      as(me, http().post('/api/v1/affordability/assess')).send(body);
    await send({}).expect(400);
    await send({ purchaseAmount: '-5' }).expect(400);
    const res = await send({
      purchaseAmount: '100',
      purchaseDate: day(40),
    }).expect(400);
    expect(res.body.error.details[0].field).toBe('purchaseDate');
  });
});

describe('Affordability acceptance (Task 7.3.3)', () => {
  const assessHttp = (me: User, body: object) =>
    as(me, http().post('/api/v1/affordability/assess'))
      .send(body)
      .expect(201)
      .then((r) => r.body.data);
  const figures = (a: Record<string, unknown>) => {
    const { assessmentId: _a, snapshotId: _s, calculatedAt: _c, ...rest } = a;
    return rest;
  };

  it('is deterministic: the same records and request give the same result', async () => {
    const { me } = await household();
    const body = { purchaseAmount: '80000', purchaseDate: day(1) };
    expect(figures(await assessHttp(me, body))).toEqual(
      figures(await assessHttp(me, body)),
    );
  });

  it('distinguishes every outcome over HTTP', async () => {
    const { me } = await household();
    const status = async (amount: string) =>
      (await assessHttp(me, { purchaseAmount: amount })).status;
    expect(await status('10000')).toBe('COMFORTABLE');
    expect(await status('80000')).toBe('POSSIBLE_WITH_CAUTION');
    expect(await status('200000')).toBe('NOT_RECOMMENDED');
    const empty = await household('none');
    const none = await assessHttp(empty.me, { purchaseAmount: '100' });
    expect(none).toMatchObject({
      status: 'INSUFFICIENT_INFORMATION',
      explanations: [
        'Add your cash, bank or Mobile Money accounts so the purchase can be assessed against real balances.',
      ],
    });
  });

  it('respects the safety buffer and explains the breach', async () => {
    const { me } = await household();
    await as(me, http().patch('/api/v1/preferences'))
      .send({ safetyBuffer: '100000' })
      .expect(200);
    const a = await assessHttp(me, {
      purchaseAmount: '80000',
      purchaseDate: day(1),
    });
    expect(a).toMatchObject({
      status: 'POSSIBLE_WITH_CAUTION',
      safetyBuffer: '100000',
      safetyBufferBreached: true,
    });
    expect(a.explanations[0]).toBe(
      `Your balance is projected to dip to GHS 700.00 on ${day(13)}, below your GHS 1000.00 safety buffer.`,
    );
  });

  it('names an unpaid debt repayment and explains uncertain income is not counted', async () => {
    const { me, post } = await household('120000');
    await post('/api/v1/debts', {
      name: 'Loan from Ama',
      type: 'MONEY_OWED',
      principalAmount: '50000',
      currency: 'GHS',
      dueDate: day(3),
    });
    await post('/api/v1/expected-income', {
      amount: '500000',
      currency: 'GHS',
      expectedDate: day(2),
      confidence: 'MEDIUM',
    });
    const a = await assessHttp(me, {
      purchaseAmount: '100000',
      purchaseDate: day(1),
    });
    expect(a.status).toBe('NOT_RECOMMENDED');
    expect(a.uncoveredObligations).toMatchObject([
      {
        name: 'Loan from Ama',
        amount: '50000',
        dueDate: day(3),
        type: 'DEBT_REPAYMENT',
      },
      {
        name: 'Monthly Rent',
        amount: '100000',
        dueDate: day(13),
        type: 'COMMITMENT',
      },
    ]);
    expect(a.explanations).toContain(
      'Expected income you are not yet sure about is not counted, so the projection is cautious.',
    );
  });

  it('changes no real records', async () => {
    const { me } = await household();
    const real = async () => [
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
      (await as(me, http().get('/api/v1/accounts')).expect(200)).body.data,
    ];
    const before = await real();
    await assessHttp(me, { purchaseAmount: '200000' });
    expect(await real()).toEqual(before);
  });
});
