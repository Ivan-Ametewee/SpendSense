import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  FORECAST_GRANULARITIES,
  FORECAST_HORIZONS,
  type ForecastGranularity,
  type ForecastHorizon,
} from '../domain/forecast-input.js';

/** ?granularity= for reading a forecast. */
export class ForecastViewQuery {
  @IsOptional()
  @IsIn(FORECAST_GRANULARITIES, {
    message: 'granularity must be DAILY, WEEKLY or MONTHLY.',
  })
  granularity?: ForecastGranularity;
}

/** GET /cash-flow/forecast/latest (spec §16.2). */
export class LatestForecastQuery extends ForecastViewQuery {
  @IsOptional()
  @Type(() => Number)
  @IsIn(FORECAST_HORIZONS, {
    message: 'horizonDays must be 7, 14, 30, 60 or 90.',
  })
  horizonDays?: ForecastHorizon;
}

export const MAX_HISTORY = 100;

/** GET /cash-flow/forecast/history (spec §16.4). */
export class ForecastHistoryQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_HISTORY)
  limit?: number;
}
