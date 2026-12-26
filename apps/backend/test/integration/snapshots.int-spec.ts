import request from 'supertest';
import { SnapshotService } from '../../src/modules/forecasting/snapshot.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
let snapshots: SnapshotService;
beforeAll(async () => {
  ctx = await createApiApp();
  snapshots = ctx.app.get(SnapshotService);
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

async function user() {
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
  const account = (accountType: string, openingBalance: string) =>
    post('/api/v1/accounts', {
      name: accountType,
      accountType,
      currency: 'GHS',
      openingBalance,
    }).then((a) => a.id as string);
  return { me, post, account };
}

describe('Snapshot creation (Task 5.2.1)', () => {
  it('records the position, safety buffer and calculation version', async () => {
    const { me, post, account } = await user();
    await account('BANK', '250000');
    await post('/api/v1/debts', {
      name: 'Loan',
      type: 'MONEY_OWED',
      principalAmount: '40000',
      currency: 'GHS',
      dueDate: day(5),
    });
    await ctx.prisma.userPreference.update({
      where: { userId: me.id },
      data: { safetyBuffer: 20000n },
    });
    const now = new Date();
    const s = await snapshots.create(me.id, 'GHS', now);
    expect(s).toMatchObject({
      userId: me.id,
      currency: 'GHS',
      snapshotDate: now,
      totalLiquidAssets: 250000n,
      totalLiabilities: 40000n,
      availableFunds: 210000n,
      safetyBuffer: 20000n,
      calculationVersion: 'snapshot/1.0.0',
    });
  });
});

describe('Snapshot account balances (Task 5.2.2)', () => {
  it('captures each liquid account balance from the ledger, and nothing else', async () => {
    const { me, post, account } = await user();
    const bank = await account('BANK', '250000');
    const momo = await account('MOBILE_MONEY', '30000');
    await account('SAVINGS', '90000');
    await account('OTHER', '5000');
    await post('/api/v1/transactions', {
      accountId: momo,
      type: 'EXPENSE',
      amount: '12000',
      currency: 'GHS',
      transactionDate: new Date().toISOString(),
    });
    const s = await snapshots.create(me.id, 'GHS');
    const byId = (a: { accountId: string }, b: { accountId: string }) =>
      a.accountId.localeCompare(b.accountId);
    expect(
      s.accounts
        .map(({ accountId, balance, currency }) => ({
          accountId,
          balance,
          currency,
        }))
        .sort(byId),
    ).toEqual(
      [
        { accountId: bank, balance: 250000n, currency: 'GHS' },
        { accountId: momo, balance: 18000n, currency: 'GHS' },
      ].sort(byId),
    );
    expect(s.totalLiquidAssets).toBe(268000n);
  });

  it('a user without accounts gets an empty snapshot', async () => {
    const { me } = await user();
    const s = await snapshots.create(me.id, 'GHS');
    expect([s.accounts, s.totalLiquidAssets]).toEqual([[], 0n]);
  });
});

const ofType = (s: { events: { eventType: string }[] }, ...types: string[]) =>
  s.events.filter((e) => types.includes(e.eventType));

describe('Snapshot commitments (Task 5.2.3)', () => {
  it('captures unpaid bills within 90 days, tracing each to its occurrence', async () => {
    const { me, post, account } = await user();
    const bank = await account('BANK', '900000');
    const bill = (
      name: string,
      amount: string,
      due: number,
      extra: object = {},
    ) =>
      post('/api/v1/commitments', {
        name,
        amount,
        currency: 'GHS',
        frequency: 'ONE_TIME',
        nextDueDate: day(due),
        ...extra,
      });
    const rent = await bill('Rent', '150000', 3);
    await bill('Concert', '9000', 4, { isMandatory: false });
    await bill('Late', '7000', -2);
    await bill('Far', '5000', 95);
    const gym = await bill('Gym', '15000', 3);
    await post(`/api/v1/commitments/${gym.id}/pause`, {});
    const water = await bill('Water', '3000', 5);
    const occurrences = (
      await as(me, http().get('/api/v1/scheduled-events')).expect(200)
    ).body.data as { id: string; commitmentId: string }[];
    const occ = (c: { id: string }) =>
      occurrences.find((e) => e.commitmentId === c.id)!.id;
    await post(`/api/v1/scheduled-events/${occ(water)}/pay`, {
      accountId: bank,
    });

    const s = await snapshots.create(me.id, 'GHS');
    const events = ofType(
      s,
      'COMMITMENT',
      'EXPECTED_EXPENSE',
    ) as typeof s.events;
    expect(
      events.map((e) => [
        e.eventType,
        e.amount,
        e.eventDate.toISOString().slice(0, 10),
      ]),
    ).toEqual([
      ['COMMITMENT', 7000n, day(-2)],
      ['COMMITMENT', 150000n, day(3)],
      ['EXPECTED_EXPENSE', 9000n, day(4)],
    ]);
    expect(events[1].sourceId).toBe(occ(rent));
  });

  it('expands recurring bills across the horizon', async () => {
    const { me, post } = await user();
    await post('/api/v1/commitments', {
      name: 'Data',
      amount: '2000',
      currency: 'GHS',
      frequency: 'MONTHLY',
      nextDueDate: day(10),
    });
    const s = await snapshots.create(me.id, 'GHS');
    expect(ofType(s, 'COMMITMENT')).toHaveLength(3); // days 10, ~40, ~70; the 4th (98+) is beyond
  });
});

describe('Snapshot expected income (Task 5.2.4)', () => {
  it('captures open expected income with its confidence, never received or cancelled', async () => {
    const { me, post, account } = await user();
    const bank = await account('BANK', '1000');
    const expect_ = (amount: string, due: number, extra: object = {}) =>
      post('/api/v1/expected-income', {
        amount,
        currency: 'GHS',
        expectedDate: day(due),
        ...extra,
      });
    const salary = await expect_('500000', 10, { confidence: 'HIGH' });
    await expect_('80000', 4, { confidence: 'LOW' });
    await expect_('60000', -3); // overdue, MEDIUM by default
    const confirmed = await expect_('20000', 6, { confidence: 'HIGH' });
    await as(me, http().patch(`/api/v1/expected-income/${confirmed.id}`))
      .send({ status: 'CONFIRMED' })
      .expect(200);
    const received = await expect_('11000', 2);
    await post(`/api/v1/expected-income/${received.id}/receive`, {
      accountId: bank,
    });
    const cancelled = await expect_('12000', 2);
    await post(`/api/v1/expected-income/${cancelled.id}/cancel`, {});
    await expect_('13000', 95);

    const s = await snapshots.create(me.id, 'GHS');
    const income = ofType(
      s,
      'EXPECTED_INCOME',
      'CONFIRMED_INCOME',
    ) as typeof s.events;
    expect(
      income.map((e) => [
        e.eventType,
        e.amount,
        e.confidence,
        e.eventDate.toISOString().slice(0, 10),
      ]),
    ).toEqual([
      ['EXPECTED_INCOME', 60000n, 'MEDIUM', day(-3)],
      ['EXPECTED_INCOME', 80000n, 'LOW', day(4)],
      ['CONFIRMED_INCOME', 20000n, 'HIGH', day(6)],
      ['EXPECTED_INCOME', 500000n, 'HIGH', day(10)],
    ]);
    expect(income[3].sourceId).toBe(salary.id);
  });
});

describe('Snapshot debt information (Task 5.2.5)', () => {
  it('captures outstanding owed debts due within the horizon', async () => {
    const { me, post, account } = await user();
    const bank = await account('BANK', '900000');
    const debt = (
      name: string,
      type: string,
      principal: string,
      due: number | null,
      extra = {},
    ) =>
      post('/api/v1/debts', {
        name,
        type,
        principalAmount: principal,
        currency: 'GHS',
        ...(due === null ? {} : { dueDate: day(due) }),
        ...extra,
      });
    const loan = await debt('Loan', 'MONEY_OWED', '100000', 20, {
      accountId: bank,
    });
    await post(`/api/v1/debts/${loan.id}/payments`, {
      accountId: bank,
      amount: '30000',
      currency: 'GHS',
      paymentDate: new Date().toISOString(),
    });
    const late = await debt('Late', 'MONEY_OWED', '8000', -4);
    const paid = await debt('Paid', 'MONEY_OWED', '5000', 7, {
      accountId: bank,
    });
    await post(`/api/v1/debts/${paid.id}/payments`, {
      accountId: bank,
      amount: '5000',
      currency: 'GHS',
      paymentDate: new Date().toISOString(),
    });
    await debt('Someday', 'MONEY_OWED', '9000', null);
    await debt('Far', 'MONEY_OWED', '9000', 120);
    await debt('Kofi', 'MONEY_LENT', '15000', 3, { accountId: bank });

    const s = await snapshots.create(me.id, 'GHS');
    expect(
      ofType(s, 'DEBT_REPAYMENT').map((e) => {
        const ev = e as (typeof s.events)[number];
        return [
          ev.sourceId,
          ev.amount,
          ev.status,
          ev.eventDate.toISOString().slice(0, 10),
        ];
      }),
    ).toEqual([
      [late.id, 8000n, 'OVERDUE', day(-4)],
      [loan.id, 70000n, 'EXPECTED', day(20)],
    ]);
  });
});

describe('Snapshot provenance and immutability (Task 5.2.6)', () => {
  it('fingerprints the captured data: unchanged data, same version', async () => {
    const { me, post, account } = await user();
    const bank = await account('BANK', '250000');
    const first = await snapshots.create(me.id, 'GHS');
    const again = await snapshots.create(me.id, 'GHS');
    expect(first.sourceVersion).toMatch(/^sha256:/);
    expect(again.sourceVersion).toBe(first.sourceVersion);
    await post('/api/v1/transactions', {
      accountId: bank,
      type: 'EXPENSE',
      amount: '100',
      currency: 'GHS',
      transactionDate: new Date().toISOString(),
    });
    expect((await snapshots.create(me.id, 'GHS')).sourceVersion).not.toBe(
      first.sourceVersion,
    );
  });

  it('refuses any change to a snapshot or its rows', async () => {
    const { me, post, account } = await user();
    await account('BANK', '250000');
    await post('/api/v1/commitments', {
      name: 'Rent',
      amount: '1000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(3),
    });
    const s = await snapshots.create(me.id, 'GHS');
    await expect(
      ctx.prisma.financialSnapshot.update({
        where: { id: s.id },
        data: { availableFunds: 1n },
      }),
    ).rejects.toThrow(/immutable/);
    await expect(
      ctx.prisma.snapshotAccount.update({
        where: { id: s.accounts[0].id },
        data: { balance: 1n },
      }),
    ).rejects.toThrow(/immutable/);
    await expect(
      ctx.prisma.snapshotEvent.update({
        where: { id: s.events[0].id },
        data: { amount: 1n },
      }),
    ).rejects.toThrow(/immutable/);
  });
});
