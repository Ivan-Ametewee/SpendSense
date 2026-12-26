import { Module } from '@nestjs/common';
import { ExpectedIncomeController } from './expected-income.controller.js';
import { ExpectedIncomeService } from './expected-income.service.js';
import { IncomeSourcesController } from './income-sources.controller.js';
import { IncomeSourcesService } from './income-sources.service.js';

/** Income sources and expected income (api-specification.md §9–10). */
@Module({
  controllers: [IncomeSourcesController, ExpectedIncomeController],
  providers: [IncomeSourcesService, ExpectedIncomeService],
})
export class IncomeModule {}
