import { IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { PaginationQuery } from '../../../common/http/pagination.js';
import { TransactionType } from '../../../generated/prisma/enums.js';

const DATE_ONLY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Filters for GET /transactions (api-specification.md §8.2). */
export class ListTransactionsQuery extends PaginationQuery {
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  /** Includes transfers received by this account. */
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  /** First calendar day to include (YYYY-MM-DD, UTC). */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'startDate must be YYYY-MM-DD.' })
  startDate?: string;

  /** Last calendar day to include (YYYY-MM-DD, UTC). */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'endDate must be YYYY-MM-DD.' })
  endDate?: string;
}
