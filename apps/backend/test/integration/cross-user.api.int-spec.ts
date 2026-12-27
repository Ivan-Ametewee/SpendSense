import { generateKeyPair } from 'jose';
import request from 'supertest';
import { createApiApp } from './api-app.js';

// Cross-user access attempts against every user-scoped endpoint.
// Each new financial endpoint must add its cases here (Task 1.4.3).
let ctx: Awaited<ReturnType<typeof createApiApp>>;
let alice: Awaited<ReturnType<typeof ctx.newUser>>;
let bob: Awaited<ReturnType<typeof ctx.newUser>>;

beforeAll(async () => {
  ctx = await createApiApp();
  alice = await ctx.newUser();
  bob = await ctx.newUser();
  for (const u of [alice, bob]) {
    await request(ctx.app.getHttpServer())
      .post('/api/v1/users/me')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ fullName: u === alice ? 'Alice' : 'Bob' })
      .expect(201);
  }
  await ctx.prisma.userPreference.update({
    where: { userId: bob.id },
    data: { safetyBuffer: 77_700n },
  });
});
afterAll(() => ctx.close());

/** One of Bob's financial accounts. */
async function bobAccountId() {
  const res = await request(ctx.app.getHttpServer())
    .post('/api/v1/accounts')
    .set('Authorization', `Bearer ${bob.token}`)
    .send({ name: "Bob's wallet", accountType: 'CASH', currency: 'GHS' })
    .expect(201);
  return res.body.data.id as string;
}

const server = () => ctx.app.getHttpServer();
const asAlice = (r: request.Test) =>
  r.set('Authorization', `Bearer ${alice.token}`);

