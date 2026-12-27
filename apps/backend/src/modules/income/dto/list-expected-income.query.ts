import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQuery } from '../../../common/http/pagination.js';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import { FinancialEventStatus } from '../../../generated/prisma/enums.js';

/** Filters for GET /expected-income (api-specification.md §10.2). */
export class ListExpectedIncomeQuery extends PaginationQuery {
  @IsOptional()
  @IsEnum(FinancialEventStatus)
  status?: FinancialEventStatus;

  /** Only income still to come: EXPECTED, CONFIRMED or DELAYED. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'open must be true or false.' })
  open?: boolean;

  @IsOptional()
  @IsUUID()
  incomeSourceId?: string;

  /** First expected day to include (YYYY-MM-DD). */
  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  /** Last expected day to include (YYYY-MM-DD). */
  @IsOptional()
  @IsDateOnly()
  endDate?: string;
}
