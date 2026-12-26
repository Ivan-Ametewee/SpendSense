import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import {
  ForecastHistoryQuery,
  ForecastViewQuery,
  LatestForecastQuery,
} from './dto/forecast.query.js';
import { GenerateForecastDto } from './dto/generate-forecast.dto.js';
import { ForecastService } from './forecast.service.js';
import { toForecastSummaryView, toForecastView } from './forecast.view.js';

/** Cash-flow forecasts (spec §16). */
@Controller('cash-flow/forecast')
export class ForecastController {
  constructor(private readonly forecasts: ForecastService) {}

  @Post()
  async generate(
    @CurrentUserId() userId: string,
    @Body() body: GenerateForecastDto,
  ) {
    return ok(
      toForecastView(
        await this.forecasts.generate(userId, body),
        body.granularity,
      ),
    );
  }

  @Get('latest')
  async latest(
    @CurrentUserId() userId: string,
    @Query() query: LatestForecastQuery,
  ) {
    return ok(
      toForecastView(
        await this.forecasts.latest(userId, query.horizonDays),
        query.granularity,
      ),
    );
  }

  @Get('history')
  async history(
    @CurrentUserId() userId: string,
    @Query() query: ForecastHistoryQuery,
  ) {
    const list = await this.forecasts.history(userId, query.limit ?? 20);
    return ok(list.map(toForecastSummaryView));
  }

  @Get(':forecastId')
  async get(
    @CurrentUserId() userId: string,
    @Param('forecastId', ParseIdPipe) forecastId: string,
    @Query() query: ForecastViewQuery,
  ) {
    return ok(
      toForecastView(
        await this.forecasts.get(userId, forecastId),
        query.granularity,
      ),
    );
  }
}
