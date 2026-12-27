import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import type { ConfidenceLevel } from '../../../generated/prisma/enums.js';
import { MAX_INCOME_DELAY_DAYS } from '../domain/forecast-assumptions.js';
import {
  FORECAST_GRANULARITIES,
  FORECAST_HORIZONS,
  type ForecastGranularity,
  type ForecastHorizon,
} from '../domain/forecast-input.js';

/** POST /cash-flow/forecast (spec §16.1). */
export class GenerateForecastDto {
  @IsOptional()
  @Type(() => Number)
  @IsIn(FORECAST_HORIZONS, {
    message: 'horizonDays must be 7, 14, 30, 60 or 90.',
  })
  horizonDays?: ForecastHorizon;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency?: string;

  @IsOptional()
  @IsIn(FORECAST_GRANULARITIES, {
    message: 'granularity must be DAILY, WEEKLY or MONTHLY.',
  })
  granularity?: ForecastGranularity;

  @IsOptional()
  @IsBoolean()
  includeExpectedIncome?: boolean;

  @IsOptional()
  @IsBoolean()
  includePlannedExpenses?: boolean;

  /** Expected income below this confidence is left out (default HIGH). */
  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH'], {
    message: 'minimumIncomeConfidence must be LOW, MEDIUM or HIGH.',
  })
  minimumIncomeConfidence?: ConfidenceLevel;

  /** Expected income records to leave out of this forecast. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, message: 'excludeIncomeIds must be ids.' })
  excludeIncomeIds?: string[];

  /** Assume expected income arrives this many days late (default 0). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_INCOME_DELAY_DAYS)
  incomeDelayDays?: number;
}
