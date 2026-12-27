import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { AffordabilityService } from './affordability.service.js';
import { toAssessmentView } from './affordability.view.js';
import { AffordabilityHistoryQuery } from './dto/affordability-history.query.js';
import { AssessAffordabilityDto } from './dto/assess-affordability.dto.js';

@Controller('affordability')
export class AffordabilityController {
  constructor(private readonly affordability: AffordabilityService) {}

  /** Assesses a purchase and stores the assessment (§18.1). */
  @Post('assess')
  async assess(
    @CurrentUserId() userId: string,
    @Body() body: AssessAffordabilityDto,
  ) {
    return ok(toAssessmentView(await this.affordability.assess(userId, body)));
  }

  /** Past assessments, newest first (§18.2). */
  @Get('history')
  async history(
    @CurrentUserId() userId: string,
    @Query() query: AffordabilityHistoryQuery,
  ) {
    const found = await this.affordability.history(userId, query.limit ?? 20);
    return ok(found.map(toAssessmentView));
  }

  /** One assessment (§18.3). */
  @Get(':assessmentId')
  async get(
    @CurrentUserId() userId: string,
    @Param('assessmentId', ParseIdPipe) assessmentId: string,
  ) {
    return ok(
      toAssessmentView(await this.affordability.get(userId, assessmentId)),
    );
  }
}
