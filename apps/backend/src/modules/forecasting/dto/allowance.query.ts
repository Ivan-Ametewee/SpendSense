import { IsIn, IsOptional } from 'class-validator';
import type { AllowancePeriod } from '../domain/allowance.js';

/** GET /cash-flow/allowance (spec §16.5). */
export class AllowanceQuery {
  @IsOptional()
  @IsIn(['DAILY', 'WEEKLY'], { message: 'period must be DAILY or WEEKLY.' })
  period?: AllowancePeriod;
}
