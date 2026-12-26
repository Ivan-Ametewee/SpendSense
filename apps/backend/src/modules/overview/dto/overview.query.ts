import { IsIn, IsOptional } from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import type { PeriodKind } from '../domain/period.js';

/** Optional date range for GET /financial-overview (inclusive days). */
export class OverviewQuery {
  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  @IsOptional()
  @IsDateOnly()
  endDate?: string;
}

export const PERIOD_KINDS = ['WEEK', 'MONTH', 'QUARTER', 'YEAR'] as const;

/** GET /financial-overview/summary (spec §15.2). */
export class SummaryQuery {
  @IsOptional()
  @IsIn(PERIOD_KINDS, {
    message: 'period must be WEEK, MONTH, QUARTER or YEAR.',
  })
  period?: PeriodKind;
}

/** GET /financial-overview/breakdown (spec §15.3). */
export class BreakdownQuery extends OverviewQuery {
  @IsOptional()
  @IsIn(['INCOME', 'EXPENSE'], { message: 'type must be INCOME or EXPENSE.' })
  type?: 'INCOME' | 'EXPENSE';
}
