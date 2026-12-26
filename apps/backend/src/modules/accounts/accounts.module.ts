import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

@Module({
  imports: [AccountingModule],
  controllers: [AccountsController],
  providers: [AccountsService],
})
export class AccountsModule {}
