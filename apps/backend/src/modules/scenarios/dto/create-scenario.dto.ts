import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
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

/** POST /scenarios (spec §17.3) and POST /scenarios/simulate (§17.1). */
export class CreateScenarioDto {
  @IsString()
  @MinLength(1, { message: 'Give the scenario a name.' })
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  /** Simulate against this snapshot; a fresh one is taken when omitted. */
  @IsOptional()
  @IsUUID('all', { message: 'snapshotId must be an id.' })
  snapshotId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsIn(FORECAST_HORIZONS, {
    message: 'horizonDays must be 7, 14, 30, 60 or 90.',
  })
  horizonDays?: ForecastHorizon;

  @ValidateNested({ each: true })
  @Type(() => ScenarioEventDto)
  @ArrayMinSize(1, { message: 'Add at least one event.' })
  @ArrayMaxSize(MAX_SCENARIO_EVENTS)
  events!: ScenarioEventDto[];
}
