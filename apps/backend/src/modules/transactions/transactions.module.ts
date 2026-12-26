import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module.js';
import { TransactionsService } from './transactions.service.js';

@Module({
  imports: [AccountingModule],
  providers: [TransactionsService],
  exports: [TransactionsService],
})
export class TransactionsModule {}
