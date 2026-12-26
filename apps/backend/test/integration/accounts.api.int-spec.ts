import request from 'supertest';
import { JournalService } from '../../src/modules/accounting/application/services/journal.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());

async function userWithProfile() {
  const u = await ctx.newUser();
  await http()
    .post('/api/v1/users/me')
    .set('Authorization', `Bearer ${u.token}`)
    .send({})
    .expect(201);
  return u;
}

const createAccount = (token: string, body: object) =>
  http()
    .post('/api/v1/accounts')
    .set('Authorization', `Bearer ${token}`)
    .send(body);

describe('POST /api/v1/accounts', () => {
  it.each(['CASH', 'BANK', 'MOBILE_MONEY'])(
    'creates a %s account',
    async (type) => {
      const me = await userWithProfile();
      const res = await createAccount(me.token, {
        name: '  My account ',
        accountType: type,
        currency: 'GHS',
      }).expect(201);
      expect(res.body).toEqual({
        success: true,
        data: {
          id: expect.any(String),
          name: 'My account',
          accountType: type,
          currency: 'GHS',
          openingBalance: '0',
          isActive: true,
        },
      });
    },
  );

  it('gives each account its own ledger account under its group', async () => {
    const me = await userWithProfile();
    const a = await createAccount(me.token, {
      name: 'MTN MoMo',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
    }).expect(201);
    const b = await createAccount(me.token, {
      name: 'Telecel Cash',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
    }).expect(201);
    const ledgers = await ctx.prisma.ledgerAccount.findMany({
      where: { financialAccountId: { in: [a.body.data.id, b.body.data.id] } },
      orderBy: { code: 'asc' },
    });
    expect(
      ledgers.map((l) => [l.code, l.name, l.accountType, l.userId]),
    ).toEqual([
      ['1020-001', 'MTN MoMo', 'ASSET', me.id],
      ['1020-002', 'Telecel Cash', 'ASSET', me.id],
    ]);
  });

  it('allocates distinct ledger codes for concurrent creations', async () => {
    const me = await userWithProfile();
    const results = await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        createAccount(me.token, {
          name: `Bank ${i}`,
          accountType: 'BANK',
          currency: 'GHS',
        }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    const codes = (
      await ctx.prisma.ledgerAccount.findMany({
        where: { userId: me.id, code: { startsWith: '1010-' } },
      })
    ).map((l) => l.code);
    expect(new Set(codes).size).toBe(4);
  });

  it.each([
    ['a missing name', { accountType: 'CASH', currency: 'GHS' }],
    ['a blank name', { name: '   ', accountType: 'CASH', currency: 'GHS' }],
    ['an unknown type', { name: 'X', accountType: 'CRYPTO', currency: 'GHS' }],
    [
      'a malformed currency',
      { name: 'X', accountType: 'CASH', currency: 'cedi' },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const res = await createAccount(me.token, body).expect(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createAccount(me.token, {
      name: 'Dollar account',
      accountType: 'BANK',
      currency: 'USD',
    }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it('requires a profile first (404)', async () => {
    const me = await ctx.newUser();
    await createAccount(me.token, {
      name: 'Cash',
      accountType: 'CASH',
      currency: 'GHS',
    }).expect(404);
  });

  it('requires authentication', () =>
    http()
      .post('/api/v1/accounts')
      .send({ name: 'Cash', accountType: 'CASH', currency: 'GHS' })
      .expect(401));
});

describe('GET /api/v1/accounts', () => {
  async function userWithAccounts() {
    const me = await userWithProfile();
    const make = (name: string, accountType: string) =>
      createAccount(me.token, { name, accountType, currency: 'GHS' }).expect(
        201,
      );
    const cash = (await make('Wallet', 'CASH')).body.data;
    const bank = (await make('GCB', 'BANK')).body.data;
    const momo = (await make('MTN MoMo', 'MOBILE_MONEY')).body.data;
    await ctx.prisma.account.update({
      where: { id: bank.id },
      data: { isActive: false },
    });
    return { me, cash, bank, momo };
  }
  const list = (token: string, query = '') =>
    http()
      .get(`/api/v1/accounts${query}`)
      .set('Authorization', `Bearer ${token}`);

  it("lists only the user's own accounts, oldest first", async () => {
    const { me, cash, bank, momo } = await userWithAccounts();
    await userWithAccounts(); // someone else's
    const res = await list(me.token).expect(200);
    expect(res.body.data.map((a: { id: string }) => a.id)).toEqual([
      cash.id,
      bank.id,
      momo.id,
    ]);
  });

  it.each([
    ['?active=true', ['Wallet', 'MTN MoMo']],
    ['?active=false', ['GCB']],
    ['?accountType=MOBILE_MONEY', ['MTN MoMo']],
    ['?currency=GHS&accountType=CASH', ['Wallet']],
    ['?currency=USD', []],
  ])('filters with %s', async (query, names) => {
    const { me } = await userWithAccounts();
    const res = await list(me.token, query).expect(200);
    expect(res.body.data.map((a: { name: string }) => a.name)).toEqual(names);
  });

  it.each(['?active=yes', '?accountType=CRYPTO', '?userId=x'])(
    'rejects an invalid filter %s (400)',
    async (query) => {
      const { me } = await userWithAccounts();
      await list(me.token, query).expect(400);
    },
  );

  it('returns an empty list for a user with no accounts', async () => {
    const me = await userWithProfile();
    expect((await list(me.token).expect(200)).body.data).toEqual([]);
  });
});

describe('GET /api/v1/accounts/:accountId', () => {
  it("returns one of the user's accounts", async () => {
    const me = await userWithProfile();
    const created = (
      await createAccount(me.token, {
        name: 'Wallet',
        accountType: 'CASH',
        currency: 'GHS',
      }).expect(201)
    ).body.data;
    const res = await http()
      .get(`/api/v1/accounts/${created.id}`)
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    expect(res.body.data).toEqual({ ...created, balance: '0' });
  });

  it.each(['not-a-uuid', crypto.randomUUID()])(
    'answers 404 for an unknown id (%s)',
    async (id) => {
      const me = await userWithProfile();
      const res = await http()
        .get(`/api/v1/accounts/${id}`)
        .set('Authorization', `Bearer ${me.token}`)
        .expect(404);
      expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
    },
  );
});

describe('PATCH /api/v1/accounts/:accountId', () => {
  async function account() {
    const me = await userWithProfile();
    const created = (
      await createAccount(me.token, {
        name: 'Wallet',
        accountType: 'CASH',
        currency: 'GHS',
      }).expect(201)
    ).body.data;
    return { me, created };
  }
  const patch = (token: string, id: string, body: object) =>
    http()
      .patch(`/api/v1/accounts/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('renames and deactivates an account, keeping its ledger account in step', async () => {
    const { me, created } = await account();
    const res = await patch(me.token, created.id, {
      name: ' Main wallet ',
      isActive: false,
    }).expect(200);
    expect(res.body.data).toEqual({
      ...created,
      name: 'Main wallet',
      isActive: false,
    });
    const ledger = await ctx.prisma.ledgerAccount.findUniqueOrThrow({
      where: { financialAccountId: created.id },
    });
    expect([ledger.name, ledger.isActive]).toEqual(['Main wallet', false]);
  });

  it('changes only the fields sent', async () => {
    const { me, created } = await account();
    const res = await patch(me.token, created.id, { isActive: false }).expect(
      200,
    );
    expect(res.body.data.name).toBe('Wallet');
  });

  it.each([
    ['the currency', { currency: 'USD' }],
    ['the account type', { accountType: 'BANK' }],
    ['the opening balance', { openingBalance: '100' }],
    ['the owner', { userId: crypto.randomUUID() }],
    ['a blank name', { name: '  ' }],
    ['a non-boolean active flag', { isActive: 'no' }],
  ])('refuses to change %s (400)', async (_label, body) => {
    const { me, created } = await account();
    await patch(me.token, created.id, body).expect(400);
    const now = await ctx.prisma.account.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect([now.name, now.currency, now.accountType, now.userId]).toEqual([
      'Wallet',
      'GHS',
      'CASH',
      me.id,
    ]);
  });

  it('answers 404 for an unknown account', async () => {
    const { me } = await account();
    await patch(me.token, crypto.randomUUID(), { name: 'X' }).expect(404);
  });
});

describe('Opening balance', () => {
  async function postedLines(accountId: string) {
    const ledger = await ctx.prisma.ledgerAccount.findUniqueOrThrow({
      where: { financialAccountId: accountId },
    });
    const entries = await ctx.prisma.journalEntry.findMany({
      where: { lines: { some: { ledgerAccountId: ledger.id } } },
      include: {
        lines: { include: { ledgerAccount: true } },
        transaction: true,
      },
    });
    return { ledger, entries };
  }

  it('posts a balanced entry against opening balance equity', async () => {
    const me = await userWithProfile();
    const res = await createAccount(me.token, {
      name: 'MTN Mobile Money',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
      openingBalance: '250000',
    }).expect(201);
    expect(res.body.data.openingBalance).toBe('250000');

    const { ledger, entries } = await postedLines(res.body.data.id);
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry!.status).toBe('POSTED');
    expect(entry!.transaction).toMatchObject({
      type: 'ADJUSTMENT',
      source: 'SYSTEM',
      status: 'POSTED',
      amount: 250000n,
      accountId: res.body.data.id,
    });
    const byCode = Object.fromEntries(
      entry!.lines.map((l) => [
        l.ledgerAccount.code,
        [l.debitAmount, l.creditAmount],
      ]),
    );
    expect(byCode).toEqual({
      [ledger.code]: [250000n, 0n],
      '3000': [0n, 250000n],
    });
  });

  it.each([undefined, '0'])(
    'posts nothing when the opening balance is %s',
    async (openingBalance) => {
      const me = await userWithProfile();
      const res = await createAccount(me.token, {
        name: 'Wallet',
        accountType: 'CASH',
        currency: 'GHS',
        openingBalance,
      }).expect(201);
      expect(res.body.data.openingBalance).toBe('0');
      expect((await postedLines(res.body.data.id)).entries).toEqual([]);
    },
  );

  it.each(['-100', '25.50', 'lots'])(
    'rejects %j (400)',
    async (openingBalance) => {
      const me = await userWithProfile();
      await createAccount(me.token, {
        name: 'Wallet',
        accountType: 'CASH',
        currency: 'GHS',
        openingBalance,
      }).expect(400);
      expect(await ctx.prisma.account.count({ where: { userId: me.id } })).toBe(
        0,
      );
    },
  );

  it('creates nothing if the opening balance cannot be posted', async () => {
    const me = await userWithProfile();
    await ctx.prisma.ledgerAccount.deleteMany({
      where: { userId: me.id, code: '3000' },
    });
    await createAccount(me.token, {
      name: 'Wallet',
      accountType: 'CASH',
      currency: 'GHS',
      openingBalance: '100',
    }).expect(422);
    expect(await ctx.prisma.account.count({ where: { userId: me.id } })).toBe(
      0,
    );
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
  });
});

describe('Account balance', () => {
  /** A user with a MoMo account opened at GH₵100.00. */
  async function openedAccount() {
    const me = await userWithProfile();
    const account = (
      await createAccount(me.token, {
        name: 'MoMo',
        accountType: 'MOBILE_MONEY',
        currency: 'GHS',
        openingBalance: '10000',
      }).expect(201)
    ).body.data;
    const ledger = await ctx.prisma.ledgerAccount.findUniqueOrThrow({
      where: { financialAccountId: account.id },
    });
    const expenses = await ctx.prisma.ledgerAccount.findUniqueOrThrow({
      where: { userId_code: { userId: me.id, code: '5000' } },
    });
    return { me, account, ledger, expenses };
  }

  /** A draft expense paid from the account (not yet posted). */
  async function draftExpense(
    o: Awaited<ReturnType<typeof openedAccount>>,
    amount: string,
  ) {
    const transaction = await ctx.prisma.transaction.create({
      data: {
        userId: o.me.id,
        accountId: o.account.id,
        type: 'EXPENSE',
        amount: BigInt(amount),
        currency: 'GHS',
        transactionDate: new Date(),
      },
    });
    return ctx.app.get(JournalService).createDraft(o.me.id, transaction.id, {
      entryDate: new Date(),
      currency: 'GHS',
      lines: [
        {
          ledgerAccountId: o.expenses.id,
          debitAmount: amount,
          currency: 'GHS',
        },
        { ledgerAccountId: o.ledger.id, creditAmount: amount, currency: 'GHS' },
      ],
    });
  }

  const balanceOf = async (token: string, id: string) =>
    (
      await http()
        .get(`/api/v1/accounts/${id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body.data.balance;

  it('starts at the posted opening balance', async () => {
    const o = await openedAccount();
    expect(await balanceOf(o.me.token, o.account.id)).toBe('10000');
  });

  it('ignores draft entries', async () => {
    const o = await openedAccount();
    await draftExpense(o, '2550');
    expect(await balanceOf(o.me.token, o.account.id)).toBe('10000');
  });

  it('matches the sum of posted ledger activity', async () => {
    const o = await openedAccount();
    const journal = ctx.app.get(JournalService);
    for (const amount of ['2550', '1450']) {
      const draft = await draftExpense(o, amount);
      await journal.post(o.me.id, draft.id);
    }
    await draftExpense(o, '999'); // still a draft
    const sums = await ctx.prisma.journalLine.aggregate({
      where: {
        ledgerAccountId: o.ledger.id,
        journalEntry: { status: 'POSTED' },
      },
      _sum: { debitAmount: true, creditAmount: true },
    });
    const expected = sums._sum.debitAmount! - sums._sum.creditAmount!;
    expect(expected).toBe(6000n);
    expect(await balanceOf(o.me.token, o.account.id)).toBe(expected.toString());
  });

  it('can go negative (e.g. overspending recorded after the fact)', async () => {
    const o = await openedAccount();
    const draft = await draftExpense(o, '15000');
    await ctx.app.get(JournalService).post(o.me.id, draft.id);
    expect(await balanceOf(o.me.token, o.account.id)).toBe('-5000');
  });

  it('is included for every account in the list', async () => {
    const o = await openedAccount();
    await createAccount(o.me.token, {
      name: 'Wallet',
      accountType: 'CASH',
      currency: 'GHS',
    }).expect(201);
    const res = await http()
      .get('/api/v1/accounts')
      .set('Authorization', `Bearer ${o.me.token}`)
      .expect(200);
    expect(
      res.body.data.map((a: { name: string; balance: string }) => [
        a.name,
        a.balance,
      ]),
    ).toEqual([
      ['MoMo', '10000'],
      ['Wallet', '0'],
    ]);
  });
});

describe('GET /api/v1/accounts/:accountId/transactions', () => {
  async function accountWithHistory() {
    const me = await userWithProfile();
    const make = async (name: string) =>
      (
        await createAccount(me.token, {
          name,
          accountType: 'CASH',
          currency: 'GHS',
        }).expect(201)
      ).body.data.id as string;
    const accountId = await make('Wallet');
    const otherAccountId = await make('Other');
    // Two share a timestamp to exercise the id tie-breaker.
    const dates = [
      '2026-12-01T08:00:00Z',
      '2026-12-03T08:00:00Z',
      '2026-12-03T08:00:00Z',
      '2026-12-05T08:00:00Z',
      '2026-12-02T08:00:00Z',
    ];
    for (const [i, d] of dates.entries()) {
      await ctx.prisma.transaction.create({
        data: {
          userId: me.id,
          accountId,
          type: 'EXPENSE',
          amount: BigInt(100 * (i + 1)),
          currency: 'GHS',
          transactionDate: new Date(d),
        },
      });
    }
    await ctx.prisma.transaction.create({
      data: {
        userId: me.id,
        accountId: otherAccountId,
        type: 'EXPENSE',
        amount: 1n,
        currency: 'GHS',
        transactionDate: new Date('2026-12-04T08:00:00Z'),
      },
    });
    return { me, accountId };
  }
  const history = (token: string, id: string, query = '') =>
    http()
      .get(`/api/v1/accounts/${id}/transactions${query}`)
      .set('Authorization', `Bearer ${token}`);

  type Row = { id: string; transactionDate: string };
  const key = (r: Row) => `${r.transactionDate}|${r.id}`;

  it('lists only this account, newest first by default', async () => {
    const { me, accountId } = await accountWithHistory();
    const res = await history(me.token, accountId).expect(200);
    const rows: Row[] = res.body.data;
    expect(rows).toHaveLength(5);
    expect(rows.map(key)).toEqual(rows.map(key).sort().reverse());
    expect(res.body.pagination).toEqual({
      limit: 20,
      hasMore: false,
      nextCursor: null,
    });
    expect(res.body.data[0]).toMatchObject({
      type: 'EXPENSE',
      amount: '400',
      currency: 'GHS',
      transactionDate: '2026-12-05T08:00:00.000Z',
    });
  });

  it('supports chronological order', async () => {
    const { me, accountId } = await accountWithHistory();
    const rows: Row[] = (
      await history(me.token, accountId, '?order=asc').expect(200)
    ).body.data;
    expect(rows.map(key)).toEqual(rows.map(key).sort());
  });

  it.each(['desc', 'asc'])(
    'pages through every row exactly once (%s)',
    async (order) => {
      const { me, accountId } = await accountWithHistory();
      const all = (
        await history(me.token, accountId, `?order=${order}`).expect(200)
      ).body.data.map((r: Row) => r.id);
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const q: string = `?order=${order}&limit=2${cursor ? `&cursor=${cursor}` : ''}`;
        const res = await history(me.token, accountId, q).expect(200);
        expect(res.body.data.length).toBeLessThanOrEqual(2);
        seen.push(...res.body.data.map((r: Row) => r.id));
        cursor = res.body.pagination.nextCursor;
      } while (cursor);
      expect(seen).toEqual(all);
    },
  );

  it.each(['?limit=0', '?limit=101', '?order=up', '?cursor=bogus'])(
    'rejects %s (400)',
    async (query) => {
      const { me, accountId } = await accountWithHistory();
      await history(me.token, accountId, query).expect(400);
    },
  );

  it('answers 404 for an unknown account', async () => {
    const me = await userWithProfile();
    await history(me.token, crypto.randomUUID()).expect(404);
  });
});
