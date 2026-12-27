import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { SyncController } from './sync.controller.js';
import { SyncService } from './sync.service.js';

@Module({
  imports: [TransactionsModule],
  controllers: [SyncController],
  providers: [SyncService],
})
export class SyncModule {}
