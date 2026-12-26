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
