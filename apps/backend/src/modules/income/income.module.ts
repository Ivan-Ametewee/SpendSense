import { Module } from '@nestjs/common';
import { IncomeSourcesController } from './income-sources.controller.js';
import { IncomeSourcesService } from './income-sources.service.js';

/** Income sources and expected income (api-specification.md §9–10). */
@Module({
  controllers: [IncomeSourcesController],
  providers: [IncomeSourcesService],
})
export class IncomeModule {}
