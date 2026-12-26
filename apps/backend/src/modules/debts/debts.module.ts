import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { DebtPaymentsService } from './debt-payments.service.js';
import { DebtsController } from './debts.controller.js';
import { DebtsService } from './debts.service.js';

/** Debts and repayments (spec §14). */
@Module({
  imports: [TransactionsModule],
  controllers: [DebtsController],
  providers: [DebtsService, DebtPaymentsService],
})
export class DebtsModule {}
