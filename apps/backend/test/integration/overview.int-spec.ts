import request from 'supertest';
import { FinancialSummaryService } from '../../src/modules/overview/financial-summary.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
let summary: FinancialSummaryService;
beforeAll(async () => {
  ctx = await createApiApp();
  summary = ctx.app.get(FinancialSummaryService);
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const plain = (m: ReadonlyMap<string, bigint>) => Object.fromEntries(m);

async function userWithProfile() {
  const u = await ctx.newUser();
  await as(u, http().post('/api/v1/users/me')).send({}).expect(201);
  return u;
}

async function account(
  u: User,
  accountType: string,
  openingBalance: string,
  currency = 'GHS',
) {
  return (
    await as(u, http().post('/api/v1/accounts'))
      .send({
        name: `${accountType} ${openingBalance}`,
        accountType,
        currency,
        openingBalance,
      })
      .expect(201)
  ).body.data.id as string;
}

describe('Total liquid balance (Task 4.1.1)', () => {
  it('sums cash, bank and mobile money, excluding savings and other assets', async () => {
    const me = await userWithProfile();
    await account(me, 'CASH', '10000');
    await account(me, 'BANK', '200000');
    await account(me, 'MOBILE_MONEY', '40000');
    await account(me, 'SAVINGS', '50000');
    await account(me, 'OTHER', '99999');
    expect(plain(await summary.liquidBalance(me.id))).toEqual({ GHS: 250000n });
  });

  it('follows posted activity, and still counts deactivated accounts', async () => {
    const me = await userWithProfile();
    const momo = await account(me, 'MOBILE_MONEY', '40000');
    await as(me, http().post('/api/v1/transactions'))
      .send({
        accountId: momo,
        type: 'EXPENSE',
        amount: '15000',
        currency: 'GHS',
        transactionDate: new Date().toISOString(),
      })
      .expect(201);
    await as(me, http().patch(`/api/v1/accounts/${momo}`))
      .send({ isActive: false })
      .expect(200);
    expect(plain(await summary.liquidBalance(me.id))).toEqual({ GHS: 25000n });
  });

  it('is empty for a user without accounts, and never sees other users', async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    await account(other, 'BANK', '500');
    expect(plain(await summary.liquidBalance(me.id))).toEqual({});
  });
});
