import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ResilienceHistoryQuery } from './dto/resilience-history.query.js';
import { ResilienceService } from './resilience.service.js';
import { toResilienceView } from './resilience.view.js';

@Controller('resilience')
export class ResilienceController {
  constructor(private readonly resilience: ResilienceService) {}

  /** Calculates the indicators now and keeps them for history (§19.1). */
  @Get()
  async assess(@CurrentUserId() userId: string) {
    return ok(toResilienceView(await this.resilience.assess(userId)));
  }

  /** Past assessments, newest first (§19.2). */
  @Get('history')
  async history(
    @CurrentUserId() userId: string,
    @Query() query: ResilienceHistoryQuery,
  ) {
    const found = await this.resilience.history(userId, query.limit ?? 20);
    return ok(found.map(toResilienceView));
  }
}
