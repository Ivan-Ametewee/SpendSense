import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

/** GET /scenarios/:id/results. */
export class ScenarioHistoryQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

/** POST /scenarios/:id/recalculate (spec §17.6). */
export class RecalculateScenarioDto {
  /** Take a fresh snapshot of the user's records first (default false). */
  @IsOptional()
  @IsBoolean()
  refreshSnapshot?: boolean;
}
