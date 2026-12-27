import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import {
  SCENARIO_EVENT_TYPES,
  type ScenarioEventType,
} from '../domain/scenario-event.js';

/** One hypothetical event as sent by the client (spec §17.2). */
export class ScenarioEventDto {
  @IsIn(SCENARIO_EVENT_TYPES, {
    message: `type must be one of ${SCENARIO_EVENT_TYPES.join(', ')}.`,
  })
  type!: ScenarioEventType;

  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount?: string;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency?: string;

  @IsOptional()
  @IsDateOnly()
  eventDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  delayDays?: number;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, unknown>;
}
