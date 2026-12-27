import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import {
  FORECAST_HORIZONS,
  type ForecastHorizon,
} from '../../forecasting/domain/forecast-input.js';

/** POST /affordability/assess (spec §18.1). */
export class AssessAffordabilityDto {
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  purchaseAmount!: string;

  /** Defaults to the user's default currency. */
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency?: string;

  /** Defaults to today. */
  @IsOptional()
  @IsDateOnly()
  purchaseDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  /** Defaults to 30. */
  @IsOptional()
  @Type(() => Number)
  @IsIn(FORECAST_HORIZONS, {
    message: 'horizonDays must be 7, 14, 30, 60 or 90.',
  })
  horizonDays?: ForecastHorizon;
}
