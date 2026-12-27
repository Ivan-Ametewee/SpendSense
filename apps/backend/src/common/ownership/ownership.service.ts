import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-codes.js';

/** Prisma models that carry a direct `userId` owner column. */
export const OWNED_RESOURCES = [
  'account',
  'ledgerAccount',
  'journalEntry',
  'transaction',
  'transactionCategory',
  'incomeSource',
  'expectedIncome',
  'financialCommitment',
  'scheduledEvent',
  'savingsGoal',
  'debt',
  'scenario',
  'financialSnapshot',
  'forecast',
  'affordabilityAssessment',
  'resilienceSnapshot',
  'conversation',
  'notification',
] as const;

export type OwnedResource = (typeof OWNED_RESOURCES)[number];

interface OwnedDelegate {
  findFirst(args: {
    where: { id: string; userId: string };
    select: { id: true };
  }): Promise<{ id: string } | null>;
  count(args: {
    where: { id: { in: string[] }; userId: string };
  }): Promise<number>;
}

/**
 * Checks that records belong to the authenticated user before they are used
 * (database-schema.md §2.1). Missing and foreign records get the same
 * 404 RESOURCE_NOT_FOUND, so ids cannot be probed.
 */
@Injectable()
export class OwnershipService {
  constructor(private readonly prisma: PrismaService) {}

  async assertOwned(
    resource: OwnedResource,
    id: string,
    userId: string,
  ): Promise<void> {
    const found = await this.delegate(resource).findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!found) throw notFound();
  }

  /** Same check for several ids at once (e.g. both accounts of a transfer). */
  async assertAllOwned(
    resource: OwnedResource,
    ids: string[],
    userId: string,
  ): Promise<void> {
    const unique = [...new Set(ids)];
    const count = await this.delegate(resource).count({
      where: { id: { in: unique }, userId },
    });
    if (count !== unique.length) throw notFound();
  }

  private delegate(resource: OwnedResource): OwnedDelegate {
    return this.prisma[resource] as unknown as OwnedDelegate;
  }
}

function notFound() {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'We could not find that record.',
    HttpStatus.NOT_FOUND,
  );
}
