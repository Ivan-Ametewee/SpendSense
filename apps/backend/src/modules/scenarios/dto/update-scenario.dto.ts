import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  FORECAST_HORIZONS,
  type ForecastHorizon,
} from '../../forecasting/domain/forecast-input.js';
import { MAX_SCENARIO_EVENTS } from '../domain/scenario-event.js';
import { ScenarioEventDto } from './scenario-event.dto.js';

/** PATCH /scenarios/:id: any field given replaces the stored one. */
export class UpdateScenarioDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Give the scenario a name.' })
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsIn(FORECAST_HORIZONS, {
    message: 'horizonDays must be 7, 14, 30, 60 or 90.',
  })
  horizonDays?: ForecastHorizon;

  /** Replaces all events. Earlier results stay, with the events they used. */
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ScenarioEventDto)
  @ArrayMinSize(1, { message: 'Add at least one event.' })
  @ArrayMaxSize(MAX_SCENARIO_EVENTS)
  events?: ScenarioEventDto[];
}
