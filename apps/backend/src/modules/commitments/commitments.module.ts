import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { CommitmentsController } from './commitments.controller.js';
import { CommitmentsService } from './commitments.service.js';
import { OccurrenceGeneratorService } from './occurrence-generator.service.js';
import { ScheduledEventsController } from './scheduled-events.controller.js';
import { ScheduledEventsService } from './scheduled-events.service.js';

/** Commitments and their scheduled occurrences (spec §11–12). */
@Module({
  imports: [TransactionsModule],
  controllers: [CommitmentsController, ScheduledEventsController],
  providers: [
    CommitmentsService,
    OccurrenceGeneratorService,
    ScheduledEventsService,
  ],
  exports: [OccurrenceGeneratorService],
})
export class CommitmentsModule {}
