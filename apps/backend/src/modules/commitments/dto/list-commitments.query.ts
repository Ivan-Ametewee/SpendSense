import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQuery } from '../../../common/http/pagination.js';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import {
  CommitmentPriority,
  CommitmentStatus,
} from '../../../generated/prisma/enums.js';

/** Filters for GET /commitments (api-specification.md §11.2). */
export class ListCommitmentsQuery extends PaginationQuery {
  @IsOptional()
  @IsEnum(CommitmentStatus)
  status?: CommitmentStatus;

  @IsOptional()
  @IsEnum(CommitmentPriority)
  priority?: CommitmentPriority;

  /** Next due on or after this day (YYYY-MM-DD). */
  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  /** Next due on or before this day (YYYY-MM-DD). */
  @IsOptional()
  @IsDateOnly()
  endDate?: string;
}
