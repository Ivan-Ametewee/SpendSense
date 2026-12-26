import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { ContributionsService } from './contributions.service.js';
import { SavingsGoalsController } from './savings-goals.controller.js';
import { SavingsGoalsService } from './savings-goals.service.js';

/** Savings goals and contributions (spec §13). */
@Module({
  imports: [TransactionsModule],
  controllers: [SavingsGoalsController],
  providers: [SavingsGoalsService, ContributionsService],
})
export class SavingsModule {}
