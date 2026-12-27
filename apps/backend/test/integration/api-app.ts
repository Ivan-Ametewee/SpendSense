import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { SupabaseJwtVerifier } from '../../src/modules/auth/supabase-jwt.verifier.js';
import { createTestAuth } from '../support/test-auth.js';

/**
 * The real application against the development database, with Supabase
 * token verification swapped for a local test signer. Tests must delete the
 * users they create (see `cleanup`).
 */
export async function createApiApp(
  options: { overrides?: readonly [token: unknown, value: unknown][] } = {},
) {
  const auth = await createTestAuth();
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SupabaseJwtVerifier)
    .useValue(auth.verifier);
  for (const [token, value] of options.overrides ?? []) {
    builder = builder.overrideProvider(token).useValue(value);
  }
  const moduleRef = await builder.compile();
  const app: INestApplication<App> = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  const createdUserIds = new Set<string>();

  return {
    app,
    prisma,
    auth,
    /** A fresh user id with a valid bearer token, tracked for cleanup. */
    async newUser() {
      const id = crypto.randomUUID();
      createdUserIds.add(id);
      const email = `it-${id}@example.com`;
      return { id, email, token: await auth.sign(id, { email }) };
    },
    async close() {
      await deleteTestUsers(prisma, [...createdUserIds]);
      await app.close();
    },
  };
}

/**
 * Deletes test users and everything they own that API tests create
 * (ledger, accounts, transactions, categories, income, commitments). Posted journals are immutable, so the
 * transaction sets the maintenance purge flag.
 */
export async function deleteTestUsers(prisma: PrismaService, ids: string[]) {
  if (ids.length === 0) return;
  const userId = { in: ids };
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `SET LOCAL spendsense.allow_ledger_purge = 'on'`,
    );
    await tx.auditLog.deleteMany({ where: { userId } });
    await tx.conversation.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.affordabilityAssessment.deleteMany({ where: { userId } });
    await tx.resilienceSnapshot.deleteMany({ where: { userId } });
    await tx.scenario.deleteMany({ where: { userId } });
    await tx.forecast.deleteMany({ where: { userId } });
    await tx.financialSnapshot.deleteMany({ where: { userId } });
    await tx.debtPayment.deleteMany({ where: { debt: { userId } } });
    await tx.debt.deleteMany({ where: { userId } });
    await tx.savingsContribution.deleteMany({
      where: { savingsGoal: { userId } },
    });
    await tx.savingsGoal.deleteMany({ where: { userId } });
    await tx.scheduledEvent.deleteMany({ where: { userId } });
    await tx.financialCommitment.deleteMany({ where: { userId } });
    await tx.expectedIncome.deleteMany({ where: { userId } });
    await tx.incomeSource.deleteMany({ where: { userId } });
    await tx.journalLine.deleteMany({ where: { journalEntry: { userId } } });
    await tx.journalEntry.deleteMany({ where: { userId } });
    await tx.transaction.deleteMany({ where: { userId } });
    await tx.transactionCategory.deleteMany({ where: { userId } });
    await tx.idempotencyRecord.deleteMany({ where: { userId } });
    await tx.ledgerAccount.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.user.deleteMany({ where: { id: userId } });
  });
}
