import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { JournalService } from '../accounting/application/services/journal.service.js';

/**
 * Application-facing financial activity. Every write goes through the
 * accounting module's JournalService so the ledger stays the source of truth.
 */
@Injectable()
export class TransactionsService {
  constructor(
    readonly prisma: PrismaService,
    readonly journal: JournalService,
  ) {}
}
