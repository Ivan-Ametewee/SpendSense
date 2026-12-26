import { Controller, Get } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { FinancialOverviewService } from './financial-overview.service.js';
import { toFinancialOverviewView } from './financial-overview.view.js';

@Controller('financial-overview')
export class FinancialOverviewController {
  constructor(private readonly overview: FinancialOverviewService) {}

  /** The user's complete financial position (spec §15.1). */
  @Get()
  async get(@CurrentUserId() userId: string) {
    return ok(toFinancialOverviewView(await this.overview.overview(userId)));
  }
}
