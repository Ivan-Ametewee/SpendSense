import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { ChartOfAccountsService } from '../../src/modules/accounting/application/services/chart-of-accounts.service.js';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../../src/modules/accounting/domain/chart-of-accounts.js';
import { createUser, withRollback } from './db-helpers.js';

const prisma = new PrismaService(new ConfigService(process.env));
const service = new ChartOfAccountsService(prisma);
afterAll(() => prisma.$disconnect());

describe('ChartOfAccountsService.initialize', () => {
  it('gives a new user every system account in their currency', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await service.initialize(user.id, 'GHS', tx);
      const accounts = await tx.ledgerAccount.findMany({
        where: { userId: user.id },
        orderBy: { code: 'asc' },
      });
      expect(accounts.map((a) => a.code)).toEqual(
        DEFAULT_CHART_OF_ACCOUNTS.map((a) => a.code).sort(),
      );
      expect(accounts.every((a) => a.isSystem && a.currency === 'GHS')).toBe(
        true,
      );
    }));

  it('is safe to retry', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await service.initialize(user.id, 'GHS', tx);
      await service.initialize(user.id, 'GHS', tx);
      expect(await tx.ledgerAccount.count({ where: { userId: user.id } })).toBe(
        DEFAULT_CHART_OF_ACCOUNTS.length,
      );
    }));

  it('fills in only what is missing after a partial run', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const [first] = DEFAULT_CHART_OF_ACCOUNTS;
      await tx.ledgerAccount.create({
        data: { userId: user.id, currency: 'GHS', isSystem: true, ...first! },
      });
      await service.initialize(user.id, 'GHS', tx);
      expect(await tx.ledgerAccount.count({ where: { userId: user.id } })).toBe(
        DEFAULT_CHART_OF_ACCOUNTS.length,
      );
    }));
});
