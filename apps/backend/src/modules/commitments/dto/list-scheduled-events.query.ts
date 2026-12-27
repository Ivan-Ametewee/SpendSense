import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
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

  /** Only occurrences still to settle: EXPECTED, CONFIRMED, DELAYED or OVERDUE. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'open must be true or false.' })
  open?: boolean;
}