describe('Cross-user access', () => {
  it('ignores another user id in query parameters when reading a profile', async () => {
    const res = await asAlice(
      request(server()).get(`/api/v1/users/me?userId=${bob.id}&id=${bob.id}`),
    ).expect(200);
    expect(res.body.data.id).toBe(alice.id);
  });

  it.each(['get', 'patch'] as const)(
    'offers no route that addresses a profile by id (%s)',
    async (method) => {
      await asAlice(
        request(server())[method](`/api/v1/users/${bob.id}`),
      ).expect(404);
    },
  );

  it.each(['x-user-id', 'x-supabase-user', 'x-forwarded-user'])(
    'ignores a spoofed %s header',
    async (header) => {
      const res = await asAlice(request(server()).get('/api/v1/preferences'))
        .set(header, bob.id)
        .expect(200);
      expect(res.body.data.safetyBuffer).toBe('0');
    },
  );

  it('cannot modify another user via ids in the body', async () => {
    await asAlice(request(server()).patch('/api/v1/preferences'))
      .send({ userId: bob.id, safetyBuffer: '1' })
      .expect(400);
    await asAlice(request(server()).patch('/api/v1/users/me'))
      .send({ id: bob.id, fullName: 'Hacked' })
      .expect(400);
    const bobNow = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: bob.id },
      include: { preference: true },
    });
    expect(bobNow.fullName).toBe('Bob');
    expect(bobNow.preference?.safetyBuffer).toBe(77_700n);
  });

  it('cannot impersonate a user with a token for their id signed by another key', async () => {
    const forged = await ctx.auth.sign(bob.id, {
      key: (await generateKeyPair('ES256')).privateKey,
    });
    await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${forged}`)
      .expect(401);
  });

  it("cannot read another user's account by id (404, not 403)", async () => {
    const id = await bobAccountId();
    const res = await asAlice(
      request(server()).get(`/api/v1/accounts/${id}`),
    ).expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it("never lists another user's accounts", async () => {
    const id = await bobAccountId();
    const res = await asAlice(request(server()).get('/api/v1/accounts')).expect(
      200,
    );
    expect(res.body.data.map((a: { id: string }) => a.id)).not.toContain(id);
  });

  it("cannot update another user's account", async () => {
    const id = await bobAccountId();
    await asAlice(request(server()).patch(`/api/v1/accounts/${id}`))
      .send({ name: 'Hacked', isActive: false })
      .expect(404);
    const [account, ledger] = await Promise.all([
      ctx.prisma.account.findUniqueOrThrow({ where: { id } }),
      ctx.prisma.ledgerAccount.findUniqueOrThrow({
        where: { financialAccountId: id },
      }),
    ]);
    expect([account.name, account.isActive]).toEqual(["Bob's wallet", true]);
    expect([ledger.name, ledger.isActive]).toEqual(["Bob's wallet", true]);
  });

  it("cannot read another user's account history", async () => {
    const id = await bobAccountId();
    await asAlice(
      request(server()).get(`/api/v1/accounts/${id}/transactions`),
    ).expect(404);
  });

  it("cannot read another user's transaction", async () => {
    const accountId = await bobAccountId();
    const created = await request(server())
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        accountId,
        type: 'INCOME',
        amount: '100',
        currency: 'GHS',
        transactionDate: '2026-12-19T10:30:00Z',
      })
      .expect(201);
    await asAlice(
      request(server()).get(`/api/v1/transactions/${created.body.data.id}`),
    ).expect(404);
  });

  it("cannot read, edit or archive another user's categories", async () => {
    const bobs = await ctx.prisma.transactionCategory.findFirstOrThrow({
      where: { userId: bob.id, name: 'Transport' },
    });
    const listed = await asAlice(
      request(server()).get('/api/v1/categories'),
    ).expect(200);
    expect(listed.body.data.map((c: { id: string }) => c.id)).not.toContain(
      bobs.id,
    );
    await asAlice(request(server()).patch(`/api/v1/categories/${bobs.id}`))
      .send({ name: 'Hacked' })
      .expect(404);
    await asAlice(
      request(server()).delete(`/api/v1/categories/${bobs.id}`),
    ).expect(404);
    const now = await ctx.prisma.transactionCategory.findUniqueOrThrow({
      where: { id: bobs.id },
    });
    expect([now.name, now.isActive]).toEqual(['Transport', true]);
  });

  it("cannot read or act on another user's income records", async () => {
    const asBob = (r: request.Test) =>
      r.set('Authorization', `Bearer ${bob.token}`);
    const source = (
      await asBob(request(server()).post('/api/v1/income'))
        .send({ name: 'Job', frequency: 'MONTHLY', currency: 'GHS' })
        .expect(201)
    ).body.data;
    const expected = (
      await asBob(request(server()).post('/api/v1/expected-income'))
        .send({ amount: '1000', currency: 'GHS', expectedDate: '2027-01-25' })
        .expect(201)
    ).body.data;
    const aliceAccount = (
      await asAlice(request(server()).post('/api/v1/accounts'))
        .send({ name: 'Mine', accountType: 'CASH', currency: 'GHS' })
        .expect(201)
    ).body.data;

    await asAlice(request(server()).get(`/api/v1/income/${source.id}`)).expect(
      404,
    );
    const sources = await asAlice(
      request(server()).get('/api/v1/income'),
    ).expect(200);
    expect(sources.body.data.map((x: { id: string }) => x.id)).not.toContain(
      source.id,
    );
    const listed = await asAlice(
      request(server()).get('/api/v1/expected-income'),
    ).expect(200);
    expect(listed.body.data.map((x: { id: string }) => x.id)).not.toContain(
      expected.id,
    );
    await asAlice(
      request(server()).patch(`/api/v1/expected-income/${expected.id}`),
    )
      .send({ amount: '1' })
      .expect(404);
    await asAlice(
      request(server()).post(`/api/v1/expected-income/${expected.id}/cancel`),
    )
      .send({})
      .expect(404);
    await asAlice(
      request(server()).post(`/api/v1/expected-income/${expected.id}/receive`),
    )
      .send({ accountId: aliceAccount.id })
      .expect(404);
    const now = await ctx.prisma.expectedIncome.findUniqueOrThrow({
      where: { id: expected.id },
    });
    expect([now.status, now.amount]).toEqual(['EXPECTED', 1000n]);
  });

  it("cannot read or act on another user's commitments and occurrences", async () => {
    const asBob = (r: request.Test) =>
      r.set('Authorization', `Bearer ${bob.token}`);
    const commitment = (
      await asBob(request(server()).post('/api/v1/commitments'))
        .send({
          name: 'Rent',
          amount: '1000',
          currency: 'GHS',
          frequency: 'ONE_TIME',
          nextDueDate: '2027-01-25',
        })
        .expect(201)
    ).body.data;
    const event = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: commitment.id },
    });
    const aliceAccount = (
      await asAlice(request(server()).post('/api/v1/accounts'))
        .send({ name: 'Mine', accountType: 'CASH', currency: 'GHS' })
        .expect(201)
    ).body.data;

    await asAlice(
      request(server()).get(`/api/v1/commitments/${commitment.id}`),
    ).expect(404);
    const listed = await asAlice(
      request(server()).get('/api/v1/commitments'),
    ).expect(200);
    expect(listed.body.data.map((x: { id: string }) => x.id)).not.toContain(
      commitment.id,
    );
    await asAlice(
      request(server()).patch(`/api/v1/commitments/${commitment.id}`),
    )
      .send({ amount: '1' })
      .expect(404);
    for (const action of ['pause', 'resume', 'complete', 'cancel']) {
      await asAlice(
        request(server()).post(
          `/api/v1/commitments/${commitment.id}/${action}`,
        ),
      )
        .send({})
        .expect(404);
    }
    await asAlice(
      request(server()).get(`/api/v1/scheduled-events/${event.id}`),
    ).expect(404);
    const events = await asAlice(
      request(server()).get('/api/v1/scheduled-events'),
    ).expect(200);
    expect(events.body.data.map((x: { id: string }) => x.id)).not.toContain(
      event.id,
    );
    await asAlice(
      request(server()).post(`/api/v1/scheduled-events/${event.id}/pay`),
    )
      .send({ accountId: aliceAccount.id })
      .expect(404);
    const now = await ctx.prisma.scheduledEvent.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect([now.status, now.actualTransactionId]).toEqual(['EXPECTED', null]);
    const plan = await ctx.prisma.financialCommitment.findUniqueOrThrow({
      where: { id: commitment.id },
    });
    expect([plan.status, plan.amount]).toEqual(['ACTIVE', 1000n]);
  });

  it("cannot read or act on another user's savings goals", async () => {
    const asBob = (r: request.Test) =>
      r.set('Authorization', `Bearer ${bob.token}`);
    const goal = (
      await asBob(request(server()).post('/api/v1/savings-goals'))
        .send({ name: 'Fund', targetAmount: '1000', currency: 'GHS' })
        .expect(201)
    ).body.data;
    const mine = async (name: string) =>
      (
        await asAlice(request(server()).post('/api/v1/accounts'))
          .send({
            name,
            accountType: 'CASH',
            currency: 'GHS',
            openingBalance: '5000',
          })
          .expect(201)
      ).body.data.id as string;
    const [a, b] = [await mine('A'), await mine('B')];

    await asAlice(
      request(server()).get(`/api/v1/savings-goals/${goal.id}`),
    ).expect(404);
    const listed = await asAlice(
      request(server()).get('/api/v1/savings-goals'),
    ).expect(200);
    expect(listed.body.data.map((x: { id: string }) => x.id)).not.toContain(
      goal.id,
    );
    await asAlice(request(server()).patch(`/api/v1/savings-goals/${goal.id}`))
      .send({ name: 'Mine' })
      .expect(404);
    await asAlice(
      request(server()).post(`/api/v1/savings-goals/${goal.id}/archive`),
    )
      .send({})
      .expect(404);
    await asAlice(
      request(server()).post(`/api/v1/savings-goals/${goal.id}/contributions`),
    )
      .send({
        amount: '100',
        currency: 'GHS',
        sourceAccountId: a,
        destinationAccountId: b,
      })
      .expect(404);
    const now = await ctx.prisma.savingsGoal.findUniqueOrThrow({
      where: { id: goal.id },
    });
    expect([now.name, now.status]).toEqual(['Fund', 'ACTIVE']);
    expect(
      await ctx.prisma.savingsContribution.count({
        where: { savingsGoalId: goal.id },
      }),
    ).toBe(0);
  });

  it("cannot read or act on another user's debts", async () => {
    const asBob = (r: request.Test) =>
      r.set('Authorization', `Bearer ${bob.token}`);
    const debt = (
      await asBob(request(server()).post('/api/v1/debts'))
        .send({
          name: 'Loan',
          type: 'MONEY_OWED',
          principalAmount: '1000',
          currency: 'GHS',
        })
        .expect(201)
    ).body.data;
    const aliceAccount = (
      await asAlice(request(server()).post('/api/v1/accounts'))
        .send({
          name: 'Mine',
          accountType: 'CASH',
          currency: 'GHS',
          openingBalance: '5000',
        })
        .expect(201)
    ).body.data;

    await asAlice(request(server()).get(`/api/v1/debts/${debt.id}`)).expect(
      404,
    );
    const listed = await asAlice(request(server()).get('/api/v1/debts')).expect(
      200,
    );
    expect(listed.body.data.map((x: { id: string }) => x.id)).not.toContain(
      debt.id,
    );
    await asAlice(request(server()).patch(`/api/v1/debts/${debt.id}`))
      .send({ name: 'Mine' })
      .expect(404);
    await asAlice(request(server()).post(`/api/v1/debts/${debt.id}/payments`))
      .send({ amount: '100', currency: 'GHS', accountId: aliceAccount.id })
      .expect(404);
    const now = await ctx.prisma.debt.findUniqueOrThrow({
      where: { id: debt.id },
    });
    expect([now.name, now.outstandingAmount]).toEqual(['Loan', 1000n]);
    expect(
      await ctx.prisma.debtPayment.count({ where: { debtId: debt.id } }),
    ).toBe(0);
  });

  it("cannot read, change, recalculate or delete another user's scenario", async () => {
    await bobAccountId();
    const day = new Date().toISOString().slice(0, 10);
    const scenario = (
      await request(server())
        .post('/api/v1/scenarios')
        .set('Authorization', `Bearer ${bob.token}`)
        .send({
          name: 'Phone',
          events: [
            {
              type: 'ONE_TIME_EXPENSE',
              amount: '5000',
              currency: 'GHS',
              eventDate: day,
            },
          ],
        })
        .expect(201)
    ).body.data.scenarioId as string;
    const path = `/api/v1/scenarios/${scenario}`;
    await asAlice(request(server()).get(path)).expect(404);
    await asAlice(request(server()).get(`${path}/results`)).expect(404);
    await asAlice(request(server()).post(`${path}/recalculate`)).expect(404);
    await asAlice(request(server()).patch(path))
      .send({ name: 'Mine' })
      .expect(404);
    await asAlice(request(server()).delete(path)).expect(404);
    const still = await ctx.prisma.scenario.findUniqueOrThrow({
      where: { id: scenario },
    });
    expect(still.name).toBe('Phone');
  });
});
