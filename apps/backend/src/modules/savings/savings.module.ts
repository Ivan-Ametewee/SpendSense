import { Module } from '@nestjs/common';
import { SavingsGoalsController } from './savings-goals.controller.js';
import { SavingsGoalsService } from './savings-goals.service.js';

/** Savings goals and contributions (spec §13). */
@Module({
  controllers: [SavingsGoalsController],
  providers: [SavingsGoalsService],
})
export class SavingsModule {}
