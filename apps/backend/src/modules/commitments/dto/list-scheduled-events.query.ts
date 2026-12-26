import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQuery } from '../../../common/http/pagination.js';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import { FinancialEventStatus } from '../../../generated/prisma/enums.js';

/** Filters for GET /scheduled-events (api-specification.md §12.1). */
export class ListScheduledEventsQuery extends PaginationQuery {
  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  @IsOptional()
  @IsDateOnly()
  endDate?: string;

  @IsOptional()
  @IsEnum(FinancialEventStatus)
  status?: FinancialEventStatus;
}
